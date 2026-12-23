"""One day's settlement: post the uploads, balance the tills, send the money."""
from collections.abc import Callable
from dataclasses import dataclass

from tillsettle.fees import card_fee
from tillsettle.ledger import Ledger, receipt_ref
from tillsettle.models import Upload, ZReport
from tillsettle.money import pounds
from tillsettle.reconcile import Balance, reconcile


@dataclass(frozen=True)
class Report:
    ledger: Ledger
    balances: list[Balance]

    @property
    def ok(self) -> bool:
        return all(b.ok for b in self.balances)

    @property
    def short_lines(self) -> list[Balance]:
        return [b for b in self.balances if not b.ok]


def settle_day(uploads: list[Upload], z_reports: list[ZReport], log: Callable[[str], None] = print) -> Report:
    ledger = Ledger()
    for upload in sorted(uploads, key=lambda u: (u.received, u.upload_id)):
        log(f"{upload.received:%H:%M:%S} upload u{upload.upload_id:04d} {upload.terminal} boot={upload.boot} sales={len(upload.sales)}")
        for sale in upload.sales:
            word = "posted " if ledger.post(upload.terminal, sale) else "skipped"
            note = "" if word == "posted " else "  already in ledger"
            log(f"{upload.received:%H:%M:%S}   {word} {receipt_ref(upload.terminal, sale)}  "
                f"sold {sale.sold_at:%H:%M:%S}  {pounds(sale.pence):>7} {sale.method}{note}")

    report = Report(ledger, reconcile(ledger, z_reports))
    for b in report.balances:
        verdict = "ok" if b.ok else f"DIFFERS by {b.count - b.z_count:+d} sales, {pounds(b.pence - b.z_pence)}"
        log(f"balance {b.terminal}: z report {b.z_count} sales {pounds(b.z_pence)}, ledger {b.count} sales {pounds(b.pence)}: {verdict}")

    if not report.ok:
        log(f"settlement FAILED: {len(report.short_lines)} till(s) do not balance; nothing sent to the bank")
        return report
    card, cash = ledger.total(method="card"), ledger.total(method="cash")
    log(f"card {pounds(card)} less fee {pounds(card_fee(card))}, cash {pounds(cash)}")
    log(f"settlement sent: {pounds(card - card_fee(card) + cash)}")
    return report
