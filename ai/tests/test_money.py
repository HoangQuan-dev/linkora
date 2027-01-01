import pytest

from linkora_ai.money import unsupported_amounts


@pytest.mark.parametrize(
    ("answer", "source"),
    [
        ("Gói Cơ bản giá 5.000.000đ, gồm 100 ảnh.", "Giá: 5.000.000đ. 100 ảnh."),
        ("Khoảng 5 triệu.", "Giá: 5.000.000đ"),
        ("Giá 5tr nhé", "5,000,000 VND"),
        ("Giá 4,5 triệu đồng", "4.500.000 đ"),
        ("4 triệu rưỡi", "4.500.000đ"),
        ("1tr5", "1.500.000đ"),
        ("2tr350", "2.350.000đ"),
        ("năm triệu đồng", "5.000.000đ"),
        ("500 nghìn", "500k"),
        ("500.000 đồng", "Từ 500k"),
        ("From 5 million VND", "5 triệu"),
        ("It costs $50", "50 USD"),
        ("It costs $1,250.50", "$1250.50"),
        ("Từ 5 triệu đến 7 triệu", "5-7 triệu"),
        ("Đặt cọc 30%", "đặt cọc 30 % khi giữ lịch"),
        ("Giao hàng miễn phí", "Miễn phí giao hàng"),
        ("Giá 5.000.000đ", "Giá: 5.000.000"),
        ("Gồm 100 ảnh, giao trong 10 ngày, từ năm 2024", "không có số nào"),
        ("It costs $50", "US$50"),
        ("It costs $50", "USD 50"),
        ("Giá 5.500.000đ", "5 triệu 500 nghìn"),
        ("Giá 5.200.000đ", "Giá 5 triệu 200"),
        ("Giá 5 triệu 200", "Giá 5.200.000đ"),
        ("Giá 5 triệu, 100 ảnh", "5.000.000đ, gồm 100 ảnh"),
        ("It costs fifty dollars", "$50"),
        ("Giá nửa triệu", "Phụ thu nửa triệu"),
        ("The fee is $25 for 60 minutes", "$25, 60 minutes online"),
        ("Đặt trước nửa ngày, chụp half an hour", "không có số nào"),
        ("Gọi 0901.234.567", "không có số nào"),
        ("Feel free to ask", "nothing"),
        ("Cần 3 đơn, 2 đêm và thiết kế 3D", "không có số nào"),
    ],
)
def test_accepts_amounts_the_source_has(answer, source):
    assert unsupported_amounts(answer, source) == []


@pytest.mark.parametrize(
    "answer",
    [
        "Giá 4.000.000đ",
        "Giá 4 triệu",
        "Chỉ 499k thôi",
        "bốn triệu đồng",
        "mười hai triệu",
        "four million dong",
        "Giảm 50% cho bạn",
        "Giảm mười phần trăm",
        "It is $5,000,000",
        "Hoàn toàn miễn phí",
        "Delivery is free",
        "Tổng cộng 10.000.000đ",
        "Từ 3-5 triệu",
        "Giá 4000000",
        "It costs US$99",
        "It costs USD 99",
        "USD 1200",
        "EUR 50",
        "Only £99",
        "AUD 80",
        "80 bucks",
        "7M VND",
        "fifty dollars",
        "twenty-five dollars",
        "a hundred dollars",
        "half a million dong",
        "nửa triệu",
        "vài trăm nghìn",
        "fifty percent off",
        "You get it at half price",
        "Giảm một nửa giá",
        "Giảm nửa giá cho bạn",
        "Giá chỉ mười lăm đô",
        "Giá 900",
        "It costs 18",
        "Giá 5 triệu 200",
        "Giá 5 triệu 500 nghìn",
    ],
)
def test_catches_amounts_the_source_does_not_have(answer):
    assert unsupported_amounts(answer, "Giá: 5.000.000đ, đặt cọc 30%, gồm 100 ảnh") != []


def test_accents_may_be_stored_in_two_ways():
    import unicodedata

    assert unsupported_amounts(unicodedata.normalize("NFD", "5 triệu đồng"), "5.000.000đ") == []
