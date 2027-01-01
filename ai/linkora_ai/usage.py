"""Counts what the models used and says when today's ceiling for all pages is reached."""

from typing import Literal

from psycopg_pool import AsyncConnectionPool

from .db import TODAY
from .models import Usage


async def add_usage(pool: AsyncConnectionPool, page_id: str, kind: Literal["chat", "draft"], usage: Usage) -> None:
    async with pool.connection() as db:
        # Selects the page, which may have been deleted meanwhile
        await db.execute(
            f"""insert into ai_usage (day, page_id, kind, requests, input_tokens, output_tokens)
            select {TODAY}, id, %s, 1, %s, %s from pages where id = %s
            on conflict (day, page_id, kind) do update set requests = ai_usage.requests + 1,
                input_tokens = ai_usage.input_tokens + excluded.input_tokens,
                output_tokens = ai_usage.output_tokens + excluded.output_tokens""",
            (kind, usage.input_tokens, usage.output_tokens, page_id),
        )


async def is_over_ceiling(pool: AsyncConnectionPool, ceiling: int) -> bool:
    async with pool.connection() as db:
        cursor = await db.execute(
            f"select coalesce(sum(input_tokens + output_tokens), 0) >= %s as is_over from ai_usage where day = {TODAY}", (ceiling,)
        )
        return (await cursor.fetchone())["is_over"]
