from pathlib import Path

from .checkpoint import Checkpoint
from .feed import append_page
from .journal import Journal


def export_receipts(
    journal: Journal,
    checkpoint: Checkpoint,
    csv_path: Path,
    dock_names: dict[str, str],
    page_size: int,
) -> int:
    sequence = checkpoint.load()
    exported = 0

    while page := journal.page_after(sequence, page_size):
        append_page(csv_path, page, dock_names)
        sequence = page[-1].sequence
        checkpoint.save(sequence)
        exported += len(page)

    return exported
