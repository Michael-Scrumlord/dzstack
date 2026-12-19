import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass
from pathlib import Path


SCHEMA = """
CREATE TABLE IF NOT EXISTS items (
    sku TEXT PRIMARY KEY,
    label TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY,
    sku TEXT NOT NULL REFERENCES items(sku),
    delta INTEGER NOT NULL CHECK (delta != 0),
    note TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS movements_by_sku ON movements(sku);
"""


@dataclass(frozen=True)
class Balance:
    sku: str
    label: str
    on_hand: int


@dataclass(frozen=True)
class Movement:
    delta: int
    note: str


class Stockroom:
    def __init__(self, database: Path):
        self.database = database
        with self._connection() as connection:
            connection.executescript(SCHEMA)

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(self.database)) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            with connection:
                yield connection

    def _require_item(self, connection: sqlite3.Connection, sku: str) -> None:
        item = connection.execute("SELECT 1 FROM items WHERE sku = ?", (sku,)).fetchone()
        if item is None:
            raise ValueError(f"unknown SKU: {sku}")

    def add_item(self, sku: str, label: str) -> None:
        if not sku or any(character.isspace() for character in sku):
            raise ValueError("a SKU must be a non-empty token")
        with self._connection() as connection:
            inserted = connection.execute(
                "INSERT INTO items (sku, label) VALUES (?, ?) ON CONFLICT(sku) DO NOTHING",
                (sku, label),
            )
            if inserted.rowcount == 0:
                raise ValueError(f"SKU already registered: {sku}")

    def adjust(self, sku: str, delta: int, note: str) -> None:
        if delta == 0:
            raise ValueError("a movement must change the stock count")
        with self._connection() as connection:
            self._require_item(connection, sku)
            connection.execute(
                "INSERT INTO movements (sku, delta, note) VALUES (?, ?, ?)",
                (sku, delta, note),
            )

    def balances(self) -> list[Balance]:
        with self._connection() as connection:
            rows = connection.execute(
                """
                SELECT items.sku, items.label, COALESCE(SUM(movements.delta), 0) AS on_hand
                FROM items
                LEFT JOIN movements ON movements.sku = items.sku
                GROUP BY items.sku, items.label
                ORDER BY items.sku
                """
            ).fetchall()
        return [Balance(row["sku"], row["label"], row["on_hand"]) for row in rows]

    def history(self, sku: str) -> list[Movement]:
        with self._connection() as connection:
            self._require_item(connection, sku)
            rows = connection.execute(
                "SELECT delta, note FROM movements WHERE sku = ? ORDER BY id", (sku,)
            ).fetchall()
        return [Movement(row["delta"], row["note"]) for row in rows]
