#!/usr/bin/env bash
# Stands where the sweep expects the scanner's guard: runs it and keeps its whole report, which the
# sweep sums up and drops. scan.mjs sets both names. A report that could not be written whole is
# taken away: judge.mjs stops at a missing one, and half of one could hide a part that was skipped.
set -uo pipefail
bash "${STORE_SCAN_GUARD:?}" "$@" | tee "${STORE_SCAN_REPORT:?}"
ended=("${PIPESTATUS[@]}")
[ "${ended[1]}" -eq 0 ] || rm -f "$STORE_SCAN_REPORT"
exit "${ended[0]}"
