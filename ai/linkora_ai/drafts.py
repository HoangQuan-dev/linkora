"""Turns a command of the page's owner into block contents. The model writes them; code removes facts it was not told."""

import logging
import re

from .models import BlockDrafts, DraftBlock, Models, Usage
from .money import unsupported_amounts

logger = logging.getLogger(__name__)

EMAIL = r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"
WEBSITE = r"(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?"
ADDRESS = re.compile(rf"(?<![\w@./-])(?:{EMAIL}|{WEBSITE})(?!\w)", re.IGNORECASE)
PHONE = re.compile(r"(?<![\w.,])(?:\+|0)\d(?:[ .()-]{0,2}\d){6,13}(?!\d)")
# "Gói 1" or "Gói 1: Cơ bản", but not "Bảo hành 2 năm"
TITLE_NUMBER = re.compile(r"(?<![\w.,])[1-9](?=\s*(?:$|[:–-]))")


def _address_key(address: str) -> str:
    return re.sub(r"^(?:https?://)?(?:www\.)?", "", address.casefold()).rstrip("/")


def _phone_key(phone: str) -> str:
    return re.sub(r"\D", "", phone)


def _find_addresses(text: str) -> tuple[dict[str, str], str]:
    """Maps every web address, email and phone number to its spelling, and returns the text without them."""
    found: dict[str, str] = {}

    def take_address(match: re.Match) -> str:
        address = match[0].rstrip(".,;:!?)\"'")
        found[_address_key(address)] = address
        return " "

    def take_phone(match: re.Match) -> str:
        found[_phone_key(match[0])] = match[0]
        return " "

    return found, PHONE.sub(take_phone, ADDRESS.sub(take_address, text))


def is_told(text: str, command: str, *, is_title: bool = False) -> bool:
    """Whether every number and address in the text is in the command. Other claims are for the owner to check."""
    addresses, words = _find_addresses(text)
    told_addresses, told_words = _find_addresses(command)
    if is_title:
        words = TITLE_NUMBER.sub(" ", words)
    return addresses.keys() <= told_addresses.keys() and not unsupported_amounts(words, told_words, every_number=True)


def to_content(block: DraftBlock, command: str) -> dict:
    """The block as the page stores it. What the owner did not say is empty."""
    told_addresses, _ = _find_addresses(command)

    def told(text: str, is_title: bool = False) -> str:
        return text if is_told(text, command, is_title=is_title) else ""

    def address(text: str) -> str:
        text = re.sub(r"^(?:tel|mailto):", "", text.strip())
        # The owner's own spelling, because a model may change the case of a path
        return told_addresses.get(_address_key(text)) or told_addresses.get(_phone_key(text), "")

    title = told(block.title, is_title=True)
    body = told(block.body)
    urls = [address(text) for text in block.addresses]
    buttons = [{"label": told(label), "url": url} for label, url in zip(block.button_labels, urls, strict=False) if url]
    match block.type:
        case "link":
            content = {"title": title, "url": urls[0] if urls else "", "icon": ""}
        case "social":
            content = {"links": [{"url": url} for url in urls if url] or [{"url": ""}]}
        case "text":
            content = {"title": title, "body": body}
        case "service":
            button = buttons[0] if buttons else None
            content = {"title": title, "description": body, "imageUrl": "", "price": told(block.price), "button": button}
        case "faq":
            items = [{"question": told(item.question), "answer": told(item.answer)} for item in block.questions]
            content = {"items": items or [{"question": "", "answer": ""}]}
        case "custom":
            content = {"title": title, "imageUrl": "", "imageAlt": "", "body": body, "buttons": buttons}
    return {"type": block.type, "content": content}


async def draft_blocks(models: Models, command: str) -> dict:
    """Raises ValueError when the second reply of the model does not fit either."""
    usage = Usage()
    try:
        drafts = await _ask_twice(models, command, usage)
    finally:
        # The command itself is never logged
        logger.info("Block drafts: %s, %d tokens in, %d out", models.name, usage.input_tokens, usage.output_tokens)
    refused = "unclear" if not drafts.blocks and drafts.refused == "none" else drafts.refused
    return {"blocks": [to_content(block, command) for block in drafts.blocks], "refused": refused}


async def _ask_twice(models: Models, command: str, usage: Usage) -> BlockDrafts:
    try:
        return await models.draft(command, None, usage)
    except ValueError as error:
        return await models.draft(command, str(error)[:500], usage)
