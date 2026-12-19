"""Exercise the documented Request Report command-line interface."""

import json
import subprocess
import sys

import pytest


TABLE_HEADER = "SERVICE\tREQUESTS\tERRORS\tAVG_MS\n"
START = "2025-06-02T15:00:00Z"
END = "2025-06-02T15:15:00Z"


def run_report(*args, records=(), raw=None):
    log = raw if raw is not None else "".join(json.dumps(row) + "\n" for row in records)
    return subprocess.run(
        [sys.executable, "-m", "request_report", *args],
        input=log,
        text=True,
        capture_output=True,
    )


def request(service="api", status=200, duration_ms=10, **extra):
    return dict(service=service, status=status, duration_ms=duration_ms, **extra)


def assert_success(result):
    assert result.returncode == 0, result.stderr
    assert result.stderr == ""


def assert_error(result, code):
    assert result.returncode == code, result.stderr
    assert result.stdout == ""
    assert result.stderr.strip()


class TestWindowReports:
    def test_json_boundaries_and_fractional_offsets(self, tmp_path):
        path = tmp_path / "shift export.jsonl"
        records = [
            request("edge", 503, 60, timestamp="2025-03-01T03:30:00.25+05:30"),
            request("before", 500, 90, timestamp="2025-02-28T22:00:00.249999Z"),
            request("at-end", 500, 90, timestamp="2025-02-28T17:00:01.000-05:00"),
            request("api", 429, 31, timestamp="2025-02-28T21:00:00.5-01:00"),
            request("edge", 200, 15, timestamp="2025-02-28T22:00:00.999999+00:00"),
            request("after", 200, 90, timestamp="2025-02-28T22:00:01.000001Z"),
        ]
        path.write_text("\n".join(map(json.dumps, records)) + "\n", encoding="utf-8")

        result = run_report(
            str(path),
            "--format", "json",
            "--window", "2025-03-01T00:00:00.25+02:00", "2025-02-28T17:00:01-05:00",
        )

        assert_success(result)
        assert json.loads(result.stdout) == {
            "window": {
                "start": "2025-02-28T22:00:00.250000Z",
                "end": "2025-02-28T22:00:01Z",
            },
            "requests": 3,
            "services": [
                {"service": "api", "requests": 1, "errors": 0, "avg_ms": 31.0},
                {"service": "edge", "requests": 2, "errors": 1, "avg_ms": 37.5},
            ],
        }

    def test_table_combines_window_service_and_status_filters(self):
        records = [
            request("auth", 400, 11, timestamp=START),
            request("auth", 502, 16, timestamp="2025-06-02T10:12:00-05:00"),
            request("auth", 399, 100, timestamp="invalid"),
            request("Auth", 503, 100),
            request("auth", 503, 100, timestamp=END),
        ]

        result = run_report(
            "-", "--service", "auth", "--window", START, END,
            "--min-status", "400", records=records,
        )

        assert_success(result)
        assert result.stdout == f"Window:\t{START}\t{END}\n" + TABLE_HEADER + "auth\t2\t1\t13.5\n"

    @pytest.mark.parametrize("output_format", ["table", "json"])
    def test_empty_report_preserves_canonical_window(self, output_format):
        result = run_report(
            "--window", "2025-06-02T11:00:00.000-04:00", "2025-06-02T15:15:00.001Z",
            "--format", output_format,
            records=[request(timestamp="2025-06-02T14:59:59Z")],
        )

        assert_success(result)
        canonical_end = "2025-06-02T15:15:00.001000Z"
        if output_format == "table":
            assert result.stdout == f"Window:\t{START}\t{canonical_end}\n" + TABLE_HEADER
        else:
            assert json.loads(result.stdout) == {
                "requests": 0, "services": [],
                "window": {"start": START, "end": canonical_end},
            }


class TestWindowErrors:
    @pytest.mark.parametrize(
        "bounds",
        [
            (START,),
            ("2025-06-02T15:00:00", END),
            (START, "2025-06-31T15:15:00Z"),
            ("2025-06-02T15:00:00+00:60", END),
            (START, "2025-06-02T11:00:00-04:00"),
            (START, "2025-06-02T16:00:00+02:00"),
        ],
        ids=["missing-end", "no-offset", "invalid-date", "invalid-offset", "equal", "reversed"],
    )
    def test_bad_window_is_usage_error_before_open(self, tmp_path, bounds):
        result = run_report(str(tmp_path / "missing.jsonl"), "--window", *bounds)
        assert_error(result, 2)

    @pytest.mark.parametrize(
        "extra",
        [
            {},
            {"timestamp": None},
            {"timestamp": 1748876460},
            {"timestamp": "2025-06-02T15:01:00"},
            {"timestamp": "2025-02-29T15:01:00Z"},
            {"timestamp": "2025-06-02T15:01:00.0000001Z"},
        ],
        ids=["missing", "null", "number", "no-offset", "invalid-date", "too-many-digits"],
    )
    def test_invalid_timestamp_on_selected_row_is_input_error(self, extra):
        result = run_report(
            "--window", START, END, "--service", "api", "--min-status", "400",
            "--format", "json",
            records=[request(status=503, timestamp=END), request(status=400, **extra)],
        )
        assert_error(result, 1)

    def test_timestamp_error_prevents_partial_table(self):
        result = run_report(
            "--window", START, END,
            records=[request(timestamp=START), request(timestamp="unknown")],
        )
        assert_error(result, 1)

    def test_base_validation_still_applies_to_filtered_rows(self):
        result = run_report(
            "--window", START, END, "--service", "api",
            records=[request(timestamp=START), request("worker", duration_ms=-1)],
        )
        assert_error(result, 1)


class TestLegacyReports:
    def test_default_table_ignores_timestamp_fields(self):
        records = [
            request("worker", 599, 19, timestamp="2025-06-02T18:00:00Z"),
            request("API", 100, 2, timestamp="unknown"),
            request("worker", 499, 10),
            request("api", 500, 2, timestamp={"epoch": 0}),
        ]
        log = "\n" + "\n".join(map(json.dumps, records)) + "\n \n"
        result = run_report(raw=log)

        assert_success(result)
        assert result.stdout == TABLE_HEADER + "API\t1\t0\t2.0\napi\t1\t1\t2.0\nworker\t2\t1\t14.5\n"

    def test_json_combines_existing_filters(self, tmp_path):
        path = tmp_path / "log.jsonl"
        records = [
            request("api", 499, 99),
            request("API", 500, 100),
            request("api", 500, 12, timestamp="unknown"),
            request("api", 502, 17),
        ]
        path.write_text("\n".join(map(json.dumps, records)) + "\n", encoding="utf-8")

        result = run_report(str(path), "--service", "api", "--min-status", "500", "--format", "json")

        assert_success(result)
        assert result.stdout.endswith("\n")
        assert json.loads(result.stdout) == {
            "requests": 2,
            "services": [{"service": "api", "requests": 2, "errors": 2, "avg_ms": 14.5}],
        }

    def test_empty_json(self):
        result = run_report("-", "--format", "json", "--service", "auth", records=[request()])
        assert_success(result)
        assert json.loads(result.stdout) == {"requests": 0, "services": []}

    def test_invalid_data_leaves_stdout_empty(self):
        result = run_report("--service", "api", records=[request(), request("worker", status=True)])
        assert_error(result, 1)

    def test_invalid_json_is_input_error(self):
        result = run_report("--format", "json", raw="not a JSON record\n")
        assert_error(result, 1)

    def test_missing_input_file(self, tmp_path):
        assert_error(run_report(str(tmp_path / "missing.jsonl")), 1)

    @pytest.mark.parametrize("option", [("--format", "csv"), ("--min-status", "99"), ("--min-status", "low")])
    def test_invalid_usage(self, option):
        assert_error(run_report(*option), 2)

    def test_help(self):
        result = run_report("--help")
        assert_success(result)
        assert result.stdout.strip()
