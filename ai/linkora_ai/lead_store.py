"""Writes down what the visitor decided about a request."""

import json

from psycopg_pool import AsyncConnectionPool

from .leads import Lead


def answered_items(lead: Lead) -> list[dict]:
    return [{"question": item["question"], "answer": item["answer"]} for item in lead["items"] if item["answer"]]


async def save_decision(
    pool: AsyncConnectionPool, page_id: str, conversation_id: str, lead: Lead, agreed: bool, text: str, is_owner: bool
) -> None:
    """Keeps the closing message and, when the visitor agreed, the request. Agreeing twice changes nothing."""
    async with pool.connection() as db:
        if agreed:
            cursor = await db.execute(
                """insert into leads (page_id, conversation_id, confirmation_id, answers, name, contact, shared_from)
                select p.id, %s, %s, %s, %s, %s, v.published_at
                from pages p join page_versions v on v.id = p.published_version_id where p.id = %s
                on conflict (confirmation_id) do nothing returning id""",
                (conversation_id, lead["confirmation_id"], json.dumps(answered_items(lead)), lead["name"], lead["contact"], page_id),
            )
            if await cursor.fetchone() is None:
                return
            # The owner trying out their own page is not a customer
            if not is_owner:
                await db.execute("insert into events (page_id, type) values (%s, 'lead')", (page_id,))
        await db.execute(
            "insert into messages (conversation_id, role, content, kind) values (%s, 'ai', %s, 'lead')", (conversation_id, text)
        )


async def find_sent(pool: AsyncConnectionPool, page_id: str, visitor_id: str, confirmation_id: str) -> str | None:
    """The closing message, when this request was already sent."""
    async with pool.connection() as db:
        cursor = await db.execute(
            """select m.content from leads l join conversations c on c.id = l.conversation_id
            join messages m on m.conversation_id = c.id and m.kind = 'lead' and m.created_at = l.consented_at
            where l.confirmation_id = %s and l.page_id = %s and c.visitor_id = %s""",
            (confirmation_id, page_id, visitor_id),
        )
        row = await cursor.fetchone()
    return row and row["content"]
