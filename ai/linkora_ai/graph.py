"""Answers one message, and takes a request step by step until the visitor agrees to send it."""

import uuid
from dataclasses import dataclass, field, replace
from typing import Annotated, Literal, NotRequired, TypedDict

from langgraph.channels import UntrackedValue
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.runtime import Runtime
from langgraph.types import Command, interrupt
from psycopg_pool import AsyncConnectionPool

from .indexing import find_knowledge
from .knowledge import Section
from .lead_store import answered_items, save_decision
from .leads import Lead, add_details, ask_next, fixed_text, language_of, start_lead
from .models import Draft, Models, Question, Route
from .money import unsupported_amounts


@dataclass(frozen=True)
class Confirmation:
    """The summary the visitor checks before anything is sent."""

    id: str
    items: list[dict]
    name: str | None
    contact: str


@dataclass(frozen=True)
class Reply:
    kind: Literal["answer", "unsure", "contact", "lead"]
    text: str
    sources: list[Section]
    confirmation: Confirmation | None = None


@dataclass(frozen=True)
class Context:
    pool: AsyncConnectionPool
    models: Models
    page_id: str
    version_id: str
    # Also names the kept state, so each conversation has its own
    conversation_id: str
    lead_questions: list[str] = field(default_factory=list)
    greeting: str = ""
    is_owner: bool = False


class State(TypedDict):
    # The only part that is kept until the next message
    lead: NotRequired[Lead | None]
    owner: NotRequired[str]
    question: Annotated[Question, UntrackedValue]
    start_lead: Annotated[bool, UntrackedValue]
    route: NotRequired[Annotated[Route, UntrackedValue]]
    sources: NotRequired[Annotated[list[Section] | None, UntrackedValue]]
    draft: NotRequired[Annotated[Draft, UntrackedValue]]
    # None when the published version cannot be used yet
    reply: NotRequired[Annotated[Reply | None, UntrackedValue]]


def _asked(lead: Lead) -> str:
    match lead["asked"]:
        case int(index):
            return lead["items"][index]["question"]
        case "contact":
            return "Your name, and your phone number or email?"
    return "Is this summary of your request right?"


async def classify(state: State, runtime: Runtime[Context]) -> dict:
    question = state["question"]
    if state["start_lead"]:
        return {"route": Route(intent="buy", language=language_of(runtime.context.greeting), question="")}
    if lead := state.get("lead"):
        question.asked = _asked(lead)
    return {"route": await runtime.context.models.route(question)}


async def collect(state: State, runtime: Runtime[Context]) -> dict:
    """Takes the details from the message, before anything else in it is answered."""
    question = state["question"]
    lead = state.get("lead") or start_lead(runtime.context.lead_questions, state["route"].language, question.owner)
    if state["start_lead"]:
        return {"lead": lead}
    details = await runtime.context.models.details(question, lead)
    if details.stop:
        return {"lead": None, "reply": Reply("lead", fixed_text(lead["language"], "stopped", owner=question.owner), [])}
    return {"lead": {**add_details(lead, details, question.text), "confirmation_id": None}}


def ask(state: State) -> dict:
    """Goes on with the request, below the answer when there is one."""
    owner = state["question"].owner
    lead, text = ask_next(state["lead"], owner)
    reply = state.get("reply") or Reply("lead", "", [])
    if text is None:
        lead = {**lead, "confirmation_id": str(uuid.uuid4())}
        text = fixed_text(lead["language"], "summary")
    return {
        "lead": lead,
        "owner": owner,
        "reply": replace(reply, text=f"{reply.text}\n\n{text}".strip(), confirmation=_confirmation(lead)),
    }


def _confirmation(lead: Lead | None) -> Confirmation | None:
    if not lead or not lead["confirmation_id"]:
        return None
    return Confirmation(lead["confirmation_id"], answered_items(lead), lead["name"], lead["contact"])


async def confirm(state: State, runtime: Runtime[Context]) -> dict:
    context, lead = runtime.context, state["lead"]
    # A button of an older summary must not send this one
    while (decision := interrupt("Send this request?"))["id"] != lead["confirmation_id"]:
        pass
    text = fixed_text(lead["language"], "sent" if decision["agree"] else "cancelled", owner=state["owner"], contact=lead["contact"])
    await save_decision(context.pool, context.page_id, context.conversation_id, lead, decision["agree"], text, context.is_owner)
    return {"lead": None, "reply": Reply("lead", text, [])}


async def retrieve(state: State, runtime: Runtime[Context]) -> dict:
    context = runtime.context
    wanted = state["route"].question.strip() or state["question"].text
    return {"sources": await find_knowledge(context.pool, context.models, context.page_id, context.version_id, wanted)}


async def answer(state: State, runtime: Runtime[Context]) -> dict:
    route = state["route"]
    return {"draft": await runtime.context.models.answer(state["question"], route.question, route.language, state["sources"])}


def check(state: State) -> dict:
    unsure = {"reply": Reply("unsure", fixed_text(state["route"].language, "unsure", owner=state["question"].owner), [])}
    draft, sources = state["draft"], state["sources"]
    numbers = sorted(set(draft.source_numbers))
    text = draft.answer.strip()
    if not draft.answerable or not text or not numbers or numbers[0] < 1 or numbers[-1] > len(sources):
        return unsure
    used = [sources[number - 1] for number in numbers]
    if unsupported_amounts(text, "\n".join(source.text for source in used)):
        return unsure
    return {"reply": Reply("answer", text, used)}


def contact(state: State) -> dict:
    return {"reply": Reply("contact", fixed_text(state["route"].language, "other", owner=state["question"].owner), [])}


def _after_classify(state: State) -> str:
    intent = state["route"].intent
    if state.get("lead") or intent == "buy":
        return "collect"
    return "retrieve" if intent == "question" else "contact"


def _after_collect(state: State) -> str:
    if not state["lead"]:
        return END
    return "retrieve" if state["route"].intent == "question" else "ask"


async def open_graph(state_pool: AsyncConnectionPool) -> CompiledStateGraph:
    saver = AsyncPostgresSaver(state_pool)
    await saver.setup()
    graph = StateGraph(State, context_schema=Context)
    for node in (classify, collect, retrieve, answer, check, contact, ask, confirm):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "classify")
    graph.add_conditional_edges("classify", _after_classify, ["collect", "retrieve", "contact"])
    graph.add_conditional_edges("collect", _after_collect, ["retrieve", "ask", END])
    graph.add_conditional_edges("retrieve", lambda state: "answer" if state["sources"] else END, ["answer", END])
    graph.add_edge("answer", "check")
    graph.add_conditional_edges("check", lambda state: "ask" if state.get("lead") else END, ["ask", END])
    graph.add_conditional_edges("ask", lambda state: "confirm" if state["lead"]["confirmation_id"] else END, ["confirm", END])
    graph.add_edge("contact", END)
    graph.add_edge("confirm", END)
    return graph.compile(checkpointer=saver)


def _thread(conversation_id: str) -> dict:
    return {"configurable": {"thread_id": conversation_id}}


async def _run(graph: CompiledStateGraph, context: Context, step: dict | Command) -> Reply | None:
    result = await graph.ainvoke(step, _thread(context.conversation_id), context=context, durability="exit")
    if not result.get("lead"):
        await graph.checkpointer.adelete_thread(context.conversation_id)
    return result.get("reply")


async def answer_question(graph: CompiledStateGraph, context: Context, question: Question, start_lead: bool = False) -> Reply | None:
    before = await _kept_lead(graph, context.conversation_id)
    reply = None
    try:
        reply = await _run(graph, context, {"question": question, "start_lead": start_lead})
    finally:
        # LangGraph also keeps the state of a run that failed, and then the summary on the screen could not be sent
        if reply is None:
            await _put_back(graph, context.conversation_id, before)
    return reply


async def _put_back(graph: CompiledStateGraph, conversation_id: str, lead: Lead | None) -> None:
    if lead:
        await graph.aupdate_state(_thread(conversation_id), {"lead": lead}, as_node="ask")
    else:
        await graph.checkpointer.adelete_thread(conversation_id)


async def _kept_lead(graph: CompiledStateGraph, conversation_id: str) -> Lead | None:
    return (await graph.aget_state(_thread(conversation_id))).values.get("lead")


async def waiting_confirmation(graph: CompiledStateGraph, conversation_id: str) -> Confirmation | None:
    return _confirmation(await _kept_lead(graph, conversation_id))


async def decide(graph: CompiledStateGraph, context: Context, confirmation_id: str, agree: bool) -> Reply | None:
    """Sends or cancels the request. None when this summary is not waiting any more."""
    waiting = await waiting_confirmation(graph, context.conversation_id)
    if waiting is None or waiting.id != confirmation_id:
        return None
    return await _run(graph, context, Command(resume={"id": confirmation_id, "agree": agree}))
