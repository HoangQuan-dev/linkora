"""Turns a published page and its PDF files into text that keeps its source."""

import asyncio
import json
import sys
import unicodedata
from dataclasses import dataclass, replace

from langchain_text_splitters import RecursiveCharacterTextSplitter

from .pdf_reader import PdfError

PDF_SECONDS = 60
CHUNK_CHARACTERS = 1200

splitter = RecursiveCharacterTextSplitter(chunk_size=CHUNK_CHARACTERS, chunk_overlap=150)


@dataclass(frozen=True)
class Section:
    text: str
    # What a person would call this part; empty when it has no words of its own
    title: str
    block_id: str | None = None
    file_id: str | None = None
    page_number: int | None = None


def _lines(*parts: str) -> str:
    return "\n".join(part.strip() for part in parts if part.strip())


def _buttons(buttons: list[dict]) -> str:
    return "\n".join(f"{button['label']}: {button['url']}" for button in buttons)


def _block_texts(kind: str, content: dict) -> list[tuple[str, str]]:
    """The (title, text) pairs of one block."""
    match kind:
        case "link":
            return [(content["title"], f"Link: {content['url']}")]
        case "social":
            return [("", _lines("Social accounts:", *(link["url"] for link in content["links"])))]
        case "text":
            return [(content["title"], content["body"] or content["title"])]
        case "image":
            return [("", _lines("Pictures:", *(image["alt"] for image in content["images"])))]
        case "service":
            price = f"Price: {content['price']}" if content["price"] else "Price: not published, ask the owner"
            buttons = _buttons([content["button"]] if content["button"] else [])
            return [(content["title"], _lines(price, content["description"], buttons))]
        case "faq":
            return [(item["question"], item["answer"]) for item in content["items"]]
        case "custom":
            return [(content["title"], _lines(content["body"], content["imageAlt"], _buttons(content["buttons"])))]
        case "ai":
            return [("", _lines("Ways to contact the owner:", _buttons(content["contacts"])))]
    raise ValueError(f"Unknown block type: {kind}")


def page_sections(snapshot: dict) -> list[Section]:
    sections = [Section(text=_lines(snapshot["title"], snapshot["bio"]), title=snapshot["title"])]
    for block in snapshot["blocks"]:
        for title, text in _block_texts(block["type"], block["content"]):
            # The title belongs to the text, so searching and checking amounts see both
            sections.append(Section(text=_lines(title, text), title=title, block_id=block["id"]))
    return [replace(section, text=unicodedata.normalize("NFC", section.text)) for section in sections if section.text]


# Slow files wait for each other instead of taking the whole service
pdf_slots = asyncio.Semaphore(2)


async def pdf_sections(data: bytes, file_id: str, name: str) -> list[Section]:
    async with pdf_slots:
        process = await asyncio.create_subprocess_exec(
            *(sys.executable, "-m", "linkora_ai.pdf_reader"),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            output, _ = await asyncio.wait_for(process.communicate(data), PDF_SECONDS)
        except TimeoutError as error:
            raise PdfError("unreadable") from error
        finally:
            if process.returncode is None:
                process.kill()
                await process.wait()
    if process.returncode:
        raise PdfError("unreadable")
    result = json.loads(output)
    if "error" in result:
        raise PdfError(result["error"])
    return [Section(text, name, file_id=file_id, page_number=number) for number, text in enumerate(result["pages"], 1) if text]


def split_sections(sections: list[Section]) -> list[Section]:
    return [replace(section, text=part) for section in sections for part in splitter.split_text(section.text)]


def estimate_tokens(sections: list[Section]) -> int:
    # Vietnamese takes about one token for three characters
    return sum(len(section.text) for section in sections) // 3
