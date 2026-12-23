"""Stand-in for the upload server: a day's uploads and Z reports, rebuilt from the date (the same every time)."""
import random
from datetime import date, datetime, time, timedelta

from tillsettle.models import Sale, Upload, ZReport

TILLS = [f"T{n:02d}" for n in range(1, 13)]
PRICES = [120, 180, 240, 250, 320, 350, 420, 480, 550, 640, 720, 850, 990, 1250, 1600]
SALT = 17


def load_day(day: date) -> tuple[list[Upload], list[ZReport]]:
    rng = random.Random(day.toordinal() * 1000 + SALT)
    opening = datetime.combine(day, time(7, 0))
    batches: list[tuple[datetime, str, int, tuple[Sale, ...]]] = []
    z_reports = []
    for till in TILLS:
        times = sorted(rng.sample(range(15 * 3600), rng.randint(185, 225)))
        off_before = None
        if rng.random() < 0.3:
            off_before = len(times) - rng.randint(4, 9)
        boot, seq, total, pending = 1, 0, 0, []
        sent: list[tuple[Sale, ...]] = []

        def send(sales: tuple[Sale, ...], boot_now: int, when: datetime) -> None:
            batches.append((when, till, boot_now, sales))

        for index, second in enumerate(times):
            sold_at = opening + timedelta(seconds=second)
            if index == off_before:
                if pending:
                    sent.append(tuple(pending))
                    send(sent[-1], boot, opening + timedelta(seconds=times[index - 1] + 2))
                    pending = []
                boot, seq = boot + 1, 0
                if sent:  # the last batch before it went off was never acknowledged
                    send(sent[-1], boot, max(sold_at - timedelta(seconds=5), opening + timedelta(seconds=times[index - 1] + 3)))
            seq += 1
            sale = Sale(seq, sold_at, rng.choice(PRICES), "card" if rng.random() < 0.7 else "cash")
            total += sale.pence
            pending.append(sale)
            if len(pending) >= rng.randint(9, 30) or index == len(times) - 1:
                batch = tuple(pending)
                sent.append(batch)
                pending = []
                when = sold_at + timedelta(seconds=rng.randint(2, 20))
                send(batch, boot, when)
                if rng.random() < 0.04:  # acknowledgement lost
                    send(batch, boot, when + timedelta(seconds=rng.randint(60, 400)))
        z_reports.append(ZReport(till, len(times), total))
    batches.sort(key=lambda b: (b[0], b[1]))
    uploads = [Upload(number, till, boot, when, sales) for number, (when, till, boot, sales) in enumerate(batches, 1)]
    return uploads, z_reports
