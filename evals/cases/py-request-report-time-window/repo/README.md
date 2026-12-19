# Request Report

Request Report summarizes request counts, server errors, and mean latency by
service. It reads one JSON object per line from a log export or standard input.
It needs Python 3.11 or later and has no runtime dependencies.

```sh
python3 -m request_report requests.jsonl
python3 -m request_report --service checkout --min-status 400 --format json < requests.jsonl
python3 -m request_report - --format table < requests.jsonl
```

## Input and filters

Omit the file argument or use `-` to read standard input. Files are UTF-8.
Blank lines are ignored. Each nonblank line must be a JSON object with a
nonempty, whitespace-free `service` string, an integer `status` from 100
through 599, and a nonnegative integer `duration_ms`. Extra fields are
accepted and ignored. The base fields are validated on every row, including
rows that the filters would discard.

`--service NAME` selects an exact, case-sensitive service name.
`--min-status CODE` selects status codes greater than or equal to CODE, which
must be an integer from 100 through 599. Omitted filters allow all values, and
when both filters are present a row must satisfy both.

## Output

Only selected rows contribute to the report. The per-service request count
includes every selected row and the error count includes rows with status
500 through 599. Mean latency in milliseconds is rounded to one decimal
place. Services are sorted by name in ascending, case-sensitive order.

The default format, `table`, writes the header
`SERVICE\tREQUESTS\tERRORS\tAVG_MS` and one tab-separated row per service,
with one decimal place for the mean. An empty report has just the header.
Every line ends with a newline.

With `--format json`, the top-level object has `requests` (the total
selected request count) and `services` (an array of per-service objects).
Each service object has `service`, `requests`, `errors`, and `avg_ms`.
An empty report has zero requests and an empty services array. JSON output
ends with a newline.

## Exit codes

- **0** when the report is written, including empty results.
- **1** when the input cannot be opened or read or contains invalid data.
- **2** for invalid command-line usage.

Errors write a diagnostic to standard error and leave standard output empty.
Successful reports leave standard error empty. `--help` prints usage to
standard output and exits 0.

## Tests

Run `python3 -m pytest` from this directory.
