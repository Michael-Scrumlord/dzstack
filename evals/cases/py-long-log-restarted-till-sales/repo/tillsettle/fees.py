"""The card processor keeps a share of card takings; cash is banked whole."""

CARD_RATE_BP = 135  # 1.35 %, in basis points


def card_fee(card_pence: int) -> int:
    """The fee on a day's card total, rounded half up to a penny."""
    return (card_pence * CARD_RATE_BP + 5000) // 10000
