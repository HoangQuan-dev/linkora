import asyncio
import json
import logging

import pytest
from conftest import block, snapshot
from langchain_core.messages import AIMessage
from langchain_core.output_parsers import PydanticOutputParser
from test_api import app, client  # noqa: F401

from linkora_ai.drafts import draft_blocks, to_content
from linkora_ai.facts import is_told
from linkora_ai.fake_models import FakeModels
from linkora_ai.indexing import page_schema
from linkora_ai.models import BlockDrafts, DraftBlock, GeminiModels, Usage


@pytest.mark.parametrize(
    "text, command, is_title, told",
    [
        ("5.000.000đ", "gói cơ bản 5 triệu", False, True),
        ("Từ 500.000đ", "từ 500k", False, True),
        ("5000000", "gói cơ bản 5 triệu", False, True),
        ("3.000.000đ", "thêm bảng giá 3 gói chụp ảnh", False, False),
        ("100 ảnh đã chỉnh màu", "gói cưới 5 triệu", False, False),
        ("100 ảnh đã chỉnh màu", "gói cưới 5 triệu, 100 ảnh", False, True),
        ("Gói 1", "thêm bảng giá 3 gói", True, True),
        ("Gói 1: Cơ bản", "thêm bảng giá 3 gói", True, True),
        ("Gói 1", "thêm bảng giá 3 gói", False, False),
        ("Gói 10 năm", "thêm bảng giá 3 gói", True, False),
        ("Bảo hành 2 năm", "thêm bảng giá 3 gói", True, False),
        ("Gọi 0901234567", "sđt 0901 234 567", False, True),
        ("Gọi 0901.234.567 nhé", "sđt 0901 234 567", False, True),
        ("Gọi 0901234568", "sđt 0901 234 567", False, False),
        ("Gọi +84 901 234 567", "sđt +84901234567", False, True),
        ("https://www.instagram.com/lan/", "instagram.com/lan", False, True),
        ("https://instagram.com/lan", "thêm instagram", False, False),
        ("Viết cho lan@example.com", "email lan@example.com.", False, True),
        ("Viết cho lan@example.com", "email của Lan", False, False),
        ("Miễn phí giao hàng", "câu hỏi về giao hàng", False, False),
        ("Chụp ảnh cưới ở Đà Nẵng.", "mình chụp ảnh cưới", False, True),
        # One unit for a whole list
        ("2 triệu", "3 gói: 2, 5 và 9 triệu", False, True),
        ("5.000.000đ", "3 gói: 2, 5 và 9 triệu", False, True),
        ("3 triệu", "3 gói: 2, 5 và 9 triệu", False, False),
        ("500k", "giá 200/500/900k", False, True),
        ("$500", "Add 3 packages: $200, 500 and 900", False, True),
        ("$900", "Add 3 packages: $200, 500 and 900 for weddings", False, True),
        ("$200", "3 packages at 200, 500 and 900 dollars", False, True),
        ("$3", "Add $200, 3 packages", False, False),
        # Phone numbers in every usual form
        ("Hotline 19001234", "hotline 1900 1234", False, True),
        ("Call (555) 123-4567", "call 555-123-4567", False, True),
        ("Gọi 0901234567", "gọi 84901234567", False, True),
        ("Gói 2 0901234567", "gói 2, gọi 0901 234 567", False, True),
        ("Hotline 19001235", "hotline 1900 1234", False, False),
        # Words with a dot are not always addresses
        ("Chụp ảnh cưới ở TP.HCM.", "chụp ảnh cưới ở tphcm", False, True),
        ("I build with Node.js", "i build with nodejs", False, True),
        ("Xem lanphoto.studio", "thêm trang của mình", False, False),
        ("Xem lan.photo/album", "thêm trang của mình", False, False),
        # Numbers written as words
        ("Giao trong hai ngày", "hỏi đáp về giao hàng", False, False),
        ("Giao trong 2 ngày", "giao trong hai ngày", False, True),
        ("Giao trong hai ngày", "giao trong 2 ngày", False, True),
        ("Delivered in 3 days", "ships in three days", False, True),
        ("Mười năm kinh nghiệm", "mình chụp ảnh cưới", False, False),
        ("Ten years of experience", "I photograph weddings", False, False),
        ("Hơn một trăm khách hàng", "mình chụp ảnh cưới", False, False),
        ("Hai mươi lăm buổi", "khóa học 25 buổi", False, True),
        ("Bảo hành một năm", "thêm máy lọc nước", False, False),
        ("Mỗi năm mình đi hai ngày", "mỗi năm đi 2 ngày", False, True),
        ("Một ngày thật đẹp, từ năm 2015", "một ngày đẹp, từ 2015", False, True),
        # Ways to name a package
        ("Gói 1 (Cơ bản)", "thêm bảng giá 3 gói", True, True),
        ("1. Gói cơ bản", "thêm bảng giá 3 gói", True, True),
    ],
)
def test_only_told_facts_count(text, command, is_title, told):
    assert is_told(text, command, is_title=is_title) == told


def content(command, **fields):
    draft = to_content(DraftBlock(**fields), command)
    assert draft["type"] == fields["type"]
    return draft["content"]


def test_an_invented_price_is_left_out():
    found = content("thêm gói cưới 100 ảnh", type="service", title="Gói cưới", body="100 ảnh", price="5.000.000đ")
    assert found == {"title": "Gói cưới", "description": "100 ảnh", "imageUrl": "", "price": "", "button": None}


def test_an_invented_number_empties_only_its_own_field():
    found = content("gói cưới 5 triệu", type="service", title="Gói cưới", body="Giao trong 10 ngày", price="5.000.000đ")
    assert (found["title"], found["description"], found["price"]) == ("Gói cưới", "", "5.000.000đ")


def test_addresses_come_from_the_command():
    command = "liên kết tới youtu.be/AbC, zalo 0901 234 567"
    assert content(command, type="link", title="Video", addresses=["https://youtu.be/abc"]) == {
        "title": "Video",
        "url": "youtu.be/AbC",
        "icon": "",
    }
    assert content(command, type="link", title="Video", addresses=["youtube.com/lan"])["url"] == ""
    assert content(command, type="link", title="Video", addresses=[])["url"] == ""
    assert content(command, type="social", addresses=["facebook.com/lan", "youtu.be/AbC"]) == {"links": [{"url": "youtu.be/AbC"}]}
    assert content(command, type="social", addresses=["facebook.com/lan"]) == {"links": [{"url": ""}]}
    script = "liên kết tới javascript:alert(1)"
    assert content(script, type="link", title="x", addresses=["javascript:alert(1)"])["url"] == ""


@pytest.mark.parametrize(
    "command, written, kept",
    [
        ("hotline 1900 1234", "19001234", "1900 1234"),
        ("call 555-123-4567", "+5551234567", "555-123-4567"),
        ("call (415) 555-0100", "415-555-0100", "(415) 555-0100"),
        ("gọi 84901234567", "+84901234567", "84901234567"),
        ("hotline 1900 1234", "1900 1235", ""),
        ("giá 15000000", "1500000", ""),
        ("web lan.photography", "https://lan.photography", "lan.photography"),
        ("shop.vn:8080/a", "shop.vn:8080/a", "shop.vn:8080/a"),
        ("bản đồ maps.example.com/@16.05,108.2", "maps.example.com/@16.05,108.2", "maps.example.com/@16.05,108.2"),
    ],
)
def test_addresses_and_phone_numbers_are_found(command, written, kept):
    assert content(command, type="link", title="x", addresses=[written])["url"] == kept


def test_accounts_may_be_joined_with_a_comma():
    found = content("facebook.com/lan,instagram.com/lan", type="social", addresses=["facebook.com/lan", "instagram.com/lan"])
    assert found == {"links": [{"url": "facebook.com/lan"}, {"url": "instagram.com/lan"}]}


def test_says_when_something_was_taken_out():
    told = {"type": "service", "title": "Gói cưới", "price": "5 triệu"}
    assert not to_content(DraftBlock(**told), "gói cưới 5 triệu")["isTrimmed"]
    assert to_content(DraftBlock(**told), "gói cưới")["isTrimmed"]
    assert to_content(DraftBlock(type="link", title="x", addresses=["lan.vn"]), "liên kết")["isTrimmed"]
    assert not to_content(DraftBlock(type="link", title="x"), "liên kết")["isTrimmed"]


async def test_the_model_is_told_what_was_wrong():
    blocks = [{"type": "service", "title": f"Gói {n}", "body": "x" * 300, "price": "y" * 41} for n in range(3)]
    models = GeminiModels.__new__(GeminiModels)
    parser = PydanticOutputParser(pydantic_object=BlockDrafts)

    class Chat:
        def with_structured_output(self, schema, include_raw):
            return self

        async def ainvoke(self, messages):
            try:
                parser.parse(json.dumps({"blocks": blocks}))
            except ValueError as error:
                return {"raw": AIMessage(""), "parsed": None, "parsing_error": error}

    models._chat = Chat()
    with pytest.raises(ValueError) as error:
        await models.draft("x", None, Usage())
    assert "blocks.0.price: String should have at most 40 characters" in str(error.value)[:500]
    assert "yyy" not in str(error.value)


def test_a_button_needs_a_told_address():
    command = "gói cưới, nút đặt lịch gọi 0901 234 567"
    fields = {"type": "service", "title": "Gói cưới", "button_labels": ["Đặt lịch"]}
    assert content(command, **fields, addresses=["tel:0901234567"])["button"] == {"label": "Đặt lịch", "url": "0901 234 567"}
    assert content(command, **fields, addresses=["0901234568"])["button"] is None
    assert content(command, **fields)["button"] is None
    card = content(command, type="custom", title="Lan", button_labels=["A", "B"], addresses=["lan.vn", "0901234567"])
    assert card == {"title": "Lan", "imageUrl": "", "imageAlt": "", "body": "", "buttons": [{"label": "B", "url": "0901 234 567"}]}


def test_an_unknown_answer_stays_empty():
    questions = [{"question": "Bao lâu có hàng?", "answer": "Trong 3 ngày"}, {"question": "Đổi trả thế nào?", "answer": ""}]
    found = content("hỏi đáp về giao hàng", type="faq", questions=questions)
    assert found == {"items": [{"question": "Bao lâu có hàng?", "answer": ""}, {"question": "Đổi trả thế nào?", "answer": ""}]}
    assert content("hỏi đáp", type="faq") == {"items": [{"question": "", "answer": ""}]}


def test_finished_drafts_fit_the_page():
    command = "lan.vn, facebook.com/lan, 0901234567, 5 triệu"
    drafts = [
        DraftBlock(type="link", title="Web", addresses=["lan.vn"]),
        DraftBlock(type="social", addresses=["facebook.com/lan"]),
        DraftBlock(type="text", title="Chào", body="Mình là Lan"),
        DraftBlock(type="service", title="Gói", price="5 triệu", button_labels=["Gọi"], addresses=["0901234567"]),
        DraftBlock(type="faq", questions=[{"question": "Ở đâu?", "answer": "Đà Nẵng"}]),
        DraftBlock(type="custom", title="Thẻ", button_labels=["Web"], addresses=["lan.vn"]),
    ]
    found = [to_content(draft, command) for draft in drafts]
    page_schema.validate(snapshot(*(block(draft["type"], draft["content"]) for draft in found), ai=False))


@pytest.mark.parametrize(
    "fields",
    [
        {"type": "service", "title": "x" * 101},
        {"type": "service", "title": "x", "body": "x" * 1001},
        {"type": "text", "body": "x" * 2001},
        {"type": "service", "title": "x", "price": "x" * 41},
        {"type": "custom", "button_labels": ["a", "b", "c"], "addresses": ["a.vn", "b.vn", "c.vn"]},
        {"type": "image"},
    ],
)
def test_a_block_that_does_not_fit_is_refused(fields):
    with pytest.raises(ValueError):
        DraftBlock(**fields)


class Scripted(FakeModels):
    """Gives these replies one after another; an exception is raised."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.problems = []

    async def draft(self, command, problem, usage):
        self.problems.append(problem)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


TEXT = BlockDrafts(blocks=[DraftBlock(type="text", body="Chào")])


async def test_a_reply_that_does_not_fit_is_asked_once_more():
    models = Scripted(ValueError("title is too long"), TEXT)
    result = await draft_blocks(models, "viết lời chào", Usage())
    assert result == {"blocks": [{"type": "text", "content": {"title": "", "body": "Chào"}, "isTrimmed": False}], "refused": "none"}
    assert models.problems == [None, "title is too long"]

    models = Scripted(ValueError("a"), ValueError("b"), TEXT)
    with pytest.raises(ValueError):
        await draft_blocks(models, "viết lời chào", Usage())
    assert len(models.problems) == 2


async def test_no_blocks_always_have_a_reason():
    assert await draft_blocks(Scripted(BlockDrafts(blocks=[])), "?", Usage()) == {"blocks": [], "refused": "unclear"}
    assert await draft_blocks(Scripted(BlockDrafts(blocks=[], refused="picture")), "thêm ảnh", Usage()) == {
        "blocks": [],
        "refused": "picture",
    }


async def test_the_test_models_draft_a_price_list():
    result = await draft_blocks(FakeModels(), "Thêm bảng giá 3 gói: 2 triệu, 5 triệu và 9 triệu", Usage())
    assert [(b["type"], b["content"]["title"], b["content"]["price"]) for b in result["blocks"]] == [
        ("service", "Gói 1", "2 triệu"),
        ("service", "Gói 2", "5 triệu"),
        ("service", "Gói 3", "9 triệu"),
    ]
    result = await draft_blocks(FakeModels(), "Thêm bảng giá 3 gói chụp ảnh", Usage())
    assert [b["content"]["price"] for b in result["blocks"]] == ["", "", ""]


async def test_the_endpoint(client, app, page, caplog):  # noqa: F811
    caplog.set_level(logging.DEBUG)
    response = await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": " viết đoạn chào bí-mật "})
    assert response.status_code == 200
    assert response.json()["blocks"][0]["content"]["body"] == "viết đoạn chào bí-mật"
    assert "bí-mật" not in caplog.text
    assert (
        await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "x"}, headers={"Authorization": "Bearer wrong"})
    ).status_code == 401
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "  "})).status_code == 422
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "x" * 1001})).status_code == 422

    app.state.models = Scripted(ValueError("bí-mật"), ValueError("bí-mật"))
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "bí-mật"})).status_code == 502
    app.state.models = Scripted(RuntimeError("bí-mật"))
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "bí-mật"})).status_code == 502
    assert "bí-mật" not in caplog.text


async def test_a_model_that_hangs(client, app, page, monkeypatch):  # noqa: F811
    class Hanging(FakeModels):
        async def draft(self, command, problem, usage):
            await asyncio.sleep(60)

    app.state.models = Hanging()
    monkeypatch.setattr("linkora_ai.main.DRAFT_SECONDS", 0.05)
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "x"})).status_code == 504
