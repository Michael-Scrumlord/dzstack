import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
LOG = (
    '{"service":"search","status":503,"duration_ms":80}\n'
    '{"service":"checkout","status":201,"duration_ms":15}\n'
    '{"service":"search","status":200,"duration_ms":31}\n'
)


def run_report(*args, log=LOG):
    return subprocess.run(
        [sys.executable, "-m", "request_report", *args],
        cwd=ROOT,
        input=log,
        text=True,
        capture_output=True,
    )


def test_table_from_file(tmp_path):
    path = tmp_path / "requests.jsonl"
    path.write_text(LOG, encoding="utf-8")

    result = run_report(str(path))

    assert result.returncode == 0
    assert result.stderr == ""
    assert result.stdout == (
        "SERVICE\tREQUESTS\tERRORS\tAVG_MS\n"
        "checkout\t1\t0\t15.0\n"
        "search\t2\t1\t55.5\n"
    )


def test_filtered_json_from_stdin():
    result = run_report("--format", "json", "--service", "search", "--min-status", "500")

    assert result.returncode == 0
    assert result.stderr == ""
    assert json.loads(result.stdout) == {
        "requests": 1,
        "services": [{"service": "search", "requests": 1, "errors": 1, "avg_ms": 80.0}],
    }


def test_empty_table():
    result = run_report("--service", "payments")

    assert result.returncode == 0
    assert result.stdout == "SERVICE\tREQUESTS\tERRORS\tAVG_MS\n"
    assert result.stderr == ""


def test_invalid_record_has_no_partial_output():
    result = run_report(log=LOG + '{"service":"search","status":700,"duration_ms":1}\n')

    assert result.returncode == 1
    assert result.stdout == ""
    assert result.stderr


def test_invalid_arguments():
    result = run_report("--min-status", "700")

    assert result.returncode == 2
    assert result.stdout == ""
    assert result.stderr
