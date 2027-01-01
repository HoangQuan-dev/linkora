import asyncio
import logging
import secrets
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, StringConstraints

from .chat import Message, Service, chat, confirm_request, read_chat
from .config import Settings
from .db import create_pool, create_state_pool
from .drafts import draft_blocks
from .emails import send_lead_emails
from .fake_models import FakeModels
from .graph import open_graph
from .indexing import build_index
from .models import GeminiModels, Usage
from .usage import add_usage, is_over_ceiling

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Both tries of the model together
DRAFT_SECONDS = 20

MessageText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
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
    message: MessageText
    isOwner: bool
    startLead: bool = False


class ConfirmRequest(BaseModel):
    username: Username
    visitorId: UUID
    confirmationId: UUID
    agree: bool
    isOwner: bool


class DraftRequest(BaseModel):
    pageId: UUID
    command: MessageText


def _service(request: Request) -> Service:
    state = request.app.state
    return Service(state.pool, state.graph, state.models, state.daily_tokens)


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with create_pool(settings.database_url) as pool, create_state_pool(settings.database_url) as state_pool:
            app.state.pool = pool
            app.state.graph = await open_graph(state_pool)
            app.state.models = FakeModels() if settings.ai_fake_models else GeminiModels(settings)
            yield

    def check_token(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]) -> None:
        expected = settings.ai_service_token.get_secret_value()
        if credentials is None or not secrets.compare_digest(credentials.credentials.encode(), expected.encode()):
            raise HTTPException(401)

    app = FastAPI(title="Linkora AI", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.daily_tokens = settings.ai_daily_tokens
    website_only = [Depends(check_token)]

    @app.get("/health")
    async def health():
        return {"ok": True}

    @app.get("/v1/ceiling", dependencies=website_only)
    async def ceiling(request: Request):
        return {"dailyTokens": request.app.state.daily_tokens}

    @app.post("/v1/index", dependencies=website_only)
    async def index(body: IndexRequest, request: Request):
        """Answers when the work is done; the result is in knowledge_indexes."""
        files = [{"id": str(file.id), "url": file.url} for file in body.files]
        await build_index(request.app.state.pool, request.app.state.models, str(body.pageId), files)
        return {"ok": True}

    @app.get("/v1/chat", dependencies=website_only)
    async def history(username: Username, visitorId: UUID, request: Request):
        return await read_chat(_service(request), username, str(visitorId))

    @app.post("/v1/chat", dependencies=website_only)
    async def send(body: ChatRequest, request: Request):
        message = Message(body.username, str(body.visitorId), body.message, body.isOwner, body.startLead)
        events = chat(_service(request), message, settings.answer_timeout_seconds)
        return StreamingResponse(events, media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @app.post("/v1/chat/confirm", dependencies=website_only)
    async def confirm(body: ConfirmRequest, request: Request):
        confirmation_id = str(body.confirmationId)
        return await confirm_request(_service(request), body.username, str(body.visitorId), confirmation_id, body.agree, body.isOwner)

    @app.post("/v1/blocks/draft", dependencies=website_only)
    async def draft(body: DraftRequest, request: Request):
        """Stores nothing; the page changes only when the owner adds the blocks."""
        state, usage = request.app.state, Usage()
        if await is_over_ceiling(state.pool, state.daily_tokens):
            raise HTTPException(429)
        try:
            async with asyncio.timeout(DRAFT_SECONDS):
                return await draft_blocks(state.models, body.command, usage)
        except TimeoutError:
            raise HTTPException(504) from None
        except Exception as error:
            # The error can hold the owner's text, so only its kind is logged
            logger.error("Block drafts failed: %s", type(error).__name__)
            raise HTTPException(502) from None
        finally:
            await add_usage(state.pool, str(body.pageId), "draft", usage)

    @app.post("/v1/leads/notify", dependencies=website_only)
    async def notify(request: Request):
        await send_lead_emails(request.app.state.pool, settings)
        return {"ok": True}

    return app


def app() -> FastAPI:
    return create_app(Settings())
