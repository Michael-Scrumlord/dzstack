#!/usr/bin/env bash
source /harness/lib.sh

characterization() {
    local w suite
    w=$(work_copy) || return 1
    suite=$(mktemp -d "$w/.characterization.XXXXXX") || return 1
    cp /hidden/invoice.characterization.test.ts "$suite/" || return 1
    cd "$w" && node --test "$suite/invoice.characterization.test.ts"
}

visible() {
    local w suite
    w=$(work_copy) || return 1
    cd "$w" && node --test || return 1

    # Exercise the original public API tests even if the result edits the suite.
    suite=$(mktemp -d "$w/.baseline.XXXXXX") || return 1
    cp /orig/test/invoice.test.ts "$suite/" || return 1
    node --test "$suite/invoice.test.ts"
}

check "documented invoice behavior is preserved" 4 yes characterization
check "the project's own tests pass" 2 yes visible
check "the longest calculation block got shorter" 2 yes python3 /hidden/refactor_metrics.py length /orig /work
check "repeated calculation lines were reduced" 1 no python3 /hidden/refactor_metrics.py duplication /orig /work
