from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

# The days of limits and counts begin at midnight in Vietnam
TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date"


async def _use_ai_role(connection: AsyncConnection) -> None:
    # Whatever account connects, the service only gets the rights of this role.
    # This needs a direct or session-mode connection: a transaction-mode pooler forgets the role.
    await connection.execute("set role linkora_ai")
    await connection.commit()


def create_pool(database_url: str) -> AsyncConnectionPool:
    return AsyncConnectionPool(database_url, min_size=1, max_size=10, open=False, configure=_use_ai_role, kwargs={"row_factory": dict_row})


async def _use_state_schema(connection: AsyncConnection) -> None:
    await connection.execute("set role linkora_ai")
    await connection.execute("set search_path to ai_state")


def create_state_pool(database_url: str) -> AsyncConnectionPool:
    """For LangGraph, which keeps paused conversations in tables of its own and commits by itself."""
    options = {"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row}
    return AsyncConnectionPool(database_url, min_size=1, max_size=5, open=False, configure=_use_state_schema, kwargs=options)
