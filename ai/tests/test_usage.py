import asyncio

from test_api import app, client, customer, ready, say  # noqa: F401

from linkora_ai.fake_models import FakeModels
from linkora_ai.models import Draft, Usage
from linkora_ai.usage import add_usage, is_over_ceiling

COUNTED = "select row(requests, input_tokens, output_tokens)::text from ai_usage where page_id = %(page)s and kind = '{}'"
CHAT, DRAFT = COUNTED.format("chat"), COUNTED.format("draft")


class Paid(FakeModels):
    """Every call costs 10 tokens in and 1 out."""

    async def route(self, question):
        spend(question.usage)
        return await super().route(question)

    async def answer(self, question, *args):
        spend(question.usage)
        return await super().answer(question, *args)

    async def draft(self, command, problem, usage):
        spend(usage)
        return await super().draft(command, problem, usage)


def spend(usage):
    usage.input_tokens += 10
    usage.output_tokens += 1


async def test_an_answer_is_counted(app, client, ready):  # noqa: F811
    app.state.models = Paid()
    assert (await say(client, ready))[-1][0] == "answer"
    assert ready.value(CHAT) == "(1,20,2)"


async def test_a_rejected_answer_is_counted(app, client, ready):  # noqa: F811
    class Inventing(Paid):
        async def answer(self, question, *args):
            spend(question.usage)
            return Draft(answerable=True, answer="Giá 123.000đ", source_numbers=[1])

    app.state.models = Inventing()
    assert (await say(client, ready))[-1][1]["kind"] == "unsure"
    assert ready.value(CHAT) == "(1,20,2)"


async def test_a_model_that_fails_or_hangs_is_counted(app, client, ready):  # noqa: F811
    class Failing(Paid):
        async def answer(self, *args):
            raise RuntimeError

        async def draft(self, command, problem, usage):
            spend(usage)
            raise ValueError("does not fit")

    app.state.models = Failing()
    assert (await say(client, ready))[-1] == ("error", {"reason": "failed"})
    assert ready.value(CHAT) == "(1,10,1)"
    assert (await client.post("/v1/blocks/draft", json={"pageId": ready.id, "command": "x"})).status_code == 502
    assert ready.value(DRAFT) == "(1,20,2)"


async def test_a_draft_that_takes_too_long_is_counted(app, client, page, monkeypatch):  # noqa: F811
    class Hanging(Paid):
        async def draft(self, command, problem, usage):
            spend(usage)
            await asyncio.sleep(60)

    app.state.models = Hanging()
    monkeypatch.setattr("linkora_ai.main.DRAFT_SECONDS", 0.05)
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "x"})).status_code == 504
    assert page.value(DRAFT) == "(1,10,1)"


async def test_drafts_are_counted_apart_from_answers(app, client, page):  # noqa: F811
    app.state.models = Paid()
    assert (await client.post("/v1/blocks/draft", json={"pageId": page.id, "command": "viết lời chào"})).status_code == 200
    assert page.value(DRAFT) == "(1,10,1)" and page.value(CHAT) is None


async def test_two_at_once_add_up(pool, page):
    await asyncio.gather(*(add_usage(pool, page.id, "chat", Usage(10, 1)) for _ in range(5)))
    assert page.value(CHAT) == "(5,50,5)"


async def test_only_today_counts_towards_the_ceiling(pool, page):
    today = "(now() at time zone 'Asia/Ho_Chi_Minh')::date"
    used = page.value(f"select coalesce(sum(input_tokens + output_tokens), 0)::bigint from ai_usage where day = {today}")
    page.db.execute(f"insert into ai_usage values ({today} - 1, %s, 'chat', 1, 1000, 1000)", (page.id,))
    assert not await is_over_ceiling(pool, used + 11)
    await add_usage(pool, page.id, "chat", Usage(10, 1))
    assert await is_over_ceiling(pool, used + 11)


class Forbidden(FakeModels):
    async def route(self, question):
        raise AssertionError("no model may be called")

    details = answer = draft = route


async def test_at_the_ceiling_no_model_is_called(app, client, ready):  # noqa: F811
    app.state.models, app.state.daily_tokens = Forbidden(), 0
    assert (await say(client, ready))[-1] == ("error", {"reason": "limit_page"})
    assert (await client.post("/v1/blocks/draft", json={"pageId": ready.id, "command": "x"})).status_code == 429
    assert ready.value(CHAT) is None and ready.value(DRAFT) is None
    assert ready.value("select count(*) from chat_usage where page_id = %(page)s") == 0


async def test_a_waiting_request_can_still_be_sent_at_the_ceiling(app, customer, page):  # noqa: F811
    confirmation = await customer.reach_summary()
    app.state.daily_tokens = 0
    assert (await customer.decide(confirmation))["result"] == "sent"


async def test_the_website_reads_the_ceiling(client):  # noqa: F811
    assert (await client.get("/v1/ceiling")).json() == {"dailyTokens": 2_000_000}
