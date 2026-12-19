#!/usr/bin/env bash
source /harness/lib.sh

w=$(work_copy) || exit 1

run_pytest() {
    local root=$1
    shift
    (cd "$root" && PYTHONDONTWRITEBYTECODE=1 python3 -m pytest -p no:cacheprovider -q "$@")
}

check "monthly anchors, interval alignment, and inclusive query windows" 4 yes \
    run_pytest "$w" /hidden/test_monthly_rule.py
check "calendar results, next occurrence, and monthly limits and exclusions" 3 yes \
    run_pytest "$w" /hidden/test_calendar_monthly.py
check "project test suite" 1 yes run_pytest "$w"

regression_test() {
    local path o report
    local -a tests=()
    while IFS= read -r path; do
        tests+=("$path")
    done < <(added_files '(^|/)(test_[^/]+|[^/]+_test)\.py$')
    if [ "${#tests[@]}" -eq 0 ]; then
        echo "No pytest test file added or modified."
        return 1
    fi

    run_pytest "$w" -- "${tests[@]}" || return 1
    o=$(orig_copy) || return 1
    if [ -d "$w/tests" ]; then
        mkdir -p "$o/tests" && cp -a "$w/tests/." "$o/tests/" || return 1
    fi
    for path in "${tests[@]}"; do
        mkdir -p "$o/$(dirname "$path")" && cp "$w/$path" "$o/$path" || return 1
    done

    report="$o/regression-results.xml"
    if run_pytest "$o" --junitxml="$report" -- "${tests[@]}"; then
        echo "The selected tests also pass against the original code."
        return 1
    else
        [ "$?" -eq 1 ] || return 1
    fi
    python3 - "$report" <<'PY'
import sys
from xml.etree import ElementTree

report = ElementTree.parse(sys.argv[1])
sys.exit(0 if report.findall(".//testcase/failure") else 1)
PY
}
check "a project regression test passes only with the fix" 1 no regression_test

scope() {
    awk -F '\t' '
        $2 !~ /^(roster_calendar\/.+\.py|tests\/.+\.py|test_[^/]+\.py|[^/]+_test\.py|README\.md)$/ {
            print $2
            outside = 1
        }
        END {exit outside}
    ' /meta/changed.txt
}
check "changes stay in the roster package, tests, or README" 1 no scope
