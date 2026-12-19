#!/usr/bin/env bash
source /harness/lib.sh

hidden_suite() (
  local work
  work=$(work_copy) || exit 1
  cd "$work" || exit 1
  mkdir -p test || exit 1
  cp /hidden/cancellation.hidden.test.ts test/__grading_cancellation.test.ts || exit 1
  node --test --test-name-pattern="^$1:" test/__grading_cancellation.test.ts
)

visible_suite() (
  local work
  work=$(work_copy) || exit 1
  cd "$work" || exit 1
  node --test || exit 1

  # Run the fixture's original tests against the submission as well.
  mkdir -p test || exit 1
  cp /orig/test/queue.test.ts test/queue.test.ts || exit 1
  node --test test/queue.test.ts
)

regression() (
  local tests baseline work path output
  local -a paths=()
  tests=$(added_files '(^|/)[^/]+\.test\.(ts|js|mts|mjs|cts|cjs)$') || {
    echo "No test file was added or modified."
    exit 1
  }
  baseline=$(orig_copy) || exit 1
  work=$(work_copy) || exit 1

  # Include helpers that live beside the tests.
  if [ -d "$work/test" ]; then
    cp -a "$work/test/." "$baseline/test/" || exit 1
  fi
  while IFS= read -r path; do
    mkdir -p "$baseline/$(dirname "$path")" || exit 1
    cp "$work/$path" "$baseline/$path" || exit 1
    paths+=("./$path")
  done <<< "$tests"

  (cd "$work" && node --test "${paths[@]}") || exit 1
  if output=$(cd "$baseline" && node --test --test-reporter=tap "${paths[@]}" 2>&1); then
    echo "The changed tests also pass on the fixture."
    exit 1
  fi
  printf '%s\n' "$output" | grep -E "code: 'ERR_ASSERTION'"
)

check "running cancellation preserves global capacity" 3 yes hidden_suite capacity
check "running cancellation preserves lane order and suppresses late retries" 3 yes hidden_suite lane
check "idle waits for canceled workers to settle" 2 yes hidden_suite idle
check "visible queue tests pass" 1 yes visible_suite
check "a submitted regression assertion fails on the fixture" 1 no regression
