#!/usr/bin/env bash
source /harness/lib.sh

export PYTHONDONTWRITEBYTECODE=1

workspace=$(work_copy) || exit 1

hidden_suite() {
    cd "$workspace" && python3 -m pytest -q -p no:cacheprovider "/hidden/test_request_report.py::$1"
}

visible_suite() {
    cd "$workspace" && python3 -m pytest -q -p no:cacheprovider
}

check "time window filters and report output" 3 yes hidden_suite TestWindowReports
check "time window usage and input errors" 3 yes hidden_suite TestWindowErrors
check "legacy reports and exit codes" 3 yes hidden_suite TestLegacyReports
check "project tests pass" 1 yes visible_suite

regression_test() {
    local tests original path status
    tests=$(added_files '^tests/.*\.py$') || {
        echo "No Python test files added or modified under tests/"
        return 1
    }
    original=$(orig_copy) || return 1
    while IFS= read -r path; do
        mkdir -p "$original/$(dirname "$path")" || return 1
        cp "/work/$path" "$original/$path" || return 1
    done <<< "$tests"

    (cd "$original" && python3 -m pytest -q -p no:cacheprovider)
    status=$?
    [ "$status" -eq 1 ]
}

check "project tests catch a regression on the original fixture" 1 no regression_test
