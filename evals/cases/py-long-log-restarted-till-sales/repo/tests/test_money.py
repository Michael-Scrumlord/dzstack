from tillsettle.fees import card_fee
from tillsettle.money import pounds


def test_pounds():
    assert pounds(5) == "0.05"
    assert pounds(123456) == "1,234.56"
    assert pounds(-250) == "-2.50"


def test_card_fee_rounds_half_up():
    assert card_fee(1000) == 14
    assert card_fee(0) == 0
