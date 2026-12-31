"""Finds amounts in an answer that its sources do not contain."""

import re
import unicodedata

DIGIT_WORDS = {
    "một": 1, "hai": 2, "ba": 3, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
}  # fmt: skip
SCALES = {
    "k": 1e3, "nghìn": 1e3, "ngàn": 1e3, "thousand": 1e3,
    "tr": 1e6, "triệu": 1e6, "million": 1e6,
    "tỷ": 1e9, "tỉ": 1e9, "billion": 1e9,
}  # fmt: skip
CURRENCIES = {
    "đ": "vnd", "₫": "vnd", "đồng": "vnd", "dong": "vnd", "vnd": "vnd", "vnđ": "vnd",
    "$": "usd", "usd": "usd", "dollars": "usd", "dollar": "usd", "đô": "usd", "đô la": "usd",
    "€": "eur", "eur": "eur", "euro": "eur", "euros": "eur",
    "%": "percent", "phần trăm": "percent", "percent": "percent",
}  # fmt: skip


def _any(words) -> str:
    return "|".join(re.escape(word) for word in sorted(words, key=len, reverse=True))


NUMBER = r"\d+(?:[.,]\d+)*"
AMOUNT = re.compile(
    rf"(?<![\w.,])(?P<before>[$€])?\s?(?:(?P<low>{NUMBER})\s*(?:-|–|đến|tới|to)\s*)?(?P<number>{NUMBER}|(?:{_any(DIGIT_WORDS)})(?=\s))"
    rf"(?:\s*(?P<scale>{_any(SCALES)})(?:(?P<rest>\d{{1,3}})|\s+(?P<half>rưỡi))?(?!\w))?"
    rf"(?:\s*(?P<currency>{_any(CURRENCIES)})(?!\w))?"
)
# Longer numbers in words, such as "mười hai triệu", are only accepted when the source has the same words
WORDY = re.compile(
    rf"(?:\b(?:{_any(DIGIT_WORDS)}|mươi|trăm|lăm|mốt|hundred|twenty|thirty|forty|fifty|eleven|twelve)\s+){{2,}}"
    rf"(?:{_any(set(SCALES) - {'k', 'tr'})}|{_any({c for c in CURRENCIES if len(c) > 2})})\b"
)
FREE = re.compile(r"miễn phí|(?<!feel )\bfree\b(?! to\b| time\b)")


def _parse(number: str) -> float:
    if number in DIGIT_WORDS:
        return DIGIT_WORDS[number]
    parts = re.split(r"[.,]", number)
    # "4,5" and "1,250.50" end in decimals; "4.500" is grouped by thousands
    if len(parts) > 1 and len(parts[-1]) != 3:
        return float(f"{''.join(parts[:-1])}.{parts[-1]}")
    return float("".join(parts))


def _amounts(text: str) -> dict[tuple[str, float], str]:
    """Maps (currency, value) to the words used. The currency is empty when the text gives none."""
    found: dict[tuple[str, float], str] = {}
    for match in AMOUNT.finditer(text):
        number, scale = match["number"], match["scale"]
        currency = CURRENCIES.get(match["currency"] or match["before"] or "", "")
        digits = re.sub(r"\D", "", number)
        is_amount = scale or currency or len(digits) >= 5 or re.search(r"[.,]\d{3}(?!\d)", number)
        # Phone numbers start with 0 and have no unit
        if not is_amount or (digits.startswith("0") and len(digits) > 3 and not scale and not currency):
            continue
        factor = SCALES.get(scale or "", 1)
        value = _parse(number) * factor
        if match["rest"]:
            value += float(f"0.{match['rest']}") * factor
        if match["half"]:
            value += factor / 2
        found[(currency, round(value, 2))] = match[0].strip()
        if match["low"]:
            found[(currency, round(_parse(match["low"]) * factor, 2))] = match[0].strip()
    return found


def unsupported_amounts(answer: str, sources: str) -> list[str]:
    answer, sources = (unicodedata.normalize("NFC", text).lower() for text in (answer, sources))
    known = _amounts(sources)
    known_values = {value for _, value in known}

    def is_known(currency: str, value: float) -> bool:
        if not currency:
            return value in known_values
        return (currency, value) in known or (currency != "percent" and ("", value) in known)

    missing = [words for (currency, value), words in _amounts(answer).items() if not is_known(currency, value)]
    missing += [match[0] for match in WORDY.finditer(answer) if match[0] not in sources]
    if (free := FREE.search(answer)) and not FREE.search(sources):
        missing.append(free[0])
    return missing
