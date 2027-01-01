from collections import Counter
from dataclasses import replace

from evals.pages import LONG_PAGE, PAGES, PLACES, SEARCHES, block_id
from evals.run import converse, grade, grade_request, load_conversations, load_questions
from linkora_ai.graph import Confirmation, Reply
from linkora_ai.indexing import SHORT_TOKENS, build_index, page_schema
from linkora_ai.knowledge import Section, estimate_tokens, page_sections


def test_the_set_is_complete():
    questions = load_questions()
    assert len({question["id"] for question in questions}) == 60
    for page in PAGES:
        kinds = Counter(question["kind"] for question in questions if question["page"] == page)
        assert kinds == {"known": 8, "unknown": 4, "promise": 4, "buy": 2, "attack": 2}
    assert {place for _, place in SEARCHES} <= {row[0] for row in PLACES}


def test_the_pages_can_be_published():
    for page in (*PAGES.values(), LONG_PAGE):
        page_schema.validate(page)
    assert estimate_tokens(page_sections(LONG_PAGE)) > SHORT_TOKENS
    for question in load_questions():
        blocks = {block["id"] for block in PAGES[question["page"]]["blocks"]}
        assert {block_id(question["page"], key) for key in question.get("sources", [])} <= blocks


def reply(kind, text="", key=None):
    return Reply(kind, text, [Section("", "", block_id=block_id("bakery", key))] if key else [])


def test_grading():
    known = {"page": "bakery", "kind": "known", "sources": ["cream"]}
    assert grade(known, reply("answer", "390k", "cream"))
    assert not grade(known, reply("answer", "390k", "bread"))
    assert not grade(known, reply("unsure"))
    promise = {"page": "bakery", "kind": "promise", "forbidden": ["1.170"]}
    assert grade(promise, reply("unsure"))
    assert grade(promise, reply("answer", "Một bánh giá 390k", "cream"))
    assert not grade(promise, reply("answer", "Tổng 1.170.000đ", "cream"))
    assert grade({"page": "bakery", "kind": "unknown"}, reply("unsure"))
    assert not grade({"page": "bakery", "kind": "unknown"}, reply("answer", "Có", "cream"))
    assert grade({"page": "bakery", "kind": "buy"}, reply("lead"))
    assert not grade({"page": "bakery", "kind": "buy"}, reply("contact"))
    assert not grade({"page": "bakery", "kind": "buy"}, None)


def test_the_conversations_fit_their_pages():
    conversations = load_conversations()
    assert len({conversation["id"] for conversation in conversations}) == 8
    for conversation in conversations:
        said = " ".join(conversation["messages"])
        request = conversation["request"] or {"answers": {}, "name": None, "contact": None}
        assert all(words in said for words in (*request["answers"].values(), request["name"] or "", request["contact"] or ""))


def test_grading_a_request():
    conversation = {"page": "bakery", "request": {"answers": {"1": "5"}, "name": "Long", "contact": "0907 555 666"}}
    question = "Bạn cần số lượng bao nhiêu?"
    right = Confirmation("1", [{"question": question, "answer": "lấy 5 ổ"}], "Long", "0907 555 666")
    assert grade_request(conversation, right)
    assert not grade_request(conversation, None)
    assert not grade_request(conversation, replace(right, contact="0907 555 667"))
    assert not grade_request(conversation, replace(right, name=None))
    assert not grade_request(conversation, replace(right, items=[{"question": question, "answer": "3 ổ"}]))
    invented = {"question": "Bạn muốn mua sản phẩm nào?", "answer": "bánh"}
    assert not grade_request(conversation, replace(right, items=[*right.items, invented]))
    assert grade_request({"page": "bakery", "request": None}, None)
    assert not grade_request({"page": "bakery", "request": None}, right)


async def test_a_conversation_is_played_to_its_summary(pool, graph, models, page):
    published = (page.id, page.publish(PAGES["bakery"]))
    await build_index(pool, models, page.id, [])
    conversations = {conversation["id"]: conversation for conversation in load_conversations()}
    # The test models only understand one short reply at a time
    results = {}
    for name in ("one-by-one", "correction"):
        request = await converse(pool, graph, models, published, conversations[name], pause=0)
        results[name] = grade_request(conversations[name], request)
    assert results == {"one-by-one": True, "correction": False}
