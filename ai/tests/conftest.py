import json
import os
import uuid

import psycopg
import pytest

from linkora_ai.db import create_pool, create_state_pool
from linkora_ai.fake_models import FakeModels
from linkora_ai.graph import open_graph

DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:54322/postgres")

SERVICE = str(uuid.uuid4())
FAQ = str(uuid.uuid4())
AI = str(uuid.uuid4())


def block(kind, content, block_id=None):
    return {"id": block_id or str(uuid.uuid4()), "type": kind, "isVisible": True, "content": content}


def service(price="5.000.000đ"):
    content = {"title": "Gói cưới Cơ bản", "description": "100 ảnh, giao trong 10 ngày.", "imageUrl": "", "price": price}
    return block("service", {**content, "button": None}, SERVICE)


def snapshot(*blocks, ai=True, ask=()):
    contacts = [{"label": "Zalo", "url": "https://zalo.me/0900000000"}]
    assistant = block(
        "ai",
        {
            "title": "",
            "greeting": "Chào bạn",
            "suggestions": [],
            "contacts": contacts,
            "leadQuestions": [{"question": text} for text in ask],
        },
        AI,
    )
    color = "#ffffff"
    theme = {"primaryColor": color, "backgroundColor": color, "textColor": color, "cardColor": color}
    blocks = [*(blocks or (service(),)), *([assistant] if ai else [])]
    return {"title": "Lan Phạm", "bio": "Chụp ảnh cưới tại Đà Nẵng", "avatarUrl": "", "theme": theme, "blocks": blocks}


class Page:
    """A published page in the local database."""

    def __init__(self, connection):
        self.db = connection
        self.id = str(uuid.uuid4())
        self.owner = str(uuid.uuid4())
        self.username = f"t-{self.id[:12]}"
        self.version = 0
        self.db.execute("insert into auth.users (id, email) values (%s, %s)", (self.owner, f"{self.id}@example.com"))
        self.db.execute(
            "insert into pages (id, owner_id, title, theme, username) values (%s, %s, 'Lan', '{}', %s)",
            (self.id, self.owner, self.username),
        )

    def publish(self, content=None):
        self.version += 1
        row = self.db.execute(
            "insert into page_versions (page_id, version_number, snapshot) values (%s, %s, %s) returning id",
            (self.id, self.version, json.dumps(content or snapshot())),
        ).fetchone()
        self.db.execute("update pages set published_version_id = %s where id = %s", (row[0], self.id))
        return str(row[0])

    def add_file(self, name, slot=1):
        query = "insert into knowledge_files (page_id, slot, name, path) values (%s, %s, %s, %s) returning id"
        return str(self.db.execute(query, (self.id, slot, name, f"{self.owner}/{uuid.uuid4()}")).fetchone()[0])

    def value(self, query):
        row = self.db.execute(query, {"page": self.id}).fetchone()
        return row and row[0]


@pytest.fixture
def make_page():
    pages = []
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:

        def make():
            pages.append(Page(connection))
            return pages[-1]

        yield make
        for page in pages:
            connection.execute("delete from auth.users where id = %s", (page.owner,))


@pytest.fixture
def page(make_page):
    return make_page()


@pytest.fixture(scope="session")
async def pool():
    async with create_pool(DATABASE_URL) as pool:
        yield pool


@pytest.fixture(scope="session")
async def graph():
    async with create_state_pool(DATABASE_URL) as state_pool:
        yield await open_graph(state_pool)


@pytest.fixture
def models():
    return FakeModels()
