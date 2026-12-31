"""Answers one message: sort it, find knowledge, write an answer, check it."""

from dataclasses import dataclass
from typing import Literal, NotRequired, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime
from psycopg_pool import AsyncConnectionPool

from .indexing import find_knowledge
from .knowledge import Section
from .models import Draft, Models, Question, Route
from .money import unsupported_amounts

# Fixed texts, so that a message can never change them. Other languages get English.
TEXTS = {
    "vi": {
        "unsure": "Mình không chắc về điều này vì trang không ghi rõ. Bạn hỏi trực tiếp {owner} nhé.",
        "buy": "Bạn liên hệ trực tiếp với {owner} để đặt hoặc trao đổi thêm nhé.",
        "other": "Mình chỉ trả lời câu hỏi về nội dung của trang này. Chuyện khác, bạn liên hệ trực tiếp {owner} nhé.",
    },
    "en": {
        "unsure": "I'm not sure, because this page does not say. Please ask {owner} directly.",
        "buy": "Please contact {owner} directly to order or talk about the details.",
        "other": "I can only answer questions about this page. For anything else, please contact {owner} directly.",
    },
}


@dataclass(frozen=True)
class Reply:
    kind: Literal["answer", "unsure", "contact"]
    text: str
    sources: list[Section]


@dataclass(frozen=True)
class Context:
    pool: AsyncConnectionPool
    models: Models
    page_id: str
    version_id: str


class State(TypedDict):
    question: Question
    route: NotRequired[Route]
    sources: NotRequired[list[Section] | None]
    draft: NotRequired[Draft]
    # None when the published version cannot be used yet
    reply: NotRequired[Reply | None]


def _fixed_reply(state: State, kind: Literal["unsure", "contact"], text: str) -> dict:
    texts = TEXTS.get(state["route"].language[:2].lower(), TEXTS["en"])
    return {"reply": Reply(kind, texts[text].format(owner=state["question"].owner), [])}


async def classify(state: State, runtime: Runtime[Context]) -> dict:
    return {"route": await runtime.context.models.route(state["question"])}


async def retrieve(state: State, runtime: Runtime[Context]) -> dict:
    context = runtime.context
    wanted = state["route"].question.strip() or state["question"].text
    return {"sources": await find_knowledge(context.pool, context.models, context.page_id, context.version_id, wanted)}


async def answer(state: State, runtime: Runtime[Context]) -> dict:
    route = state["route"]
    return {"draft": await runtime.context.models.answer(state["question"], route.question, route.language, state["sources"])}


def check(state: State) -> dict:
    draft, sources = state["draft"], state["sources"]
    numbers = sorted(set(draft.source_numbers))
    text = draft.answer.strip()
    if not draft.answerable or not text or not numbers or numbers[0] < 1 or numbers[-1] > len(sources):
        return _fixed_reply(state, "unsure", "unsure")
    used = [sources[number - 1] for number in numbers]
    if unsupported_amounts(text, "\n".join(source.text for source in used)):
        return _fixed_reply(state, "unsure", "unsure")
    return {"reply": Reply("answer", text, used)}


def contact(state: State) -> dict:
    return _fixed_reply(state, "contact", state["route"].intent)


def _build():
    graph = StateGraph(State, context_schema=Context)
    for node in (classify, retrieve, answer, check, contact):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "classify")
    graph.add_conditional_edges(
        "classify", lambda state: "retrieve" if state["route"].intent == "question" else "contact", ["retrieve", "contact"]
    )
    graph.add_conditional_edges("retrieve", lambda state: "answer" if state["sources"] else END, ["answer", END])
    graph.add_edge("answer", "check")
    graph.add_edge("check", END)
    graph.add_edge("contact", END)
    return graph.compile()


graph = _build()


async def answer_question(pool: AsyncConnectionPool, models: Models, page_id: str, version_id: str, question: Question) -> Reply | None:
    result = await graph.ainvoke({"question": question}, context=Context(pool, models, page_id, version_id))
    return result.get("reply")
