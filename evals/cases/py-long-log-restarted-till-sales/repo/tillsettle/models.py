"""What the tills send (README, "What a till sends")."""
from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Sale:
    seq: int
    sold_at: datetime
    pence: int
    method: str


@dataclass(frozen=True)
class Upload:
    upload_id: int
    terminal: str
    boot: int
    received: datetime
    sales: tuple[Sale, ...]


@dataclass(frozen=True)
class ZReport:
    terminal: str
    count: int
    pence: int
