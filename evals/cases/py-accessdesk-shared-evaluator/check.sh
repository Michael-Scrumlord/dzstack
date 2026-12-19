#!/usr/bin/env bash
source /harness/lib.sh

export PYTHONDONTWRITEBYTECODE=1
w=$(work_copy)

behavior() {
    (cd "$w" && python3 -m pytest -q -p no:cacheprovider "$@")
}

check "matching, precedence and explanations agree on all entry points" 6 yes \
    behavior /hidden/test_policy_contract.py
check "batch uses its own snapshot and preserves the fast decision paths" 4 yes \
    behavior /hidden/test_batch_contract.py
check "cache isolation, eviction and reload behavior are preserved" 4 yes \
    behavior /hidden/test_cache_contract.py

check "the rule matching and winner selection copies are consolidated" 4 yes \
    behavior /hidden/test_shared_policy.py

visible() {
    local suite
    suite=$(mktemp -d) || return 1
    cp -a /orig/tests "$suite/tests" || return 1
    behavior "$suite/tests"
}
check "the fixture's original tests still pass" 1 yes visible

scope() {
    awk -F '\t' '
        $2 !~ /^(accessdesk\/|tests\/|README\.md$)/ { print $2; outside = 1 }
        END { exit outside }
    ' /meta/changed.txt
}
check "changes stay in AccessDesk and its tests or README" 1 no scope
