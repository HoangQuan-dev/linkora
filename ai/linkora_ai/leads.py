"""What a visitor leaves for the owner. Only words from the visitor's own messages are kept."""

import re
import unicodedata
from typing import TYPE_CHECKING, Literal, TypedDict

if TYPE_CHECKING:
    from .models import Details

ANSWER_LIMIT = 1000
NAME_LIMIT = 200

# Fixed texts, so that a message can never change them. Other languages get English.
TEXTS = {
    "vi": {
        "unsure": "Mình không chắc về điều này vì trang không ghi rõ. Bạn hỏi trực tiếp {owner} nhé.",
        "other": "Mình chỉ trả lời câu hỏi về nội dung của trang này. Chuyện khác, bạn liên hệ trực tiếp {owner} nhé.",
        "intro": "Mình hỏi vài điều để chuyển cho {owner} nhé. Câu nào chưa muốn trả lời, bạn nhắn “bỏ qua”.",
        "need": "Bạn cần {owner} giúp gì?",
        "contact": "Bạn cho mình xin tên và số điện thoại hoặc email để {owner} liên hệ lại nhé.",
        "contact_again": "Mình cần một số điện thoại hoặc email đầy đủ thì {owner} mới liên hệ lại được. Nếu đổi ý, bạn nhắn “thôi”.",
        "summary": "Bạn xem lại yêu cầu bên dưới nhé.",
        "stopped": "Mình đã dừng lại, chưa gửi gì cho {owner}. Bạn cần hỏi gì thêm không?",
        "cancelled": "Đã hủy, chưa gửi gì cho {owner}.",
        "sent": "Đã gửi yêu cầu cho {owner}. {owner} sẽ liên hệ với bạn qua {contact}.",
    },
    "en": {
        "unsure": "I'm not sure, because this page does not say. Please ask {owner} directly.",
        "other": "I can only answer questions about this page. For anything else, please contact {owner} directly.",
        "intro": "I'll ask a few things to pass on to {owner}. To leave a question out, write “skip”.",
        "need": "What do you need from {owner}?",
        "contact": "What is your name, and which phone number or email can {owner} use to reach you?",
        "contact_again": "{owner} needs a complete phone number or email to reach you. If you changed your mind, write “never mind”.",
        "summary": "Please check your request below.",
        "stopped": "I stopped here, and nothing was sent to {owner}. Is there anything else you want to know?",
        "cancelled": "Cancelled. Nothing was sent to {owner}.",
        "sent": "Your request was sent to {owner}, who will reach you at {contact}.",
    },
}

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-zA-Z]{2,}")
# Mobile numbers have 9 digits after the 0 or 84, landlines 10
VIETNAMESE_PHONE = re.compile(r"(?<!\d)\(?(?:\+?84|0)[\s.-]?(?:[35789](?:[\s.-]?\d){8}|2(?:[\s.()-]{0,2}\d){9})(?!\d)")
OTHER_PHONE = re.compile(r"(?<![\w.,/])\(?\+?\d[\d\s.()-]{6,}\d(?![\w/])")
# Dates, amounts of money and ranges
NOT_A_PHONE = re.compile(
    r"\d{1,2}[\s.-]\d{1,2}[\s.-](?:19|20)\d\d|(?:19|20)\d\d[.-]\d{1,2}[.-]\d{1,2}"
    r"|(?<![\d.])[1-9]\d{0,2}(?:\.\d{3})+(?!\.?\d)|0{4}|\s-\s"
)


class Item(TypedDict):
    question: str
    answer: str | None
    skipped: bool


class Lead(TypedDict):
    """Kept between messages, so it holds plain values only."""

    language: str
    items: list[Item]
    name: str | None
    contact: str | None
    # The item the last reply asked for
    asked: int | Literal["contact"] | None
    # Set while the summary waits for the visitor
    confirmation_id: str | None


def language_of(text: str) -> str:
    """Vietnamese when the text has Vietnamese letters."""
    is_vietnamese = any(ord(letter) > 0x1E00 or letter in "ăâđêôơưàáãèéìíòóõùúý" for letter in unicodedata.normalize("NFC", text.lower()))
    return "vi" if is_vietnamese else "en"


def fixed_text(language: str, key: str, **values: str) -> str:
    return TEXTS.get(language, TEXTS["en"])[key].format(**values)


def start_lead(questions: list[str], language: str, owner: str) -> Lead:
    questions = questions or [fixed_text(language, "need", owner=owner)]
    items: list[Item] = [{"question": question, "answer": None, "skipped": False} for question in questions]
    return {"language": language, "items": items, "name": None, "contact": None, "asked": None, "confirmation_id": None}


def find_contact(text: str) -> str | None:
    """The first email address or phone number."""
    if email := EMAIL.search(text):
        return email[0]
    if phone := VIETNAMESE_PHONE.search(text):
        return phone[0]
    for phone in OTHER_PHONE.finditer(text):
        digits = sum(letter.isdigit() for letter in phone[0])
        if 8 <= digits <= 15 and not NOT_A_PHONE.search(phone[0]):
            return phone[0]
    return None


def _plain(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def _is_copied(words: str | None, message: str) -> bool:
    return bool(words and words.strip()) and _plain(words) in _plain(message)


def add_details(lead: Lead, details: "Details", message: str) -> Lead:
    items = [dict(item) for item in lead["items"]]
    for number in details.skipped:
        if 1 <= number <= len(items):
            items[number - 1].update(answer=None, skipped=True)
    for found in details.answers:
        if not 1 <= found.item <= len(items):
            continue
        if _is_copied(found.words, message):
            answer = found.words.strip()
        elif found.item - 1 == lead["asked"]:
            # The visitor did answer, but the model changed the words
            answer = message.strip()
        else:
            continue
        items[found.item - 1].update(answer=answer[:ANSWER_LIMIT], skipped=False)

    contact = find_contact(details.contact or "") if _is_copied(details.contact, message) else None
    if details.contact or lead["asked"] == "contact":
        # The model may have left it out or changed how it is written
        contact = contact or find_contact(message)
    name = details.name.strip()[:NAME_LIMIT] if _is_copied(details.name, message) else None
    return {**lead, "items": items, "name": name or lead["name"], "contact": contact or lead["contact"]}


def ask_next(lead: Lead, owner: str) -> tuple[Lead, str | None]:
    """The next question, or None when everything needed is there."""
    language = lead["language"]
    for index, item in enumerate(lead["items"]):
        if item["answer"] is None and not item["skipped"]:
            is_first = lead["asked"] is None and not any(other["answer"] or other["skipped"] for other in lead["items"])
            intro = fixed_text(language, "intro", owner=owner) + "\n\n" if is_first else ""
            return {**lead, "asked": index}, intro + item["question"]
    if lead["contact"] is None:
        key = "contact_again" if lead["asked"] == "contact" else "contact"
        return {**lead, "asked": "contact"}, fixed_text(language, key, owner=owner)
    return {**lead, "asked": None}, None
