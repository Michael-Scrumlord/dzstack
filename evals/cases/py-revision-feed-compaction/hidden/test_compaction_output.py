import json
import subprocess
import sys
from dataclasses import dataclass

import pytest

from revision_feed import Record, compact


@dataclass(frozen=True)
class CollidingKey:
    label: str

    def __hash__(self):
        return 17


def test_empty_and_singleton_feeds():
    assert compact(iter(())) == []
    lone_deletion = Record(None, -4, None)
    assert compact(iter([lone_deletion])) == [lone_deletion]


def test_revision_order_ties_and_deletions_on_a_stream():
    rows = [
        Record("panel", -5, "First panel"),
        Record("hinge", 7, "First hinge"),
        Record("knob", 0, None),
        Record("panel", 4, None),
        Record("stop", 1, "Door stop"),
        Record("hinge", 7, "Second hinge"),
        Record("hinge", 7, None),
        Record("panel", 3, "Stale panel"),
        Record("knob", 0, ""),
        Record("panel", 4, "Restored panel"),
        Record("stop", -2, None),
        Record("hinge", 6, "Stale hinge"),
    ]
    expected = [
        Record("panel", 4, "Restored panel"),
        Record("hinge", 7, None),
        Record("knob", 0, ""),
        Record("stop", 1, "Door stop"),
    ]
    assert compact(record for record in rows) == expected


def test_mixed_keys_use_dictionary_equality_and_handle_collisions():
    base = float("nan")
    other = float("nan")
    rows = [
        Record(CollidingKey("east"), 0, "East"),
        Record(1, 1, "One"),
        Record(("shelf", 1), 2, "Shelf"),
        Record(CollidingKey("west"), 3, "West"),
        Record("", 4, None),
        Record(base, 1, "Initial"),
        Record(True, 1, "Same key as one"),
        Record(CollidingKey("east"), 5, "New east"),
        Record(other, 1, "Separate key"),
        Record(base, 2, "New version"),
    ]
    expected = [
        Record(CollidingKey("east"), 5, "New east"),
        Record(True, 1, "Same key as one"),
        Record(("shelf", 1), 2, "Shelf"),
        Record(CollidingKey("west"), 3, "West"),
        Record("", 4, None),
        Record(base, 2, "New version"),
        Record(other, 1, "Separate key"),
    ]
    assert compact(rows) == expected


@pytest.mark.parametrize("live_only", [False, True])
def test_jsonl_export_applies_live_filter_after_choosing_winners(tmp_path, live_only):
    rows = [
        {"key": "door", "revision": 2, "value": "Front door"},
        {"key": "mat", "revision": -1, "value": ""},
        {"key": "door", "revision": 3, "value": None},
        {"key": "door", "revision": 2, "value": "Stale door"},
        {"key": "lamp", "revision": 0, "value": None},
        {"key": "lamp", "revision": 0, "value": "Éclairage"},
    ]
    source = tmp_path / "catalog.jsonl"
    source.write_text("\n\n".join(map(json.dumps, rows)) + "\n", encoding="utf-8")
    flags = ["--live-only"] if live_only else []
    result = subprocess.run(
        [sys.executable, "-m", "revision_feed", *flags, str(source)],
        text=True,
        encoding="utf-8",
        capture_output=True,
        check=True,
    )
    expected = [rows[1], rows[5]] if live_only else [rows[2], rows[1], rows[5]]
    assert [json.loads(line) for line in result.stdout.splitlines()] == expected
