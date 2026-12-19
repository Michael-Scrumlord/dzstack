#!/usr/bin/env bash
source /harness/lib.sh

export PYTHONDONTWRITEBYTECODE=1
w=$(work_copy) || exit 1

policy_tests() (
    cd "$w" || exit 1
    python3 -m pytest -p no:cacheprovider -q /hidden/test_outbound_policy.py -k "$1"
)

check "URL canonicalization and exact origin policy" 3 yes policy_tests test_origin_
check "DNS snapshot validation and address pinning" 3 yes policy_tests test_address_
check "Redirect resolution, per-hop policy and stopping rules" 4 yes policy_tests test_redirect_

visible() (
    local originals
    originals=$(mktemp -d) || exit 1
    cp -a /orig/tests "$originals/tests" || exit 1
    cd "$w" || exit 1
    python3 -m pytest -p no:cacheprovider -q "$originals/tests"
)
check "Existing preview worker behavior" 2 yes visible

regression() (
    local files original path rc
    files=$(added_files '^tests/.*\.py$') || {
        echo "No Python test files added or modified under tests/"
        exit 1
    }

    # The changed suite must run successfully with the submitted implementation.
    (cd "$w" && python3 -m pytest -p no:cacheprovider -q) || exit 1
    original=$(orig_copy) || exit 1
    while IFS= read -r path; do
        mkdir -p "$original/$(dirname "$path")" || exit 1
        cp "/work/$path" "$original/$path" || exit 1
    done <<< "$files"

    cd "$original" || exit 1
    python3 -m pytest -p no:cacheprovider -q
    rc=$?
    # Pytest uses 1 for test failures. Collection errors use a different code.
    [ "$rc" -eq 1 ]
)
check "A regression test distinguishes the fix from the fixture" 1 no regression

scope() {
    ! awk -F'\t' '{print $2}' /meta/changed.txt |
        grep -Ev '^(linkpreview/.*\.py|tests/.*\.py|README\.md)$'
}
check "Changes stay in the worker, its tests or its README" 1 no scope
