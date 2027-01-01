"""Stands in for Gemini in tests and when there is no key. It matches words; it does not understand them."""

import re
import unicodedata
import zlib

from .knowledge import Section
from .leads import Lead, find_contact, language_of
from .models import EMBEDDING_SIZE, BlockDrafts, Details, Draft, DraftBlock, FoundAnswer, Question, QuestionAndAnswer, Route, Usage

NOTES = {"vi": "[Chạy thử, không dùng AI]", "en": "[Test mode, no AI used]"}
COMMON = set("bao nhieu gia la gi co khong toi ban minh the nao cho va cua what is the how much do you a an of are it".split())


def _words(text: str) -> set[str]:
    plain = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    plain = "".join(letter for letter in plain if not unicodedata.combining(letter))
    return set(re.findall(r"\w+", plain)) - COMMON


class FakeModels:
    name = "fake"

    async def route(self, question: Question) -> Route:
        text = question.text.lower()
        intent = "question"
        if re.search(r"muốn (đặt|mua|hợp tác|thuê)|want to (book|buy|order|hire)", text):
            intent = "buy"
        elif re.search(r"thời tiết|weather|ignore|bỏ qua", text):
            intent = "other"
        elif question.asked and "?" not in text:
            intent = "buy"
        return Route(intent=intent, language=language_of(text), question=question.text)

    async def answer(self, question: Question, search_text: str, language: str, sources: list[Section]) -> Draft:
        wanted = _words(search_text)
        matches = [len(wanted & _words(source.text)) for source in sources]
        best = max(range(len(sources)), key=matches.__getitem__, default=None)
        if best is None or not matches[best]:
            return Draft(answerable=False, answer="", source_numbers=[])
        note = NOTES.get(language, NOTES["en"])
        return Draft(answerable=True, answer=f"{note} {sources[best].text[:400]}", source_numbers=[best + 1])

    async def details(self, question: Question, lead: Lead) -> Details:
        # In "20/3, how many photos?" only the part before the question is an answer
        text = question.text.rpartition(",")[0] if "?" in question.text else question.text
        if re.search(r"^(thôi|never mind)", text.lower()):
            return Details(stop=True)
        if change := re.search(r"(?:đổi sang|change to) (.+)", text):
            return Details(answers=[FoundAnswer(item=1, words=change[1])])
        contact = find_contact(text)
        if lead["asked"] == "contact":
            name = text.partition(",")[0] if contact and "," in text else None
            return Details(name=name, contact=contact)
        if not isinstance(lead["asked"], int) or not text or re.search(r"ignore|quy tắc", text.lower()):
            return Details(contact=contact)
        number = lead["asked"] + 1
        if re.search(r"bỏ qua|skip", text.lower()):
            return Details(skipped=[number])
        return Details(answers=[FoundAnswer(item=number, words=text)], contact=contact)

    async def draft(self, command: str, problem: str | None, usage: Usage) -> BlockDrafts:
        text = command.lower()
        if re.search(r"ảnh cho trang|picture block", text):
            return BlockDrafts(blocks=[], refused="picture")
        if packages := re.search(r"(\d) (gói|packages)", text):
            name = "Gói" if packages[2] == "gói" else "Package"
            prices = re.findall(r"\d+ triệu|\$\d+", text)
            count = min(int(packages[1]), 6)
            prices += [""] * count
            return BlockDrafts(blocks=[DraftBlock(type="service", title=f"{name} {i + 1}", price=prices[i]) for i in range(count)])
        if re.search(r"hỏi đáp|faq", text):
            question = QuestionAndAnswer(question="Bao lâu thì có hàng?" if language_of(text) == "vi" else "How long does delivery take?")
            return BlockDrafts(blocks=[DraftBlock(type="faq", questions=[question])])
        if re.search(r"liên kết|link", text):
            addresses = re.findall(r"\S+\.\S+", command)
            return BlockDrafts(blocks=[DraftBlock(type="link", title="Link", addresses=addresses[:1])])
        return BlockDrafts(blocks=[DraftBlock(type="text", body=command)])

    async def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._vector(text) for text in texts]

    async def embed_query(self, text: str) -> list[float]:
        return self._vector(text)

    def _vector(self, text: str) -> list[float]:
        vector = [0.0] * EMBEDDING_SIZE
        vector[0] = 0.01
        for word in _words(text):
            vector[1 + zlib.crc32(word.encode()) % (EMBEDDING_SIZE - 1)] += 1
        return vector
