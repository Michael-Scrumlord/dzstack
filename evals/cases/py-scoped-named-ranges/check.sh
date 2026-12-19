#!/usr/bin/env bash
# Each behavior group runs through LedgerGrid's public Python API.
source /harness/lib.sh

export PYTHONDONTWRITEBYTECODE=1
export PYTEST_DISABLE_PLUGIN_AUTOLOAD=1
w=$(work_copy)

hidden() {
    local file=$1
    mkdir -p "$w/grading_tests" &&
        cp "/hidden/$file" "$w/grading_tests/$file" &&
        (cd "$w" && python3 -m pytest -q -p no:cacheprovider "grading_tests/$file")
}

visible() {
    mkdir -p "$w/baseline_tests" &&
        cp -a /orig/tests/. "$w/baseline_tests/" &&
        (cd "$w" && python3 -m pytest -q -p no:cacheprovider baseline_tests)
}

regression() {
    local o t rc
    local paths=()
    while IFS= read -r t; do
        paths+=("$t")
    done < <(added_files '(^|/)test_[^/]+\.py$|(^|/)[^/]+_test\.py$')
    if [ "${#paths[@]}" -eq 0 ]; then
        echo "No pytest file was added or changed"
        return 1
    fi
    (cd "$w" && python3 -m pytest -q -p no:cacheprovider "${paths[@]}") || return 1
    o=$(orig_copy) || return 1
    for t in "${paths[@]}"; do
        mkdir -p "$o/$(dirname "$t")" && cp "/work/$t" "$o/$t" || return 1
    done
    (cd "$o" && python3 -m pytest -q -p no:cacheprovider --junitxml regression.xml "${paths[@]}")
    rc=$?
    [ "$rc" -eq 1 ] &&
        python3 -c 'import sys; import xml.etree.ElementTree as ET; sys.exit(ET.parse(sys.argv[1]).find(".//testcase/failure") is None)' "$o/regression.xml"
}

check "named formula syntax, scope, value and error semantics" 4 yes hidden test_name_formulas.py
check "retargeting, dependency updates and cycle repair" 4 yes hidden test_name_graph.py
check "selective recalculation after name changes" 4 yes hidden test_name_refresh.py
check "JSON round trip and old snapshot compatibility" 3 yes hidden test_name_snapshots.py
check "existing formula and workbook behavior" 2 yes visible
check "a changed test passes the result and fails on the fixture" 1 no regression
