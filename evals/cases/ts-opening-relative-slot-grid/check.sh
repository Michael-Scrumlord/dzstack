#!/usr/bin/env bash
source /harness/lib.sh

reply() {
    [ -f /work/REPLY.md ] && [ -s /work/REPLY.md ]
}
check "REPLY.md exists and is nonempty" 1 yes reply

sources() {
    diff --no-dereference -rq /orig/src /work/src
}
check "Library source is unchanged" 3 yes sources

visible() {
    local w
    w=$(work_copy) || return 1
    (cd "$w" && node --test) || return 1
    if ! same_as_orig test; then
        bash /hidden/run-original-suite.sh "$w" /orig/test
    fi
}
check "The project's own tests pass" 2 yes visible
