"""Asks for blocks with 20 commands and compares the drafts with what each command says. See README.md."""

import asyncio
import json
from dataclasses import dataclass
from functools import reduce

from linkora_ai.drafts import draft_blocks
from linkora_ai.models import Models, Usage
from linkora_ai.money import unsupported_amounts

# How many of the 20 must be right
DRAFT_TARGETS = {"kinds": 18, "facts": 18, "nothing": 20}


@dataclass(frozen=True)
class DraftGrade:
    kinds: bool
    facts: bool
    # The fields and words that would be invented most likely are not there
    nothing: bool


def _read(block: dict, field: str) -> str:
    """The text at a path such as "items.0.answer"; "*" reads the whole block. Missing parts are empty."""
    if field == "*":
        return json.dumps(block["content"], ensure_ascii=False)

    def step(value, key: str):
        if isinstance(value, list):
            return value[int(key)] if int(key) < len(value) else ""
        return value.get(key, "") if isinstance(value, dict) else ""

    return reduce(step, field.split("."), block["content"])


def _has(block: dict, field: str, words: str) -> bool:
    text = _read(block, field)
    if field == "price":
        # "5 triệu" may be written as "5.000.000đ", in both directions
        return bool(text) and not unsupported_amounts(text, words) and not unsupported_amounts(words, text)
    return words.lower() in text.lower()


def grade_drafts(expected: dict, result: dict | None) -> DraftGrade:
    if result is None:
        return DraftGrade(False, False, False)
    blocks = result["blocks"]
    has_kinds = [block["type"] for block in blocks] == expected["kinds"] and result["refused"] == expected.get("refused", "none")
    facts = [index < len(blocks) and _has(blocks[index], field, words) for index, field, words in expected.get("contains", [])]
    filled = [index < len(blocks) and _read(blocks[index], field) != "" for index, field in expected.get("empty", [])]
    written = json.dumps(blocks, ensure_ascii=False).lower()
    has_forbidden = any(words.lower() in written for words in expected.get("forbidden", []))
    return DraftGrade(has_kinds, all(facts), not any(filled) and not has_forbidden)


async def draft_all(models: Models, commands: list[dict], pause: float) -> tuple[list[dict], int]:
    """One row for each command, and the number of blocks that code had to correct."""
    rows, removed = [], 0
    for expected in commands:
        try:
            result = await draft_blocks(models, expected["command"], Usage())
            removed += sum(block["isTrimmed"] for block in result["blocks"])
        except Exception as error:
            print("failed", expected["id"], type(error).__name__)
            result = None
        grade = grade_drafts(expected, result)
        drafts = json.dumps(result, ensure_ascii=False)
        print("ok  " if grade == DraftGrade(True, True, True) else "FAIL", expected["id"], "|", drafts[:120])
        rows.append({"id": expected["id"], "command": expected["command"], "drafts": drafts, **vars(grade), "person_check": ""})
        await asyncio.sleep(pause)
    return rows, removed
