import pytest

from linkora_ai.leads import add_details, ask_next, find_contact, start_lead
from linkora_ai.models import Details


def lead_asking(asked, *questions):
    return {**start_lead(list(questions), "vi", "Lan"), "asked": asked}


def details(*answers, **others):
    return Details(answers=[{"item": item, "words": words} for item, words in answers], **others)


def answers(lead):
    return [item["answer"] for item in lead["items"]]


def test_keeps_only_words_the_visitor_wrote():
    lead = add_details(lead_asking(0, "Ngày chụp?", "Ngân sách?"), details((1, "20/3"), (2, "10 triệu")), "Ngày 20/3 nhé")
    assert answers(lead) == ["20/3", None]


def test_uses_the_whole_message_when_the_words_were_changed():
    lead = add_details(lead_asking(0, "Ngày chụp?"), details((1, "ngày 20 tháng 3")), "20/3 nhé")
    assert answers(lead) == ["20/3 nhé"]


def test_takes_several_answers_and_later_corrections():
    lead = add_details(lead_asking(None, "Ngày chụp?", "Ngân sách?"), details((1, "20/3"), (2, "10 Triệu")), "20/3,  10  triệu")
    assert answers(lead) == ["20/3", "10 Triệu"]
    assert answers(add_details(lead, details((1, "ngày 25")), "đổi sang ngày 25")) == ["ngày 25", "10 Triệu"]


def test_ignores_items_that_do_not_exist_and_shortens_long_answers():
    lead = add_details(lead_asking(0, "Ngày chụp?"), details((0, "a"), (2, "a"), (1, "a" * 1000)), "a" * 1000)
    assert answers(lead) == ["a" * 1000]


@pytest.mark.parametrize(
    "text, contact",
    [
        ("sđt mình 0901 234 567", "0901 234 567"),
        ("+84 901-234-567", "+84 901-234-567"),
        ("(+84) 901234567 nhé", "(+84) 901234567"),
        ("0901.234.567.", "0901.234.567"),
        ("mail lan.pham+a@example.com.vn nhé", "lan.pham+a@example.com.vn"),
        ("ngân sách 5.000.000đ", None),
        ("ngân sách 100.000.000", None),
        ("ngày 20/03/2027", None),
        ("20.03.2027 100 khách", None),
        ("gọi mình nhé", None),
        ("lan@example", None),
        ("12345678901234567890", None),
    ],
)
def test_finds_a_contact(text, contact):
    assert find_contact(text) == contact


def test_accepts_a_contact_only_from_the_message():
    lead = lead_asking("contact", "Ngày chụp?")
    assert add_details(lead, details(contact="0999 999 999"), "gọi mình nhé")["contact"] is None
    assert add_details(lead, details(contact="0999 999 999"), "số 0901234567")["contact"] == "0901234567"
    assert add_details(lead, details(contact="Zalo của Mai"), "Zalo của Mai")["contact"] is None
    kept = add_details(lead, details(name="Mai", contact="0901234567"), "Mai, 0901234567")
    assert (kept["name"], kept["contact"]) == ("Mai", "0901234567")
    assert add_details(lead, details(name="Chủ trang"), "gọi mình nhé")["name"] is None


def test_asks_each_question_then_the_contact():
    lead, text = ask_next(start_lead(["Ngày chụp?", "Ngân sách?"], "vi", "Lan"), "Lan")
    assert lead["asked"] == 0 and text.endswith("Ngày chụp?") and "bỏ qua" in text
    lead, text = ask_next(add_details(lead, details(skipped=[1]), "bỏ qua"), "Lan")
    assert lead["asked"] == 1 and text == "Ngân sách?"
    lead, text = ask_next(add_details(lead, details((2, "10 triệu")), "10 triệu"), "Lan")
    assert lead["asked"] == "contact" and "số điện thoại" in text
    lead, again = ask_next(add_details(lead, details(skipped=[3]), "bỏ qua"), "Lan")
    assert lead["asked"] == "contact" and again != text
    lead, text = ask_next(add_details(lead, details(contact="a@example.com"), "a@example.com"), "Lan")
    assert text is None and lead["asked"] is None


def test_asks_what_is_needed_when_the_owner_set_no_questions():
    lead, text = ask_next(start_lead([], "en", "Lan"), "Lan")
    assert "Lan" in text and len(lead["items"]) == 1


@pytest.mark.parametrize(
    "text, contact",
    [
        ("ngày 14 0901234567", "0901234567"),
        ("20-3 0901234567", "0901234567"),
        ("0901234567 2 người", "0901234567"),
        ("0901234567 0912345678", "0901234567"),
        ("0901234567/0912345678", "0901234567"),
        ("0901 234 567 - 0912 345 678", "0901 234 567"),
        ("sđt0901234567", "0901234567"),
        ("0901234567nhé", "0901234567"),
        ("(028) 3822 1234", "(028) 3822 1234"),
        ("+84 (0)901 234 567", "+84 (0)901 234 567"),
        ("84901234567", "84901234567"),
        ("9123 4567", "9123 4567"),
        ("+1 (415) 555-2671", "+1 (415) 555-2671"),
        ("415.555.2671", "415.555.2671"),
        ("5.000.000 - 7.000.000", None),
        ("500000 - 1000000", None),
        ("50.000.000 100", None),
        ("10000000", None),
        ("2026-03-20 10:00", None),
        ("20 03 2027", None),
    ],
)
def test_finds_whole_phone_numbers_only(text, contact):
    assert find_contact(text) == contact


def test_a_changed_contact_is_taken_from_the_message_when_the_model_rewrites_it():
    lead = {**start_lead([], "vi", "Lan"), "contact": "0901 234 567"}
    changed = add_details(lead, Details(contact="0909888777"), "đổi số thành 0909 888 777 nhé")
    assert changed["contact"] == "0909 888 777"
    assert add_details(lead, Details(contact="0909888777"), "đổi số nhé")["contact"] == "0901 234 567"
