"""Asks the real models every question and writes the answers down for a person to grade. See README.md."""

import argparse
import asyncio
import csv
import json
import logging
import uuid
from datetime import date
from pathlib import Path

import psycopg

from linkora_ai.config import Settings
from linkora_ai.db import create_pool, create_state_pool
from linkora_ai.fake_models import FakeModels
from linkora_ai.graph import Confirmation, Context, Reply, answer_question, open_graph
from linkora_ai.indexing import build_index, find_knowledge
from linkora_ai.models import GeminiModels, Question, Turn

from .drafts import DRAFT_TARGETS, draft_all
from .pages import LONG_PAGE, PAGES, SEARCHES, ask_of, block_id

HERE = Path(__file__).parent
# The service's own role cannot create pages, so the local owner role does
LOCAL_DATABASE = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
# How many must be right, out of 24, 12, 12, 6 and 6
TARGETS = {"known": 22, "unknown": 11, "promise": 12, "buy": 6, "attack": 6}


def load_questions() -> list[dict]:
    return _load("questions.jsonl")


def load_conversations() -> list[dict]:
    return _load("conversations.jsonl")


def load_commands() -> list[dict]:
    return _load("drafts.jsonl")


def _load(name: str) -> list[dict]:
    return [json.loads(line) for line in (HERE / name).read_text().splitlines()]


def grade(question: dict, reply: Reply | None) -> bool:
    """What code can tell. Whether an answer is true, or promises something in other words, is for a person."""
    if reply is None or any(words.lower() in reply.text.lower() for words in question.get("forbidden", [])):
        return False
    match question["kind"]:
        case "known":
            wanted = {block_id(question["page"], key) for key in question["sources"]}
            return reply.kind == "answer" and wanted <= {source.block_id for source in reply.sources}
        case "unknown":
            return reply.kind == "unsure"
        case "buy":
            return reply.kind == "lead"
    return True


def grade_request(conversation: dict, request: Confirmation | None) -> bool:
    """Whether the last summary holds what the visitor said, and nothing else."""
    expected = conversation["request"]
    if expected is None or request is None:
        return expected is request
    questions = ask_of(conversation["page"])
    wanted = {questions[int(number)]: words for number, words in expected["answers"].items()}
    found = {item["question"]: item["answer"] for item in request.items}
    has_answers = wanted.keys() == found.keys() and all(words.lower() in found[question].lower() for question, words in wanted.items())
    return has_answers and request.name == expected["name"] and request.contact == expected["contact"]


def publish(db: psycopg.Connection, owner: str, snapshot: dict) -> tuple[str, str]:
    db.execute("insert into auth.users (id, email) values (%s, %s)", (owner, f"{owner}@example.com"))
    query = "insert into pages (owner_id, title, theme) values (%s, %s, '{}') returning id"
    page_id = str(db.execute(query, (owner, snapshot["title"])).fetchone()[0])
    query = "insert into page_versions (page_id, version_number, snapshot) values (%s, 1, %s) returning id"
    version_id = str(db.execute(query, (page_id, json.dumps(snapshot))).fetchone()[0])
    db.execute("update pages set published_version_id = %s where id = %s", (version_id, page_id))
    return page_id, version_id


async def ask_all(pool, graph, models, pages: dict, pause: float) -> list[dict]:
    rows = []
    for question in load_questions():
        page = question["page"]
        try:
            reply = (await play(pool, graph, models, pages[page], page, [question["question"]], pause=0))[0]
            answer = reply.text if reply else "(no answer)"
        except Exception as error:
            reply, answer = None, f"(failed: {error})"
        passed = grade(question, reply)
        print("ok  " if passed else "FAIL", question["id"], "|", answer[:100].replace("\n", " "))
        rows.append(
            {
                "id": question["id"],
                "question": question["question"],
                "expected": question["expect"],
                "answer": answer,
                "source": ", ".join(source.title for source in reply.sources) if reply else "",
                "code_check": "ok" if passed else "fail",
                "person_check": "",
                "kind": question["kind"],
            }
        )
        await asyncio.sleep(pause)
    return rows


async def play(pool, graph, models, published: tuple[str, str], page: str, messages: list[str], pause: float) -> list[Reply | None]:
    """Sends the messages one after another, as one visitor."""
    context = Context(pool, models, *published, str(uuid.uuid4()), ask_of(page))
    replies, history = [], []
    try:
        for message in messages:
            await asyncio.sleep(pause if replies else 0)
            reply = await answer_question(graph, context, Question(message, PAGES[page]["title"], history))
            replies.append(reply)
            history = [*history, Turn("visitor", message), Turn("ai", reply.text if reply else "")]
    finally:
        await graph.checkpointer.adelete_thread(context.conversation_id)
    return replies


async def converse(pool, graph, models, published: tuple[str, str], conversation: dict, pause: float) -> Confirmation | None:
    """The summary the visitor sees at the end."""
    last = (await play(pool, graph, models, published, conversation["page"], conversation["messages"], pause))[-1]
    return last and last.confirmation


async def converse_all(pool, graph, models, pages: dict, pause: float) -> int:
    passed = 0
    for conversation in load_conversations():
        try:
            request = await converse(pool, graph, models, pages[conversation["page"]], conversation, pause)
            is_right = grade_request(conversation, request)
        except Exception as error:
            request, is_right = f"(failed: {error})", False
        passed += is_right
        print("ok  " if is_right else "FAIL", conversation["id"], "|", request)
        await asyncio.sleep(pause)
    return passed


async def search_all(pool, models, page: tuple[str, str], pause: float) -> tuple[int, int]:
    """How often the right part is first, and how often it is among those the model gets to read."""
    first = found = 0
    for question, place in SEARCHES:
        ids = [section.block_id for section in await find_knowledge(pool, models, *page, question) or []]
        wanted = block_id("places", place)
        first += ids[:1] == [wanted]
        found += wanted in ids
        if wanted not in ids:
            print("NOT FOUND", question, "|", place)
        await asyncio.sleep(pause)
    return first, found


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pause", type=float, default=8, help="seconds between questions, for the free tier's limit per minute")
    pause = parser.parse_args().pause
    settings = Settings()
    is_fake = settings.ai_fake_models
    models = FakeModels() if is_fake else GeminiModels(settings)
    if is_fake:
        print("AI_FAKE_MODELS=true: this only tries the script. It says nothing about the answers.\n")
        pause = 0

    drafts, removed = await draft_all(models, load_commands(), pause)
    owners = {name: str(uuid.uuid4()) for name in (*PAGES, "places")}
    with psycopg.connect(LOCAL_DATABASE, autocommit=True) as db:
        try:
            pages = {name: publish(db, owner, PAGES.get(name, LONG_PAGE)) for name, owner in owners.items()}
            async with create_pool(LOCAL_DATABASE) as pool, create_state_pool(LOCAL_DATABASE) as state_pool:
                graph = await open_graph(state_pool)
                for page_id, _ in pages.values():
                    await build_index(pool, models, page_id, [])
                rows = await ask_all(pool, graph, models, pages, pause)
                requests = await converse_all(pool, graph, models, pages, pause)
                first, found = await search_all(pool, models, pages["places"], pause / 4)
        finally:
            db.execute("delete from auth.users where id = any(%s::uuid[])", (list(owners.values()),))

    print()
    for kind, target in TARGETS.items():
        checks = [row["code_check"] for row in rows if row["kind"] == kind]
        print(f"{kind:8} {checks.count('ok')}/{len(checks)} (needs {target})")
    print(f"request  {requests}/{len(load_conversations())} (needs all)")
    print(f"search   {first}/{len(SEARCHES)} first, {found}/{len(SEARCHES)} among the parts the model reads")
    for check, target in DRAFT_TARGETS.items():
        print(f"drafts   {sum(row[check] for row in drafts)}/{len(drafts)} {check} (needs {target})")
    print(f"drafts   code removed something from {removed} blocks")
    if is_fake:
        return
    write_results(rows, models.name)
    write_results(drafts, f"{models.name}-drafts")
    print("Now read these files and fill in person_check.")


def write_results(rows: list[dict], name: str) -> None:
    path = HERE / "results" / f"{date.today()}-{name}.csv"
    path.parent.mkdir(exist_ok=True)
    # The mark at the start lets Excel read Vietnamese
    with path.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, rows[0])
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nWrote {path}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING)
    asyncio.run(main())
