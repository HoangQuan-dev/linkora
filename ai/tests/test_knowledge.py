import io

import pytest
from conftest import FAQ, SERVICE, block, service, snapshot
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas

from linkora_ai.knowledge import PdfError, page_sections, pdf_sections, split_sections


def pdf(*pages, password=None):
    buffer = io.BytesIO()
    canvas = Canvas(buffer)
    for text in pages:
        canvas.drawString(50, 700, text)
        canvas.showPage()
    canvas.save()
    if not password:
        return buffer.getvalue()
    writer = PdfWriter(clone_from=PdfReader(buffer))
    writer.encrypt(password)
    locked = io.BytesIO()
    writer.write(locked)
    return locked.getvalue()


def test_every_block_becomes_text_under_its_own_id():
    button = {"label": "Đặt lịch", "url": "https://example.com/dat"}
    picture = {"url": "https://example.com/a.webp", "alt": "Cô dâu"}
    faq = {"items": [{"question": "Đi tỉnh không?", "answer": "Có."}, {"question": "Đặt cọc?", "answer": "30%."}]}
    blocks = [
        block("link", {"title": "Album", "url": "https://example.com/album", "icon": ""}),
        block("social", {"links": [{"url": "https://facebook.com/lan"}]}),
        block("text", {"title": "Cách làm", "body": "Gọi trước 15 phút."}),
        block("image", {"images": [picture]}),
        service(),
        block("faq", faq, FAQ),
        block("custom", {"title": "Dự án", "imageUrl": "", "imageAlt": "", "body": "Sơn Trà", "buttons": [button]}),
    ]
    sections = page_sections(snapshot(*blocks))
    text = {section.block_id: "" for section in sections}
    for section in sections:
        text[section.block_id] += section.text
    expected = ["Album", "facebook.com/lan", "Gọi trước 15 phút.", "Cô dâu", "5.000.000đ", "30%.", "Sơn Trà"]
    for item, words in zip(blocks, expected, strict=True):
        assert words in text[item["id"]]
    assert "Chụp ảnh cưới tại Đà Nẵng" in text[None]
    assert any("zalo.me/0900000000" in section.text for section in sections)
    assert [section.title for section in sections if section.block_id == FAQ] == ["Đi tỉnh không?", "Đặt cọc?"]


def test_a_missing_price_is_said_to_be_missing():
    (section,) = [section for section in page_sections(snapshot(service(price=""))) if section.block_id == SERVICE]
    assert "not published" in section.text


def test_pdf_pages_keep_their_number():
    sections = pdf_sections(pdf("Deposit 30%", "Travel is extra"), "file", "Prices.pdf")
    assert [(section.page_number, section.text.strip()) for section in sections] == [(1, "Deposit 30%"), (2, "Travel is extra")]
    assert sections[0].file_id == "file" and sections[0].title == "Prices.pdf"


@pytest.mark.parametrize(
    ("data", "reason"),
    [(b"not a pdf", "unreadable"), (pdf(""), "no_text"), (pdf("secret", password="x"), "encrypted"), (pdf(*["x"] * 201), "too_long")],
)
def test_reports_why_a_pdf_cannot_be_used(data, reason):
    with pytest.raises(PdfError) as error:
        pdf_sections(data, "file", "a.pdf")
    assert error.value.reason == reason


def test_long_sections_are_split_and_keep_their_source():
    long = service()
    long["content"]["description"] = "Một câu mô tả khá dài về dịch vụ. " * 100
    chunks = split_sections(page_sections(snapshot(long)))
    parts = [chunk for chunk in chunks if chunk.block_id == SERVICE]
    assert len(parts) > 2 and all(len(chunk.text) <= 1300 for chunk in parts)
    assert all("Gói cưới Cơ bản" in (chunk.title + chunk.text) for chunk in parts)
