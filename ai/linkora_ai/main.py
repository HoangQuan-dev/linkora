import logging
import secrets
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, StringConstraints

from .chat import chat, find_open_page, read_messages
from .config import Settings
from .db import create_pool
from .fake_models import FakeModels
from .indexing import build_index
from .models import GeminiModels

logging.basicConfig(level=logging.INFO)

Username = Annotated[str, Field(max_length=30)]


class IndexFile(BaseModel):
    id: UUID
    url: str


class IndexRequest(BaseModel):
    pageId: UUID
    files: list[IndexFile] = Field(max_length=3)


class ChatRequest(BaseModel):
    username: Username
    visitorId: UUID
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    isOwner: bool


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with create_pool(settings.database_url) as pool:
            app.state.pool = pool
            app.state.models = FakeModels() if settings.ai_fake_models else GeminiModels(settings)
            yield

    def check_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]) -> None:
        expected = settings.ai_service_token.get_secret_value()
        if credentials is None or not secrets.compare_digest(credentials.credentials.encode(), expected.encode()):
            raise HTTPException(401)

    app = FastAPI(title="Linkora AI", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    website_only = [Depends(check_token)]

    @app.get("/health")
    async def health():
        return {"ok": True}

    @app.post("/v1/index", dependencies=website_only)
    async def index(body: IndexRequest, request: Request):
        """Answers when the work is done; the result is in knowledge_indexes."""
        files = [{"id": str(file.id), "url": file.url} for file in body.files]
        await build_index(request.app.state.pool, request.app.state.models, str(body.pageId), files)
        return {"ok": True}

    @app.get("/v1/chat", dependencies=website_only)
    async def history(username: Username, visitorId: UUID, request: Request):
        page = await find_open_page(request.app.state.pool, username)
        messages = await read_messages(request.app.state.pool, page.id, str(visitorId)) if page else []
        return {"available": page is not None, "messages": messages}

    @app.post("/v1/chat", dependencies=website_only)
    async def send(body: ChatRequest, request: Request):
        state = request.app.state
        events = chat(
            state.pool,
            state.models,
            body.username,
            str(body.visitorId),
            body.message,
            body.isOwner,
            settings.answer_timeout_seconds,
        )
        return StreamingResponse(events, media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    return app


def app() -> FastAPI:
    return create_app(Settings())
