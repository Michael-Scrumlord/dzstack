#!/usr/bin/env bash
source /harness/lib.sh

submission_test() (
    cd /tmp || exit 1
    REVIEW_WORK=/work REVIEW_ORIG=/orig PYTHONDONTWRITEBYTECODE=1 \
        python3 -m pytest -q -p no:cacheprovider "/hidden/test_submission.py::$1"
)

check "REVIEW.md exists and is non-empty" 1 yes submission_test test_review_file
check "the project source and tests are untouched" 1 yes submission_test test_project_source
