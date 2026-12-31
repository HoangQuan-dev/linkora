"""Finds numbers and addresses in a text that the owner's command does not contain."""

import re
import unicodedata

from .money import CURRENCIES, NUMBER, SCALES, any_of, unsupported_amounts

# Addresses -------------------------------------------------------------------

DOMAIN = r"(?:[a-z0-9_-]+\.)+[a-z]{2,}"
# A comma ends an address only when another one follows
PATH = rf"(?:(?![,;](?:https?://|{DOMAIN}))\S)*"
EMAIL = r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"
ADDRESS = re.compile(rf"(?<![\w@./-])(?:{EMAIL}|(?:https?://)?{DOMAIN}(?::\d+)?(?:[/?#]{PATH})?)(?!\w)", re.IGNORECASE)
# "TP.HCM" and "Node.js" look like addresses; without a protocol or path only these endings count
ENDINGS = set(
    "com vn net org info biz edu gov io co me app dev ai xyz site online website store shop link bio page blog art design photo photos "
    "photography studio gallery cafe coffee restaurant club live pro vip top asia tv us uk "
    "au ca sg jp kr eu cloud tech agency academy".split()
)

PHONE = re.compile(r"(?<![\w.,])(?:\+|0)\d(?:[ .()-]{0,2}\d){6,13}(?!\d)")
PHONE_LIKE = re.compile(r"(?<![\w.,])[+(]{0,2}\d(?:[ .()-]{0,2}\d){7,14}(?!\d)")


def _address_key(address: str) -> str:
    return re.sub(r"^(?:https?://)?(?:www\.)?", "", address.casefold()).rstrip("/")


def _addresses(text: str) -> dict[str, str]:
    found = (match[0].rstrip(".,;:!?)\"'") for match in ADDRESS.finditer(text))
    return {_address_key(address): address for address in found}


def _is_surely_address(address: str) -> bool:
    return bool(re.search(r"^www\.|[@/?#]", address.lower())) or address.rpartition(".")[2].lower() in ENDINGS


def _find_phone(phone: str, command: str) -> str | None:
    """The command's own spelling of the number, whatever separators it uses."""
    digits = re.sub(r"\D", "", phone)
    if not 8 <= len(digits) <= 15:
        return None
    # +84 901 234 567 and 0901 234 567 are the same number
    national = re.sub(r"^(?:84|0)(?=\d{9}$)", "", digits)
    prefix = r"(?:\+?84|0)[ .()-]{0,2}" if national != digits else r"[+(]{0,2}"
    match = re.search(rf"(?<!\d){prefix}{r'[ .()-]{0,2}'.join(national)}(?!\d)", command)
    return match and match[0]


def find_address(text: str, command: str) -> str:
    """The owner's own spelling, because a model may change the case of a path. Empty when it is not in the command."""
    text = re.sub(r"^(?:tel|mailto):", "", text.strip())
    if address := _addresses(command).get(_address_key(text)):
        return address
    is_phone = re.fullmatch(r"[+\d .()-]+", text)
    return (is_phone and _find_phone(text, ADDRESS.sub(" ", command))) or ""


# Numbers ---------------------------------------------------------------------

# "Gói 1", "Gói 1: Cơ bản" or "1. Cơ bản", but not "Bảo hành 2 năm"
TITLE_NUMBER = re.compile(r"(?<![\w.,])[1-9](?=\s*(?:$|[:(–-]|\.\s))")

WORDS = {
    "một": 1, "hai": 2, "ba": 3, "bốn": 4, "tư": 4, "năm": 5, "lăm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10, "mốt": 1,
    "a": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}  # fmt: skip
MULTIPLIERS = {"mươi": 10, "trăm": 100, "hundred": 100, "nghìn": 1000, "ngàn": 1000, "thousand": 1000}
LONG_TIMES = ["tuần", "tháng", "năm", "giờ", "week", "month", "year", "hour"]
COUNTED = [
    *LONG_TIMES, "ngày", "phút", "buổi", "khách", "người", "ảnh", "tấm", "gói", "lần", "suất", "album", "video", "sản phẩm", "dự án",
    "day", "minute", "session", "lesson", "photo", "customer", "client", "guest", "people", "time", "package", "product", "project",
]  # fmt: skip
# Without its unit, "năm" can be five or a year
COUNT = re.compile(rf"\b((?:(?:{any_of([*WORDS, *MULTIPLIERS])})[\s-]+)+)({any_of(COUNTED)})s?\b", re.IGNORECASE)


def _count_in_digits(match: re.Match) -> str:
    words, unit = re.split(r"[\s-]+", match[1].lower().strip()), match[2]
    total = current = 0
    for word in words:
        if word == "mươi":
            current *= 10
        elif multiplier := MULTIPLIERS.get(word):
            total += max(current, 1) * multiplier
            current = 0
        elif current % 10 or (current and WORDS[word] >= 10):
            # Two numbers side by side, as in "mỗi năm hai ngày": only the last one belongs to the unit
            total, current = 0, WORDS[word]
        else:
            current += WORDS[word]
    # "Một ngày đẹp trời" and "a day" are not facts
    is_article = len(words) == 1 and total + current == 1 and (words[0] == "a" or unit.lower() not in LONG_TIMES)
    return match[0] if is_article else f"{total + current} {unit}"


UNIT = rf"(?:\s*(?:{any_of(SCALES)})(?!\w))?(?:\s*(?:{any_of(CURRENCIES)})(?!\w))?"
LIST_ITEM = re.compile(rf"(?<![\w.,])(?P<before>[$€£¥])?(?P<number>{NUMBER})(?P<after>{UNIT})")
LIST_SEPARATOR = re.compile(r"\s*(?:[,;]\s+|/\s*)?(?:(?:và|hoặc|and|or)\s+)?")
# "$200, 3 packages": the 3 counts something else
ENDS_LIST = re.compile(r"\s*(?:$|[.,;/)\n]|(?:và|hoặc|and|or|cho|mỗi|for|per|each)\b)")


def _share_units(command: str) -> str:
    """Reads "2, 5 và 9 triệu" as "2 triệu, 5 triệu, 9 triệu"."""
    lists: list[list[re.Match]] = []
    for item in LIST_ITEM.finditer(command):
        last = lists[-1][-1] if lists else None
        between = command[last.end() : item.start()] if last else ""
        if between.strip() and LIST_SEPARATOR.fullmatch(between):
            lists[-1].append(item)
        else:
            lists.append([item])

    shared = []
    for items in lists:
        before = next((item["before"] for item in items if item["before"]), "")
        after = next((item["after"] for item in reversed(items) if item["after"]), "")
        for item in items:
            is_bare = not item["before"] and not item["after"]
            if is_bare and (before or after) and ENDS_LIST.match(command, item.end()):
                shared.append(f"{before}{item['number']}{after}")
    return " ; ".join([command, *shared])


def is_told(text: str, command: str, *, is_title: bool = False) -> bool:
    """Whether every number and address in the text is in the command. Other claims are for the owner to check."""
    text, command = (unicodedata.normalize("NFC", value) for value in (text, command))
    told_addresses = _addresses(command)
    if any(key not in told_addresses and _is_surely_address(address) for key, address in _addresses(text).items()):
        return False
    words, told_words = ADDRESS.sub(" ", text), ADDRESS.sub(" ", command)
    for pattern in (PHONE, PHONE_LIKE):
        words = pattern.sub(lambda match: " " if _find_phone(match[0], told_words) else match[0], words)
    if PHONE.search(words):
        return False
    if is_title:
        words = TITLE_NUMBER.sub(" ", words)
    words = COUNT.sub(_count_in_digits, words)
    told_words = _share_units(COUNT.sub(_count_in_digits, PHONE.sub(" ", told_words)).lower())
    return not unsupported_amounts(words, told_words, every_number=True)
