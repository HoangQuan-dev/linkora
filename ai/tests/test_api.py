import asyncio
import json
import uuid

import httpx
import pytest
from conftest import DATABASE_URL, SERVICE, service, snapshot

from linkora_ai.chat import Message, Service, _respond, chat
from linkora_ai.config import Settings
from linkora_ai.fake_models import FakeModels
from linkora_ai.main import create_app

TOKEN = "test-token-for-the-local-service"
TURNS = "select coalesce(sum(turns), 0) from chat_usage where page_id = %(page)s"
CHATS = "select count(*) from events where page_id = %(page)s and type = 'chat'"
MESSAGES = "select count(*) from messages m join conversations c on c.id = m.conversation_id where c.page_id = %(page)s"


def settings(**overrides):
    return Settings(_env_file=None, database_url=DATABASE_URL, ai_service_token=TOKEN, ai_fake_models=True, **overrides)


@pytest.fixture
async def app(pool, graph, models):
    app = create_app(settings())
    app.state.pool, app.state.graph, app.state.models = pool, graph, models
    return app


@pytest.fixture
async def client(app):
    transport = httpx.ASGITransport(app)
    async with httpx.AsyncClient(transport=transport, base_url="http://ai", headers={"Authorization": f"Bearer {TOKEN}"}) as client:
        yield client


@pytest.fixture
async def ready(client, page):
    page.publish()
    assert (await client.post("/v1/index", json={"pageId": page.id, "files": []})).status_code == 200
    return page


async def say(client, page, message="Gói cưới giá bao nhiêu?", visitor=None, is_owner=False, start_lead=False):
    body = {
        "username": page.username,
        "visitorId": visitor or str(uuid.uuid4()),
        "message": message,
        "isOwner": is_owner,
        "startLead": start_lead,
    }
    response = await client.post("/v1/chat", json=body)
    assert response.status_code == 200, response.text
    events = [part.split("\n") for part in response.text.strip().split("\n\n")]
    return [(name.removeprefix("event: "), json.loads(data.removeprefix("data: "))) for name, data in events]


async def test_only_the_website_may_ask(app, page):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://ai") as stranger:
        assert (await stranger.post("/v1/index", json={"pageId": page.id, "files": []})).status_code == 401
        assert (await stranger.post("/v1/chat", json={}, headers={"Authorization": "Bearer wrong"})).status_code == 401
        assert (await stranger.get("/health")).status_code == 200


async def test_a_visitor_gets_an_answer_and_finds_it_again(client, ready):
    visitor = str(uuid.uuid4())
    status, (name, answer) = await say(client, ready, visitor=visitor)
    assert status[0] == "status" and name == "answer"
    assert answer["kind"] == "answer" and "5.000.000đ" in answer["text"]
    assert answer["sources"][0]["blockId"] == SERVICE
    params = {"username": ready.username.upper(), "visitorId": visitor}
    history = (await client.get("/v1/chat", params=params)).json()
    assert history["available"] and [message["role"] for message in history["messages"]] == ["visitor", "ai"]
    assert history["messages"][1]["sources"] == answer["sources"]
    stranger = (await client.get("/v1/chat", params={**params, "visitorId": str(uuid.uuid4())})).json()
    assert stranger == {"available": True, "messages": [], "confirmation": None}


async def test_a_conversation_is_counted_once_and_never_for_the_owner(client, ready):
    visitor = str(uuid.uuid4())
    await say(client, ready, visitor=visitor)
    await say(client, ready, visitor=visitor)
    await say(client, ready, is_owner=True)
    assert ready.value(CHATS) == 1


async def test_the_new_price_is_used_as_soon_as_the_page_is_published(client, ready):
    ready.publish(snapshot(service("6.000.000đ")))
    assert (await say(client, ready))[-1] == ("error", {"reason": "unavailable"})
    await client.post("/v1/index", json={"pageId": ready.id, "files": []})
    text = (await say(client, ready))[-1][1]["text"]
    assert "6.000.000đ" in text and "5.000.000đ" not in text


async def test_earlier_answers_are_not_shown_again_after_publishing(client, ready):
    visitor = str(uuid.uuid4())
    await say(client, ready, visitor=visitor)
    ready.publish(snapshot(service("6.000.000đ")))
    await client.post("/v1/index", json={"pageId": ready.id, "files": []})
    history = (await client.get("/v1/chat", params={"username": ready.username, "visitorId": visitor})).json()
    assert history == {"available": True, "messages": [], "confirmation": None}


async def test_a_page_that_changes_during_an_answer_does_not_show_the_old_one(app, client, ready, models):
    class SlowModels(type(models)):
        async def answer(self, *args):
            draft = await super().answer(*args)
            ready.publish(snapshot(service("6.000.000đ")))
            return draft

    app.state.models = SlowModels()
    assert (await say(client, ready))[-1] == ("error", {"reason": "unavailable"})


def hide(page):
    page.db.execute("update pages set hidden_at = now(), hidden_reason = 'x' where id = %s", (page.id,))


async def test_a_hidden_page_does_not_answer(client, ready):
    visitor = str(uuid.uuid4())
    await say(client, ready, visitor=visitor)
    hide(ready)
    params = {"username": ready.username, "visitorId": visitor}
    assert (await client.get("/v1/chat", params=params)).json() == {"available": False, "messages": [], "confirmation": None}
    assert (await say(client, ready, visitor=visitor))[-1] == ("error", {"reason": "unavailable"})
    assert ready.value(TURNS) == 1


async def test_an_answer_is_dropped_when_the_page_is_hidden_meanwhile(app, client, ready, models):
    class SlowModels(type(models)):
        async def answer(self, *args):
            draft = await super().answer(*args)
            hide(ready)
            return draft

    app.state.models = SlowModels()
    assert (await say(client, ready))[-1] == ("error", {"reason": "unavailable"})
    assert ready.value(MESSAGES) == 0


async def test_a_visitor_has_20_messages_a_day_even_at_the_same_moment(client, ready):
    visitor = str(uuid.uuid4())
    replies = await asyncio.gather(*(say(client, ready, visitor=visitor) for _ in range(23)))
    names = [reply[-1] for reply in replies]
    assert sum(name == "answer" for name, _ in names) == 20
    assert names.count(("error", {"reason": "limit_visitor"})) == 3
    assert (await say(client, ready))[-1][0] == "answer"


async def test_a_page_has_200_messages_a_day(client, ready):
    ready.db.execute(
        """insert into chat_usage (page_id, day, visitor_id, turns)
        values (%s, (now() at time zone 'Asia/Ho_Chi_Minh')::date, gen_random_uuid(), 199)""",
        (ready.id,),
    )
    assert (await say(client, ready))[-1][0] == "answer"
    assert (await say(client, ready))[-1] == ("error", {"reason": "limit_page"})
    assert ready.value(TURNS) == 200


async def test_a_slow_or_broken_model_is_reported_and_nothing_is_stored(pool, graph, models, ready):
    class SlowModels(type(models)):
        async def route(self, question):
            await asyncio.sleep(5)

    class BrokenModels(type(models)):
        async def route(self, question):
            raise RuntimeError("no connection")

    for broken, reason in [(SlowModels(), "timeout"), (BrokenModels(), "failed")]:
        app = create_app(settings(answer_timeout_seconds=0.1))
        app.state.pool, app.state.graph, app.state.models = pool, graph, broken
        headers = {"Authorization": f"Bearer {TOKEN}"}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://ai", headers=headers) as client:
            assert (await say(client, ready))[-1] == ("error", {"reason": reason})
    assert ready.value(MESSAGES) == 0


@pytest.mark.parametrize("message", ["", "   ", "a" * 1001])
async def test_refuses_empty_and_long_messages(client, ready, message):
    body = {"username": ready.username, "visitorId": str(uuid.uuid4()), "message": message, "isOwner": False}
    assert (await client.post("/v1/chat", json=body)).status_code == 422


async def test_unknown_pages_and_pages_without_ai_are_unavailable(client, page):
    page.publish(snapshot(ai=False))
    await client.post("/v1/index", json={"pageId": page.id, "files": []})
    assert (await say(client, page))[-1] == ("error", {"reason": "unavailable"})
    params = {"username": "nobody-here", "visitorId": str(uuid.uuid4())}
    assert (await client.get("/v1/chat", params=params)).json() == {"available": False, "messages": [], "confirmation": None}


LEADS = "select count(*) from leads where page_id = %(page)s"
LEAD_EVENTS = "select count(*) from events where page_id = %(page)s and type = 'lead'"


class Customer:
    def __init__(self, client, page):
        self.client, self.page, self.id = client, page, str(uuid.uuid4())

    async def say(self, message, **options):
        return (await say(self.client, self.page, message, self.id, **options))[-1][1]

    async def reach_summary(self):
        for message in ("Mình muốn đặt gói cưới", "20/3"):
            await self.say(message)
        return (await self.say("Mai, 0901234567"))["confirmation"]["id"]

    async def decide(self, confirmation_id, agree=True, is_owner=False):
        body = {
            "username": self.page.username,
            "visitorId": self.id,
            "confirmationId": confirmation_id,
            "agree": agree,
            "isOwner": is_owner,
        }
        response = await self.client.post("/v1/chat/confirm", json=body)
        assert response.status_code == 200, response.text
        return response.json()

    async def history(self):
        return (await self.client.get("/v1/chat", params={"username": self.page.username, "visitorId": self.id})).json()


@pytest.fixture
async def customer(client, page):
    page.publish(snapshot(ask=["Ngày chụp?"]))
    await client.post("/v1/index", json={"pageId": page.id, "files": []})
    return Customer(client, page)


async def test_a_request_is_saved_only_after_the_visitor_agrees(customer, page):
    confirmation = await customer.reach_summary()
    assert page.value(LEADS) == 0
    waiting = (await customer.history())["confirmation"]
    assert waiting == {"id": confirmation, "items": [{"question": "Ngày chụp?", "answer": "20/3"}], "name": "Mai", "contact": "0901234567"}
    decided = await customer.decide(confirmation)
    assert decided["result"] == "sent" and "0901234567" in decided["text"]
    lead = page.db.execute("select answers, name, contact, status from leads where page_id = %s", (page.id,)).fetchone()
    assert lead == ([{"question": "Ngày chụp?", "answer": "20/3"}], "Mai", "0901234567", "new")
    history = await customer.history()
    assert history["confirmation"] is None and history["messages"][-1]["text"] == decided["text"]
    assert page.value(LEAD_EVENTS) == 1 and page.value(CHATS) == 1


async def test_agreeing_twice_creates_one_request(customer, page):
    confirmation = await customer.reach_summary()
    both = await asyncio.gather(customer.decide(confirmation), customer.decide(confirmation))
    again = await customer.decide(confirmation)
    assert [decided["result"] for decided in (*both, again)] == ["sent"] * 3
    assert again["text"] == both[0]["text"]
    assert page.value(LEADS) == 1 and page.value(LEAD_EVENTS) == 1


async def test_a_cancelled_or_replaced_summary_cannot_be_sent(customer, page):
    first = await customer.reach_summary()
    second = (await customer.say("đổi sang ngày 25"))["confirmation"]["id"]
    assert await customer.decide(first) == {"result": "expired", "text": None}
    assert (await customer.history())["confirmation"]["id"] == second
    assert (await customer.decide(second, agree=False))["result"] == "cancelled"
    assert (await customer.decide(second))["result"] == "expired"
    assert page.value(LEADS) == 0


async def test_a_request_cannot_be_sent_to_a_hidden_page(customer, page):
    confirmation = await customer.reach_summary()
    hide(page)
    assert (await customer.decide(confirmation))["result"] == "expired"
    assert page.value(LEADS) == 0


async def test_only_the_visitor_can_send_their_request(client, customer, page):
    confirmation = await customer.reach_summary()
    stranger = Customer(client, page)
    assert (await stranger.decide(confirmation))["result"] == "expired"
    await stranger.say("Gói cưới giá bao nhiêu?")
    assert (await stranger.decide(confirmation))["result"] == "expired"
    assert page.value(LEADS) == 0


async def test_a_summary_survives_publishing_and_the_message_limit(customer, page):
    confirmation = await customer.reach_summary()
    page.publish(snapshot(service("6.000.000đ")))
    page.db.execute("update chat_usage set turns = 20 where page_id = %s", (page.id,))
    history = await customer.history()
    assert not history["available"] and history["confirmation"]["id"] == confirmation
    assert (await customer.decide(confirmation))["result"] == "sent"
    assert page.value(LEADS) == 1


async def test_the_owner_trying_it_out_is_not_counted(customer, page):
    confirmation = await customer.reach_summary()
    await customer.decide(confirmation, is_owner=True)
    assert page.value(LEADS) == 1 and page.value(LEAD_EVENTS) == 0


async def test_the_button_starts_a_request(customer):
    reply = await customer.say("Để lại yêu cầu", start_lead=True)
    assert reply["kind"] == "lead" and reply["text"].endswith("Ngày chụp?") and reply["confirmation"] is None


async def test_strangers_cannot_confirm_or_send_email(app):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://ai") as stranger:
        for path in ("/v1/chat/confirm", "/v1/leads/notify"):
            assert (await stranger.post(path, json={})).status_code == 401


class Interrupted(FakeModels):
    """Waits inside one step until the test lets it go on, or fails there."""

    def __init__(self, step, fails=False):
        self.reached, self.released = asyncio.Event(), asyncio.Event()

        async def run(*args):
            self.reached.set()
            if fails:
                raise RuntimeError("The model is down")
            await self.released.wait()
            return await getattr(FakeModels, step)(self, *args)

        setattr(self, step, run)


@pytest.mark.parametrize("step", ["route", "details", "answer"])
@pytest.mark.parametrize("problem", ["error", "timeout"])
async def test_a_failed_message_leaves_the_summary_as_it_was(app, customer, page, models, step, problem):
    confirmation = await customer.reach_summary()
    app.state.models = Interrupted(step, fails=problem == "error")
    if problem == "error":
        await customer.say("Gói cưới giá bao nhiêu?")
    else:
        with pytest.raises(TimeoutError):
            async with asyncio.timeout(0.3):
                service = Service(app.state.pool, app.state.graph, app.state.models, app.state.daily_tokens)
                await _respond(service, Message(page.username, customer.id, "Gói cưới giá bao nhiêu?", False, False))
    app.state.models = models
    assert (await customer.history())["confirmation"]["id"] == confirmation
    assert (await customer.decide(confirmation))["result"] == "sent"
    assert page.value(LEADS) == 1


async def test_a_message_and_an_agreement_at_once_give_one_request(app, customer, page):
    confirmation = await customer.reach_summary()
    app.state.models = Interrupted("details")
    message = asyncio.create_task(customer.say("đổi sang ngày 25"))
    await app.state.models.reached.wait()
    decision = asyncio.create_task(customer.decide(confirmation))
    await asyncio.sleep(0.2)
    app.state.models.released.set()
    changed = (await message)["confirmation"]
    assert (await decision)["result"] == "expired"
    assert (await customer.decide(changed["id"]))["result"] == "sent"
    assert (await customer.history())["confirmation"] is None
    assert page.value("select jsonb_agg(answers -> 0 ->> 'answer') from leads where page_id = %(page)s") == ["ngày 25"]


async def test_agreeing_and_cancelling_at_once_tell_the_truth(customer, page):
    confirmation = await customer.reach_summary()
    results = [
        decided["result"] for decided in await asyncio.gather(customer.decide(confirmation), customer.decide(confirmation, agree=False))
    ]
    assert results == (["sent", "sent"] if page.value(LEADS) else ["expired", "cancelled"])


async def test_only_the_visible_part_of_the_conversation_is_shared(client, customer, page):
    await customer.say("Chuyện này trước khi xuất bản lại")
    published_at = page.publish(snapshot(ask=["Ngày chụp?"])) and page.value(
        "select max(published_at) from page_versions where page_id = %(page)s"
    )
    await client.post("/v1/index", json={"pageId": page.id, "files": []})
    await customer.decide(await customer.reach_summary())
    assert page.value("select shared_from from leads where page_id = %(page)s") == published_at


async def test_closing_the_page_does_not_break_off_an_answer(app, customer, page):
    confirmation = await customer.reach_summary()
    app.state.models = Interrupted("details")
    service = Service(app.state.pool, app.state.graph, app.state.models, app.state.daily_tokens)

    async def read():
        async for _ in chat(service, Message(page.username, customer.id, "đổi sang ngày 25", False, False), 20):
            pass

    reading = asyncio.create_task(read())
    await app.state.models.reached.wait()
    reading.cancel()
    app.state.models.released.set()
    assert (await customer.decide(confirmation))["result"] == "expired"
    assert (await customer.history())["confirmation"]["items"][0]["answer"] == "ngày 25"
