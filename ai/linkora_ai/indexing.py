"""Prepares the knowledge of a published page, and finds the parts that belong to a question."""

import json
import logging
import uuid
from pathlib import Path
from typing import TypedDict

import httpx
from jsonschema import Draft202012Validator
from psycopg_pool import AsyncConnectionPool

from .knowledge import Section, estimate_tokens, page_sections, pdf_sections, split_sections
from .models import Models
from .pdf_reader import PdfError

log = logging.getLogger(__name__)

# Below this, everything fits in the prompt and nothing has to be searched
SHORT_TOKENS = 6000
RESULTS = 8
MAX_FILE_BYTES = 10 * 1024 * 1024

page_schema = Draft202012Validator(json.loads(Path(__file__).with_name("page.schema.json").read_text()))


class FileLink(TypedDict):
    id: str
    url: str


async def build_index(
    pool: AsyncConnectionPool,
    models: Models,
    page_id: str,
    files: list[FileLink],
    transport: httpx.AsyncBaseTransport | None = None,
) -> None:
    run_id = str(uuid.uuid4())
    snapshot = await _start(pool, page_id, run_id)
    if snapshot is None:
        return
    try:
        page_schema.validate(snapshot)
        file_sections, file_errors = await _read_files(pool, page_id, files, transport)
        sections = page_sections(snapshot) + file_sections
        vectors: list[list[float]] | None = None
        if estimate_tokens(sections) > SHORT_TOKENS:
            sections = split_sections(sections)
            vectors = await models.embed_documents([section.text for section in sections])
        await _finish(pool, page_id, run_id, sections, vectors, file_errors)
    except Exception:
        log.exception("Indexing page %s failed", page_id)
        async with pool.connection() as db:
            await db.execute(
                """update knowledge_indexes set updated_at = now(), status = case status when 'ready' then 'ready' else 'failed' end
                where page_id = %s and run_id = %s""",
                (page_id, run_id),
            )


async def _start(pool: AsyncConnectionPool, page_id: str, run_id: str) -> dict | None:
    """Claims the page for this run. Returns its published content, or None when it has no AI block."""
    async with pool.connection() as db:
        # One at a time, so the run that starts last has read the newest version
        await db.execute("select pg_advisory_xact_lock(hashtextextended(%s, 2))", (page_id,))
        cursor = await db.execute(
            "select v.id, v.snapshot from pages p join page_versions v on v.id = p.published_version_id where p.id = %s",
            (page_id,),
        )
        version = await cursor.fetchone()
        if version is None or all(block["type"] != "ai" for block in version["snapshot"]["blocks"]):
            await db.execute("delete from knowledge_chunks where page_id = %s", (page_id,))
            await db.execute("delete from knowledge_indexes where page_id = %s", (page_id,))
            return None
        await db.execute(
            """insert into knowledge_indexes as i (page_id, version_id, run_id, status) values (%s, %s, %s, 'indexing')
            on conflict (page_id) do update
            set version_id = excluded.version_id, run_id = excluded.run_id, updated_at = now(),
                -- Knowledge of this same version stays in use until the new one is complete
                status = case when i.version_id = excluded.version_id and i.status = 'ready' then 'ready' else 'indexing' end""",
            (page_id, version["id"], run_id),
        )
        await db.execute(
            "update knowledge_files set status = 'waiting', error = null where page_id = %s and error = 'download'", (page_id,)
        )
        return version["snapshot"]


async def _read_files(
    pool: AsyncConnectionPool, page_id: str, files: list[FileLink], transport: httpx.AsyncBaseTransport | None
) -> tuple[list[Section], dict[str, str | None]]:
    """The text of the files, and for each file that was read why it cannot be used, if so."""
    async with pool.connection() as db:
        cursor = await db.execute("select id, name from knowledge_files where page_id = %s order by slot", (page_id,))
        rows = await cursor.fetchall()
    urls = {file["id"]: file["url"] for file in files}
    sections: list[Section] = []
    errors: dict[str, str | None] = {}
    async with httpx.AsyncClient(timeout=30, transport=transport) as client:
        for row in rows:
            file_id, error = str(row["id"]), None
            # Added after this run was asked for; another run brings its link
            if file_id not in urls:
                continue
            try:
                data = await _download(client, urls[file_id])
                sections += await pdf_sections(data, file_id, row["name"])
            except PdfError as problem:
                error = problem.reason
            except httpx.HTTPError:
                error = "download"
            errors[file_id] = error
    return sections, errors


async def _download(client: httpx.AsyncClient, url: str) -> bytes:
    data = bytearray()
    async with client.stream("GET", url) as response:
        response.raise_for_status()
        async for part in response.aiter_bytes():
            data += part
            if len(data) > MAX_FILE_BYTES:
                raise PdfError("too_long")
    return bytes(data)


async def _finish(
    pool: AsyncConnectionPool,
    page_id: str,
    run_id: str,
    sections: list[Section],
    vectors: list[list[float]] | None,
    file_errors: dict[str, str | None],
) -> None:
    """Swaps the old knowledge for the new in one step, unless a newer run took over."""
    async with pool.connection() as db:
        cursor = await db.execute(
            "update knowledge_indexes set status = 'ready', updated_at = now() where page_id = %s and run_id = %s returning 1",
            (page_id, run_id),
        )
        if await cursor.fetchone() is None:
            return
        for file_id, error in file_errors.items():
            query = "update knowledge_files set status = %s, error = %s where id = %s"
            await db.execute(query, ("failed" if error else "ready", error, file_id))
        await db.execute("delete from knowledge_chunks where page_id = %s", (page_id,))
        # A file may have been removed while it was read; its parts are left out
        await db.cursor().executemany(
            """insert into knowledge_chunks
                (page_id, block_id, file_id, source_title, page_number, content, embedding, words)
            select %(page_id)s, %(block_id)s, %(file_id)s, %(title)s, %(page_number)s, %(text)s,
                %(vector)s::extensions.vector, to_tsvector('simple', extensions.unaccent(%(text)s))
            where %(file_id)s::uuid is null or exists (select from knowledge_files where id = %(file_id)s::uuid)""",
            [
                {**vars(section), "page_id": page_id, "vector": json.dumps(vectors[index]) if vectors else None}
                for index, section in enumerate(sections)
            ],
        )


async def find_knowledge(pool: AsyncConnectionPool, models: Models, page_id: str, version_id: str, question: str) -> list[Section] | None:
    """The parts that belong to the question, best first. None when the published version is not ready to be used."""
    ready = """from knowledge_indexes i join pages p on p.id = i.page_id
        where i.page_id = %(page)s and i.status = 'ready' and i.version_id = %(version)s and p.published_version_id = i.version_id"""
    chunks = f"from knowledge_chunks where page_id = %(page)s and exists (select {ready})"
    columns = "content as text, source_title as title, block_id::text, file_id::text, page_number"
    values = {"page": page_id, "version": version_id, "question": question, "limit": RESULTS}

    async with pool.connection() as db:
        cursor = await db.execute(f"select (select count(embedding) from knowledge_chunks where page_id = %(page)s) as n {ready}", values)
        index = await cursor.fetchone()
        if index is None:
            return None
        if index["n"] == 0:
            rows = await (await db.execute(f"select {columns} {chunks} order by id", values)).fetchall()
            return [Section(**row) for row in rows]

    values["vector"] = json.dumps(await models.embed_query(question))
    # Both searches vote with their ranking, so neither has to use the same scale
    search = f"""
        with by_vector as (
            select id, row_number() over (order by embedding operator(extensions.<=>) %(vector)s::extensions.vector) as place
            {chunks} order by place limit 20
        ), query as (
            select string_agg(quote_literal(word), ' | ')::tsquery as words
            from unnest(tsvector_to_array(to_tsvector('simple', extensions.unaccent(%(question)s)))) as word
        ), by_words as (
            select id, row_number() over (order by ts_rank_cd(words, (select query.words from query)) desc) as place
            {chunks} and words @@ (select query.words from query) order by place limit 20
        )
        select {columns} from knowledge_chunks
        join (
            select id, sum(1.0 / (60 + place)) as score
            from (select * from by_vector union all select * from by_words) as found group by id
        ) as ranked using (id)
        order by score desc limit %(limit)s"""
    async with pool.connection() as db:
        rows = await (await db.execute(search, values)).fetchall()
    return [Section(**row) for row in rows]
