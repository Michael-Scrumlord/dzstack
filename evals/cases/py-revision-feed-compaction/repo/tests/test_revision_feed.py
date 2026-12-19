import json
import subprocess
import sys
from io import StringIO

import pytest

from revision_feed import Record, compact
from revision_feed.jsonl import FeedFormatError, read_records, write_records


def test_compact_keeps_the_highest_revision_in_first_seen_order():
    desk = Record("desk", 6, "Oak desk")
    lamp = Record("lamp", 2, "Reading lamp")
    assert compact([Record("desk", 1, "Desk"), lamp, desk]) == [desk, lamp]


def test_compact_accepts_a_generator():
    records = (Record("desk", revision, "Desk") for revision in [3, 2, 1])
    assert compact(records) == [Record("desk", 3, "Desk")]


def test_read_records_skips_blank_lines():
    stream = StringIO('\n{"key":"desk","revision":1,"value":"Desk","region":"west"}\n')
    assert list(read_records(stream)) == [Record("desk", 1, "Desk")]


def test_read_records_reports_invalid_rows():
    with pytest.raises(FeedFormatError) as error:
        list(read_records(['\n', '{"key":"desk","revision":true,"value":null}\n']))
    assert error.value.line_number == 2


def test_write_records_can_omit_deletions():
    output = StringIO()
    write_records(
        [Record("desk", 2, None), Record("lamp", 1, "")], output, live_only=True
    )
    assert [json.loads(line) for line in output.getvalue().splitlines()] == [
        {"key": "lamp", "revision": 1, "value": ""}
    ]


def test_module_reads_stdin_and_writes_compacted_jsonl():
    result = subprocess.run(
        [sys.executable, "-m", "revision_feed"],
        input=(
            '{"key":"desk","revision":1,"value":"Desk"}\n'
            '{"key":"desk","revision":2,"value":null}\n'
        ),
        text=True,
        capture_output=True,
        check=True,
    )
    assert json.loads(result.stdout) == {"key": "desk", "revision": 2, "value": None}
