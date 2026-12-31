"""Conversations: who may ask, how often, and what is kept."""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass

from psycopg_pool import AsyncConnectionPool

from .graph import Reply, answer_question
from .models import Models, Question, Turn

log = logging.getLogger(__name__)

VISITOR_LIMIT = 20
PAGE_LIMIT = 200
# Earlier messages the model sees, and how long a conversation goes on
HISTORY_MESSAGES = 6
CONVERSATION_HOURS = 24

TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date"


@dataclass(frozen=True)
class OpenPage:
    id: str
    version_id: str
    title: str


async def find_open_page(pool: AsyncConnectionPool, username: str) -> OpenPage | None:
    """The page, when its published version has knowledge that is ready."""
    async with pool.connection() as db:
        cursor = await db.execute(
            """select p.id::text, v.id::text as version_id, v.snapshot ->> 'title' as title
            from pages p
            join page_versions v on v.id = p.published_version_id
            join knowledge_indexes i on i.page_id = p.id and i.version_id = v.id and i.status = 'ready'
            where lower(p.username) = lower(%s)""",
            (username,),
        )
        row = await cursor.fetchone()
    return OpenPage(**row) if row else None


async def _count_message(pool: AsyncConnectionPool, page_id: str, visitor_id: str) -> str | None:
    """Counts the message, or returns the limit that was reached."""
    async with pool.connection() as db:
        # One at a time for each page, so messages sent together cannot pass the limits
        await db.execute("select pg_advisory_xact_lock(hashtextextended(%s, 0))", (page_id,))
        cursor = await db.execute(
            f"""select coalesce(sum(turns), 0) as page, coalesce(sum(turns) filter (where visitor_id = %s), 0) as visitor
            from chat_usage where page_id = %s and day = {TODAY}""",
            (visitor_id, page_id),
        )
        used = await cursor.fetchone()
        if used["visitor"] >= VISITOR_LIMIT:
            return "limit_visitor"
        if used["page"] >= PAGE_LIMIT:
            return "limit_page"
        await db.execute(
            f"""insert into chat_usage (page_id, day, visitor_id, turns) values (%s, {TODAY}, %s, 1)
            on conflict (page_id, day, visitor_id) do update set turns = chat_usage.turns + 1""",
            (page_id, visitor_id),
        )
        return None


async def read_messages(pool: AsyncConnectionPool, page_id: str, visitor_id: str) -> list[dict]:
    """The conversation since the page was last published; older answers may name old prices."""
    async with pool.connection() as db:
        cursor = await db.execute(
            f"""select role, content as text, kind, sources from messages where conversation_id = (
                select id from conversations where page_id = %s and visitor_id = %s
                    and updated_at > now() - interval '{CONVERSATION_HOURS} hours'
                order by updated_at desc limit 1
            ) and created_at > (select v.published_at from pages p join page_versions v on v.id = p.published_version_id where p.id = %s)
            order by id""",
            (page_id, visitor_id, page_id),
        )
        return await cursor.fetchall()


async def _store(
    pool: AsyncConnectionPool, models: Models, page: OpenPage, visitor_id: str, question: Question, reply: Reply, is_owner: bool
) -> bool:
    """Keeps the exchange. False when the page was published again meanwhile, so the answer may be out of date."""
    async with pool.connection() as db:
        cursor = await db.execute("select 1 from pages where id = %s and published_version_id = %s", (page.id, page.version_id))
        if await cursor.fetchone() is None:
            return False
        await db.execute("select pg_advisory_xact_lock(hashtextextended(%s, 1))", (visitor_id,))
        cursor = await db.execute(
            f"""update conversations set updated_at = now() where id = (
                select id from conversations where page_id = %s and visitor_id = %s
                    and updated_at > now() - interval '{CONVERSATION_HOURS} hours'
                order by updated_at desc limit 1
            ) returning id""",
            (page.id, visitor_id),
        )
        conversation = await cursor.fetchone()
        if conversation is None:
            cursor = await db.execute("insert into conversations (page_id, visitor_id) values (%s, %s) returning id", (page.id, visitor_id))
            conversation = await cursor.fetchone()
            if not is_owner:
                await db.execute("insert into events (page_id, type) values (%s, 'chat')", (page.id,))
        await db.execute(
            "insert into messages (conversation_id, role, content) values (%s, 'visitor', %s)", (conversation["id"], question.text)
        )
        await db.execute(
            """insert into messages (conversation_id, role, content, kind, sources, model, input_tokens, output_tokens)
            values (%s, 'ai', %s, %s, %s, %s, %s, %s)""",
            (
                conversation["id"],
                reply.text,
                reply.kind,
                json.dumps(sources_of(reply)),
                models.name,
                question.usage.input_tokens,
                question.usage.output_tokens,
            ),
        )
    return True


def sources_of(reply: Reply) -> list[dict]:
    """What the visitor sees, once for each block or file page."""
    sources = [
        {"title": source.title, "blockId": source.block_id, "pageNumber": source.page_number}
        for source in reply.sources
        # The name and introduction are at the top of the page, not in a block
        if source.block_id or source.file_id
    ]
    return [source for index, source in enumerate(sources) if source not in sources[:index]]


def _event(name: str, **data) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def chat(
    pool: AsyncConnectionPool, models: Models, username: str, visitor_id: str, message: str, is_owner: bool, timeout_seconds: float
) -> AsyncIterator[str]:
    """Server-sent events: a status at once, then one answer or one error."""
    yield _event("status", state="answering")
    try:
        async with asyncio.timeout(timeout_seconds):
            event = await _respond(pool, models, username, visitor_id, message, is_owner)
    except TimeoutError:
        event = _event("error", reason="timeout")
    except Exception:
        log.exception("Answering failed")
        event = _event("error", reason="failed")
    yield event


async def _respond(pool: AsyncConnectionPool, models: Models, username: str, visitor_id: str, message: str, is_owner: bool) -> str:
    page = await find_open_page(pool, username)
    if page is None:
        return _event("error", reason="unavailable")
    if limit := await _count_message(pool, page.id, visitor_id):
        return _event("error", reason=limit)
    earlier = await read_messages(pool, page.id, visitor_id)
    history = [Turn(item["role"], item["text"]) for item in earlier[-HISTORY_MESSAGES:]]
    question = Question(message, page.title, history)
    reply = await answer_question(pool, models, page.id, page.version_id, question)
    if reply is None or not await _store(pool, models, page, visitor_id, question, reply, is_owner):
        return _event("error", reason="unavailable")
    return _event("answer", kind=reply.kind, text=reply.text, sources=sources_of(reply))
