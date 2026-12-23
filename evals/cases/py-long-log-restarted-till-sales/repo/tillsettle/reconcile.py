"""Ledger against Z reports."""
from dataclasses import dataclass

from tillsettle.ledger import Ledger
from tillsettle.models import ZReport


@dataclass(frozen=True)
class Balance:
    terminal: str
    z_count: int
    z_pence: int
    count: int
    pence: int

    @property
    def ok(self) -> bool:
        return (self.count, self.pence) == (self.z_count, self.z_pence)


def reconcile(ledger: Ledger, z_reports: list[ZReport]) -> list[Balance]:
    """One balance per till; a till with sales but no Z report counts as reporting nothing."""
    reported = {z.terminal: z for z in z_reports}
    tills = sorted(set(reported) | {e.terminal for e in ledger.entries()})
    balances = []
    for till in tills:
        z = reported.get(till, ZReport(till, 0, 0))
        balances.append(Balance(till, z.count, z.pence, len(ledger.entries(till)), ledger.total(till)))
    return balances
