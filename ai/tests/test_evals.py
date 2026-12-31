from collections import Counter

from evals.pages import LONG_PAGE, PAGES, PLACES, SEARCHES, block_id
from evals.run import grade, load_questions
from linkora_ai.graph import Reply
from linkora_ai.indexing import SHORT_TOKENS, page_schema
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
    assert grade({"page": "bakery", "kind": "buy"}, reply("contact"))
    assert not grade({"page": "bakery", "kind": "buy"}, None)
