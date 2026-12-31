import io

import pytest
from conftest import FAQ, SERVICE, block, service, snapshot
from pypdf import PageObject, PdfReader, PdfWriter
from reportlab.pdfgen.canvas import Canvas

from linkora_ai import knowledge, pdf_reader
from linkora_ai.knowledge import page_sections, pdf_sections, split_sections
from linkora_ai.pdf_reader import PdfError, read_pages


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


async def test_pdf_pages_keep_their_number():
    sections = await pdf_sections(pdf("Deposit 30%", "Travel is extra"), "file", "Prices.pdf")
    assert [(section.page_number, section.text.strip()) for section in sections] == [(1, "Deposit 30%"), (2, "Travel is extra")]
    assert sections[0].file_id == "file" and sections[0].title == "Prices.pdf"


@pytest.mark.parametrize(
    ("data", "reason"),
    [(b"not a pdf", "unreadable"), (pdf(""), "no_text"), (pdf("secret", password="x"), "encrypted"), (pdf(*["x"] * 201), "too_long")],
)
async def test_reports_why_a_pdf_cannot_be_used(data, reason):
    with pytest.raises(PdfError) as error:
        await pdf_sections(data, "file", "a.pdf")
    assert error.value.reason == reason


def odd_letters_pdf():
    """A PDF whose letter table is broken: its text cannot be stored as it is."""
    table = b"/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <FF> endcodespacerange "
    table += b"1 beginbfchar <41> <D835> endbfchar endcmap end"
    text = b"BT /F1 12 Tf 50 700 Td (AB price) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(text), text),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >>",
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(table), table),
    ]
    data, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(data))
        data += b"%d 0 obj\n%s\nendobj\n" % (number, body)
    start = len(data)
    data += b"xref\n0 7\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    return data + b"trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n%d\n%%%%EOF" % start


async def test_letters_that_cannot_be_stored_are_left_out():
    (section,) = await pdf_sections(odd_letters_pdf(), "file", "a.pdf")
    assert "price" in section.text and section.text.encode()


async def test_a_file_that_takes_too_long_is_given_up(monkeypatch):
    monkeypatch.setattr(knowledge, "PDF_SECONDS", 0.01)
    with pytest.raises(PdfError) as error:
        await pdf_sections(pdf("x"), "file", "a.pdf")
    assert error.value.reason == "unreadable"


def test_reading_stops_at_the_character_limit(monkeypatch):
    monkeypatch.setattr(pdf_reader, "MAX_CHARACTERS", 10)
    read = []
    extract = PageObject.extract_text
    monkeypatch.setattr(PageObject, "extract_text", lambda page: read.append(page) or extract(page))
    with pytest.raises(PdfError):
        read_pages(pdf(*["a long line of text"] * 5))
    assert len(read) == 1


def test_long_sections_are_split_and_keep_their_source():
    long = service()
    long["content"]["description"] = "Một câu mô tả khá dài về dịch vụ. " * 100
    chunks = split_sections(page_sections(snapshot(long)))
    parts = [chunk for chunk in chunks if chunk.block_id == SERVICE]
    assert len(parts) > 2 and all(len(chunk.text) <= 1300 for chunk in parts)
    assert all("Gói cưới Cơ bản" in (chunk.title + chunk.text) for chunk in parts)
