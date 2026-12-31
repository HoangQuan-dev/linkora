"""Reads the text of a PDF. Runs as its own process, so that a file made to be slow can be stopped."""

import io
import json
import sys
import unicodedata

from pypdf import PdfReader
from pypdf.errors import PyPdfError

MAX_PAGES = 200
MAX_CHARACTERS = 300_000


class PdfError(Exception):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def _clean(text: str) -> str:
    # Broken letter tables give characters that cannot be stored
    text = text.replace("\0", "").encode("utf-8", "ignore").decode()
    return unicodedata.normalize("NFC", text).strip()


def read_pages(data: bytes) -> list[str]:
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise PdfError("encrypted")
        if len(reader.pages) > MAX_PAGES:
            raise PdfError("too_long")
        pages: list[str] = []
        for page in reader.pages:
            pages.append(_clean(page.extract_text()))
            if sum(map(len, pages)) > MAX_CHARACTERS:
                raise PdfError("too_long")
    except (PyPdfError, ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError) as error:
        raise PdfError("unreadable") from error
    if not any(pages):
        raise PdfError("no_text")
    return pages


if __name__ == "__main__":
    try:
        result = {"pages": read_pages(sys.stdin.buffer.read())}
    except PdfError as problem:
        result = {"error": problem.reason}
    print(json.dumps(result))
