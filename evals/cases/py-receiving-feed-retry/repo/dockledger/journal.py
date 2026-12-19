import sqlite3
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Receipt:
    sequence: int
    receipt_id: str
    dock_code: str
    cartons: int


class Journal:
    def __init__(self, path: Path):
        self.path = path

    def record(self, receipt_id: str, dock_code: str, cartons: int) -> None:
        with closing(sqlite3.connect(self.path)) as database, database:
            database.execute(
                """
                CREATE TABLE IF NOT EXISTS receipts (
                    sequence INTEGER PRIMARY KEY,
                    receipt_id TEXT NOT NULL UNIQUE,
                    dock_code TEXT NOT NULL,
                    cartons INTEGER NOT NULL CHECK (cartons > 0)
                )
                """
            )
            database.execute(
                """
                INSERT INTO receipts (receipt_id, dock_code, cartons)
                VALUES (?, ?, ?)
                ON CONFLICT(receipt_id) DO NOTHING
                """,
                (receipt_id, dock_code, cartons),
            )

    def page_after(self, sequence: int, limit: int) -> list[Receipt]:
        if not self.path.exists():
            return []
        with closing(sqlite3.connect(self.path)) as database:
            rows = database.execute(
                """
                SELECT sequence, receipt_id, dock_code, cartons
                FROM receipts
                WHERE sequence > ?
                ORDER BY sequence
                LIMIT ?
                """,
                (sequence, limit),
            ).fetchall()
        return [Receipt(*row) for row in rows]
