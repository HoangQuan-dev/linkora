"""Turns a command of the page's owner into block contents. The model writes them; code removes facts it was not told."""

import logging

from .facts import find_address, is_told
from .models import BlockDrafts, DraftBlock, Models, Usage

logger = logging.getLogger(__name__)


def to_content(block: DraftBlock, command: str) -> dict:
    """The block as the page stores it. What the owner did not say is empty, and `isTrimmed` tells that the model had written it."""
    is_trimmed = False

    def told(text: str, is_title: bool = False) -> str:
        nonlocal is_trimmed
        if is_told(text, command, is_title=is_title):
            return text
        is_trimmed = True
        return ""

    def address(text: str) -> str:
        nonlocal is_trimmed
        found = find_address(text, command)
        is_trimmed = is_trimmed or bool(text and not found)
        return found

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
    return {"type": block.type, "content": content, "isTrimmed": is_trimmed}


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
