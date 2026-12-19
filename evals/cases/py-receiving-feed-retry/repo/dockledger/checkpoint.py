import json
from pathlib import Path


class Checkpoint:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> int:
        try:
            contents = self.path.read_text(encoding="utf-8")
        except FileNotFoundError:
            return 0

        record = json.loads(contents)
        sequence = record.get("last_sequence") if isinstance(record, dict) else None
        if type(sequence) is not int or sequence < 0:
            raise ValueError("checkpoint must contain a non-negative last_sequence")
        return sequence

    def save(self, sequence: int) -> None:
        staging = self.path.with_name(self.path.name + ".tmp")
        staging.write_text(
            json.dumps({"last_sequence": sequence}) + "\n", encoding="utf-8"
        )
        staging.replace(self.path)
