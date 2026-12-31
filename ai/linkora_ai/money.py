"""Finds amounts in an answer that its sources do not contain. When in doubt, an amount counts as missing."""

import re
import unicodedata

DIGIT_WORDS = {
    "một": 1, "hai": 2, "ba": 3, "bốn": 4, "năm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}  # fmt: skip
# Numbers made of these are only accepted when the source has the same words
OTHER_WORDS = [
    "a", "half", "half a", "hundred", "thirteen", "fourteen", "sixteen", "seventeen", "eighteen", "nineteen", "few", "couple of", "several",
    "nửa", "mươi", "trăm", "lăm", "mốt", "tư", "vài", "mấy", "chục",
]  # fmt: skip
SCALES = {
    "k": 1e3, "nghìn": 1e3, "ngàn": 1e3, "thousand": 1e3,
    "m": 1e6, "mil": 1e6, "tr": 1e6, "triệu": 1e6, "million": 1e6,
    "tỷ": 1e9, "tỉ": 1e9, "bn": 1e9, "billion": 1e9,
}  # fmt: skip
CURRENCIES = {
    "đ": "vnd", "₫": "vnd", "đồng": "vnd", "dong": "vnd", "vnd": "vnd", "vnđ": "vnd",
    "$": "usd", "us$": "usd", "usd": "usd", "dollars": "usd", "dollar": "usd", "bucks": "usd", "đô": "usd", "đô la": "usd",
    "€": "eur", "eur": "eur", "euro": "eur", "euros": "eur",
    "£": "gbp", "gbp": "gbp", "pounds": "gbp", "a$": "aud", "aud": "aud", "s$": "sgd", "sgd": "sgd", "cad": "cad",
    "¥": "jpy", "jpy": "jpy", "yen": "jpy", "₩": "krw", "krw": "krw", "won": "krw", "cny": "cny", "thb": "thb", "baht": "thb",
    "%": "percent", "phần trăm": "percent", "percent": "percent",
}  # fmt: skip


def any_of(words) -> str:
    return "|".join(re.escape(word) for word in sorted(words, key=len, reverse=True))


NUMBER = r"\d+(?:[.,]\d+)*"
SCALE = rf"(?:{any_of(SCALES)})(?!\w)"
AMOUNT = re.compile(
    rf"(?<![\w.,])(?:(?P<before>{any_of(CURRENCIES.keys() - {'%', 'percent', 'phần trăm'})})\s?)?"
    rf"(?:(?P<low>{NUMBER})\s*(?:-|–|đến|tới|to)\s*)?(?P<number>{NUMBER}|(?:{any_of(DIGIT_WORDS)})(?=\s))"
    rf"(?:\s*(?P<scale>{any_of(SCALES)})(?:(?P<rest>\d{{1,3}})|\s+(?P<half>rưỡi)|\s+(?P<more>{NUMBER})\s*(?P<more_scale>{SCALE}))?(?!\w))?"
    rf"(?:\s*(?P<currency>{any_of(CURRENCIES)})(?!\w))?"
)
# "5 triệu 200" is 5.200.000, but in "5 triệu 200 ảnh" the second number is something else
SPOKEN = re.compile(rf"({NUMBER})\s*(triệu|tr|tỷ|tỉ)\s+(\d{{3}})(?!\w|[.,]\d)")
WORDY = re.compile(
    rf"\b(?P<number>(?:(?:{any_of([*DIGIT_WORDS, *OTHER_WORDS])})[\s-]+)+)"
    rf"(?:{any_of([word for word in (*SCALES, *CURRENCIES) if len(word) > 1])})\b"
)
HALF = re.compile(r"\bhalf[\s-]+(?:(?:of\s+)?the\s+)?(?:price|cost|fee|off)\b|\bnửa\s+(?:giá|tiền|phí)|(?:giảm|bớt)\s+(?:một\s+)?nửa\b")
FREE = re.compile(r"miễn phí|(?<!feel )\bfree\b(?! to\b| time\b)")
PRICE = re.compile(
    r"\b(?:giá|phí|tiền|cọc|giảm|bớt|trả|tổng|prices?|costs?|fees?|pay|charged?|discount|deposit|off|total|rates?|only|chỉ|each)\b"
)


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
        if match["more"]:
            value += _parse(match["more"]) * SCALES[match["more_scale"]]
        found[(currency, round(value, 2))] = match[0].strip()
        if match["low"]:
            found[(currency, round(_parse(match["low"]) * factor, 2))] = match[0].strip()
    return found


def _spoken(match: re.Match) -> float:
    return (_parse(match[1]) + int(match[3]) / 1000) * SCALES[match[2]]


def unsupported_amounts(answer: str, sources: str, *, every_number: bool = False) -> list[str]:
    """`every_number`: also checks numbers that have nothing to do with prices, such as "100 photos"."""
    answer, sources = (unicodedata.normalize("NFC", text).lower() for text in (answer, sources))
    known = _amounts(sources) | {("", _spoken(match)): match[0] for match in SPOKEN.finditer(sources)}
    known_values = {value for _, value in known}
    answer = SPOKEN.sub(lambda match: f"{_spoken(match):.0f}" if _spoken(match) in known_values else match[0], answer)

    def is_known(currency: str, value: float) -> bool:
        if not currency:
            return value in known_values
        return (currency, value) in known or (currency != "percent" and ("", value) in known)

    missing = [words for (currency, value), words in _amounts(answer).items() if not is_known(currency, value)]
    # A single word such as "five" was read as a number above
    missing += [m[0] for m in WORDY.finditer(answer) if m["number"].strip() not in DIGIT_WORDS and m[0] not in sources]
    missing += [match[0] for match in HALF.finditer(answer) if match[0] not in sources]
    if (free := FREE.search(answer)) and not FREE.search(sources):
        missing.append(free[0])

    # Near a word about prices, any number must come from the sources, also without a unit
    known_values |= {_parse(number) for number in re.findall(NUMBER, sources)}
    for sentence in re.split(r"(?<=[.!?])\s+|\n", answer):
        if every_number or PRICE.search(sentence):
            rest = AMOUNT.sub(lambda match: " " if match["scale"] or match["currency"] or match["before"] else match[0], sentence)
            missing += [number for number in re.findall(NUMBER, rest) if _parse(number) not in known_values]
    return missing
