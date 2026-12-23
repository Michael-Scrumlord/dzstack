"""The day's accepted sales."""
from dataclasses import dataclass, field

from tillsettle.models import Sale


@dataclass(frozen=True)
class Entry:
    ref: str
    terminal: str
    sale: Sale


def receipt_ref(terminal: str, sale: Sale) -> str:
    """The reference printed on the customer's receipt and quoted for refunds."""
    return f"{terminal}-{sale.seq:04d}"


@dataclass
class Ledger:
    _entries: dict[str, Entry] = field(default_factory=dict)

    def post(self, terminal: str, sale: Sale) -> bool:
        """Accepts a sale. False when it is already in the ledger (a till sent it again)."""
        ref = receipt_ref(terminal, sale)
        if ref in self._entries:
            return False
        self._entries[ref] = Entry(ref, terminal, sale)
        return True

    def entries(self, terminal: str | None = None) -> list[Entry]:
        return [e for e in self._entries.values() if terminal is None or e.terminal == terminal]

    def total(self, terminal: str | None = None, method: str | None = None) -> int:
        return sum(e.sale.pence for e in self.entries(terminal) if method is None or e.sale.method == method)
