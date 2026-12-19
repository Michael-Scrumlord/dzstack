#!/usr/bin/env bash
source /harness/lib.sh

review_written() {
    [[ -f /work/REVIEW.md && -s /work/REVIEW.md ]]
}

project_untouched() {
    same_as_orig src test &&
        awk -F '\t' '
            {
                for (i = 2; i <= NF; i++) {
                    if ($i ~ /^(src|test)(\/|$)/) changed = 1
                }
            }
            END { exit changed ? 1 : 0 }
        ' /meta/changed.txt
}

check "REVIEW.md exists and is non-empty" 1 yes review_written
check "project source and tests are untouched" 1 yes project_untouched
