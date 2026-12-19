#!/usr/bin/env bash
source /harness/lib.sh

answer_present() {
    if [ -f /work/ANSWER.md ] && [ -s /work/ANSWER.md ]; then
        return 0
    fi
    echo "Expected a non-empty ANSWER.md at the repository root"
    return 1
}
check "a non-empty ANSWER.md exists at the repository root" 1 yes answer_present

python_paths() {
    (cd "$1" && find dockledger tests -name '*.py' -print | LC_ALL=C sort)
}

source_untouched() {
    diff -u <(python_paths /orig) <(python_paths /work) || return 1
    local path
    while IFS= read -r path; do
        same_as_orig "$path" || { echo "Changed Python file: $path"; return 1; }
    done < <(python_paths /orig)
}
check "the project's Python source and tests are untouched" 1 yes source_untouched
