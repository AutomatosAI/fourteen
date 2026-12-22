#!/usr/bin/env bash
# Stands where the sweep expects the scanner's guard: runs it and keeps its whole report, which the
# sweep sums up and drops. scan.mjs sets both names.
set -uo pipefail
bash "${STORE_SCAN_GUARD:?}" "$@" | tee "${STORE_SCAN_REPORT:?}"
exit "${PIPESTATUS[0]}"
