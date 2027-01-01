"""Conversations: who may ask, how often, and what is kept."""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import asdict, dataclass

from langgraph.graph.state import CompiledStateGraph
from psycopg_pool import AsyncConnectionPool

from .db import TODAY
from .graph import Confirmation, Context, Reply, answer_question, decide, waiting_confirmation
from .lead_store import find_sent
from .models import Models, Question, Turn
from .usage import add_usage, is_over_ceiling

log = logging.getLogger(__name__)

VISITOR_LIMIT = 20
PAGE_LIMIT = 200
# Earlier messages the model sees, and how long a conversation goes on
HISTORY_MESSAGES = 6
CONVERSATION_HOURS = 24
# Longer than one answer may take; only matters when the service stopped halfway
BUSY_SECONDS = 60

CURRENT_CONVERSATION = f"""select id from conversations where page_id = %s and visitor_id = %s
    and updated_at > now() - interval '{CONVERSATION_HOURS} hours' order by updated_at desc limit 1"""


@dataclass(frozen=True)
class Page:
    id: str
    version_id: str
    title: str
    greeting: str
    lead_questions: list[str]
    # Whether the AI has read the published version
    is_ready: bool


async def find_page(pool: AsyncConnectionPool, username: str) -> Page | None:
    async with pool.connection() as db:
        cursor = await db.execute(
            """select p.id::text, v.id::text as version_id, v.snapshot ->> 'title' as title, i.page_id is not null as is_ready,
                jsonb_path_query_first(v.snapshot, '$.blocks[*] ? (@.type == "ai").content') as ai
            from pages p
            join page_versions v on v.id = p.published_version_id
            left join knowledge_indexes i on i.page_id = p.id and i.version_id = v.id and i.status = 'ready'
            where lower(p.username) = lower(%s) and p.hidden_at is null""",
            (username,),
        )
        row = await cursor.fetchone()
    if row is None:
        return None
    ai = row.pop("ai") or {}
    # Pages published before requests existed have no questions
    questions = [item["question"] for item in ai.get("leadQuestions", [])]
    return Page(**row, greeting=ai.get("greeting", ""), lead_questions=questions)


async def _accept_message(pool: AsyncConnectionPool, page_id: str, visitor_id: str) -> tuple[str | None, str | None]:
    """Counts the message. Returns the conversation it belongs to, or the limit that was reached."""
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
            return None, "limit_visitor"
        if used["page"] >= PAGE_LIMIT:
            return None, "limit_page"
        await db.execute(
            f"""insert into chat_usage (page_id, day, visitor_id, turns) values (%s, {TODAY}, %s, 1)
            on conflict (page_id, day, visitor_id) do update set turns = chat_usage.turns + 1""",
            (page_id, visitor_id),
        )
        cursor = await db.execute(
            f"update conversations set updated_at = now() where id = ({CURRENT_CONVERSATION}) returning id::text", (page_id, visitor_id)
        )
        conversation = await cursor.fetchone()
        if conversation is None:
            query = "insert into conversations (page_id, visitor_id) values (%s, %s) returning id::text"
            conversation = await (await db.execute(query, (page_id, visitor_id))).fetchone()
        return conversation["id"], None


async def _find_conversation(pool: AsyncConnectionPool, page_id: str, visitor_id: str) -> str | None:
    async with pool.connection() as db:
        row = await (await db.execute(CURRENT_CONVERSATION, (page_id, visitor_id))).fetchone()
    return str(row["id"]) if row else None


@asynccontextmanager
async def _one_at_a_time(pool: AsyncConnectionPool, conversation_id: str) -> AsyncIterator[None]:
    """A decision and a message at once would each work on an old copy of the request."""
    take = f"""update conversations set busy_until = clock_timestamp() + interval '{BUSY_SECONDS} seconds'
        where id = %s and (busy_until is null or busy_until < clock_timestamp()) returning busy_until"""
    async with asyncio.timeout(BUSY_SECONDS * 2) as waiting:
        while True:
            async with pool.connection() as db:
                taken = await (await db.execute(take, (conversation_id,))).fetchone()
            if taken:
                break
            await asyncio.sleep(0.1)
        waiting.reschedule(None)
        try:
            yield
        finally:
            async with pool.connection() as db:
                await db.execute(
                    "update conversations set busy_until = null where id = %s and busy_until = %s", (conversation_id, taken["busy_until"])
                )


async def read_messages(pool: AsyncConnectionPool, page_id: str, conversation_id: str) -> list[dict]:
    """The conversation since the page was last published; older answers may name old prices."""
    async with pool.connection() as db:
        cursor = await db.execute(
            """select role, content as text, sources from messages where conversation_id = %s
                and created_at > (
                    select v.published_at from pages p join page_versions v on v.id = p.published_version_id where p.id = %s
                )
            order by id""",
            (conversation_id, page_id),
        )
        return await cursor.fetchall()


async def _store(context: Context, question: Question, reply: Reply) -> bool:
    """Keeps the exchange. False when the page was published again or hidden meanwhile."""
    conversation_id = context.conversation_id
    async with context.pool.connection() as db:
        cursor = await db.execute(
            "select 1 from pages where id = %s and published_version_id = %s and hidden_at is null", (context.page_id, context.version_id)
        )
        if await cursor.fetchone() is None:
            return False
        await db.execute("select pg_advisory_xact_lock(hashtextextended(%s, 1))", (conversation_id,))
        cursor = await db.execute("select 1 from messages where conversation_id = %s limit 1", (conversation_id,))
        if await cursor.fetchone() is None and not context.is_owner:
            await db.execute("insert into events (page_id, type) values (%s, 'chat')", (context.page_id,))
        await db.execute(
            "insert into messages (conversation_id, role, content) values (%s, 'visitor', %s)", (conversation_id, question.text)
        )
        await db.execute(
            """insert into messages (conversation_id, role, content, kind, sources, model, input_tokens, output_tokens)
            values (%s, 'ai', %s, %s, %s, %s, %s, %s)""",
            (
                conversation_id,
                reply.text,
                reply.kind,
                json.dumps(sources_of(reply)),
                context.models.name,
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


def _as_dict(confirmation: Confirmation | None) -> dict | None:
    return asdict(confirmation) if confirmation else None


@dataclass(frozen=True)
class Service:
    pool: AsyncConnectionPool
    graph: CompiledStateGraph
    models: Models
    # Tokens for all pages together
    daily_tokens: int


@dataclass(frozen=True)
class Message:
    username: str
    visitor_id: str
    text: str
    is_owner: bool
    # Sent by the button that leaves a request
    start_lead: bool


async def chat(service: Service, message: Message, timeout_seconds: float) -> AsyncIterator[str]:
    """Server-sent events: a status at once, then one answer or one error."""
    yield _event("status", state="answering")
    # Goes on when the visitor closes the page, so the conversation is never left halfway
    answering = asyncio.create_task(_answer_in_time(service, message, timeout_seconds))
    _answering.add(answering)
    answering.add_done_callback(_answering.discard)
    yield await asyncio.shield(answering)


# Python may drop a running task that nothing refers to
_answering: set[asyncio.Task] = set()


async def _answer_in_time(service: Service, message: Message, timeout_seconds: float) -> str:
    try:
        async with asyncio.timeout(timeout_seconds):
            return await _respond(service, message)
    except TimeoutError:
        return _event("error", reason="timeout")
    except Exception:
        log.exception("Answering failed")
        return _event("error", reason="failed")


async def _respond(service: Service, message: Message) -> str:
    pool, models = service.pool, service.models
    page = await find_page(pool, message.username)
    if page is None or not page.is_ready:
        return _event("error", reason="unavailable")
    if await is_over_ceiling(pool, service.daily_tokens):
        return _event("error", reason="limit_page")
    conversation_id, limit = await _accept_message(pool, page.id, message.visitor_id)
    if limit:
        return _event("error", reason=limit)
    context = Context(pool, models, page.id, page.version_id, conversation_id, page.lead_questions, page.greeting, message.is_owner)
    async with _one_at_a_time(pool, conversation_id):
        earlier = await read_messages(pool, page.id, conversation_id)
        history = [Turn(item["role"], item["text"]) for item in earlier[-HISTORY_MESSAGES:]]
        question = Question(message.text, page.title, history)
        try:
            reply = await answer_question(service.graph, context, question, message.start_lead)
        finally:
            await add_usage(pool, page.id, "chat", question.usage)
        if reply is None or not await _store(context, question, reply):
            return _event("error", reason="unavailable")
    return _event("answer", kind=reply.kind, text=reply.text, sources=sources_of(reply), confirmation=_as_dict(reply.confirmation))


async def read_chat(service: Service, username: str, visitor_id: str) -> dict:
    page = await find_page(service.pool, username)
    if page is None:
        return {"available": False, "messages": [], "confirmation": None}
    conversation_id = await _find_conversation(service.pool, page.id, visitor_id)
    return {
        "available": page.is_ready,
        "messages": await read_messages(service.pool, page.id, conversation_id) if page.is_ready and conversation_id else [],
        # A request can be sent even while the AI is still reading a new version
        "confirmation": _as_dict(await waiting_confirmation(service.graph, conversation_id)) if conversation_id else None,
    }


async def confirm_request(service: Service, username: str, visitor_id: str, confirmation_id: str, agree: bool, is_owner: bool) -> dict:
    expired = {"result": "expired", "text": None}
    page = await find_page(service.pool, username)
    conversation_id = page and await _find_conversation(service.pool, page.id, visitor_id)
    if not conversation_id:
        return expired
    context = Context(service.pool, service.models, page.id, page.version_id, conversation_id, is_owner=is_owner)
    async with _one_at_a_time(service.pool, conversation_id):
        reply = await decide(service.graph, context, confirmation_id, agree)
    if reply:
        return {"result": "sent" if agree else "cancelled", "text": reply.text}
    # The visitor may have pressed twice, or lost the connection before the reply arrived
    if text := await find_sent(service.pool, page.id, visitor_id, confirmation_id):
        return {"result": "sent", "text": text}
    return expired
