#!/usr/bin/env bash
source /harness/lib.sh || exit 2

export PYTHONDONTWRITEBYTECODE=1
export PYTEST_DISABLE_PLUGIN_AUTOLOAD=1

w=$(work_copy) || exit 2

hidden_tests() {
    cd "$w" || return 1
    PYTHONPATH="$w" python3 -m pytest -q -p no:cacheprovider \
        /hidden/test_reservation_balances.py -k "$1"
}

visible_tests() {
    cd "$w" || return 1
    python3 -m pytest -q -p no:cacheprovider
}

check "warehouse balances after mixed shipments and release" 3 yes hidden_tests TestWarehouseBalances
check "current deadlines and reference reuse" 3 yes hidden_tests TestDeadlines
check "journal replay preserves balances and deadlines" 3 yes hidden_tests TestJournalReplay
check "the fixture's visible suite passes" 1 yes visible_tests

regression_test() {
    local o t rc
    local -a tests=()
    mapfile -t tests < <(added_files '(^|/)(test_[^/]+|[^/]+_test)\.py$')
    if [ "${#tests[@]}" -eq 0 ]; then
        echo "no pytest test file added or modified"
        return 1
    fi

    (cd "$w" && python3 -m pytest -q -p no:cacheprovider -- "${tests[@]}") || return 1
    o=$(orig_copy) || return 1
    for t in "${tests[@]}"; do
        mkdir -p "$o/$(dirname "$t")" && cp -- "$w/$t" "$o/$t" || return 1
    done
    (cd "$o" && python3 -m pytest -q -p no:cacheprovider -- "${tests[@]}")
    rc=$?
    [ "$rc" -eq 1 ]
}

check "an agent test passes on the result and fails on the original" 1 no regression_test
