from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool


async def _use_ai_role(connection: AsyncConnection) -> None:
    # Whatever account connects, the service only gets the rights of this role.
    # This needs a direct or session-mode connection: a transaction-mode pooler forgets the role.
    await connection.execute("set role linkora_ai")
    await connection.commit()


def create_pool(database_url: str) -> AsyncConnectionPool:
    return AsyncConnectionPool(database_url, min_size=1, max_size=10, open=False, configure=_use_ai_role, kwargs={"row_factory": dict_row})
