#!/usr/bin/env bash
# Opens the watch app in a simulator at each size below and keeps a picture of it. On a GitHub Mac
# only (.github/workflows/watch-pictures.yml), never here.
#
#   bash scripts/watch-pictures.sh <FourteenWatch.app> <folder for the pictures>
set -euo pipefail

app="${1:?the built watch app}"
out="${2:?the folder for the pictures}"
bundle_id='com.automatos.fourteen.watchkitapp'
# The smallest and the largest an app for watchOS 10 meets (watch standard W2.6), as simctl names them.
sizes=('40mm|Apple Watch SE 3 (40mm)' '49mm|Apple Watch Ultra 3 (49mm)')
# Long enough for a new simulator to draw the app's first screen.
settle_seconds=15

mkdir -p "$out"
for size in "${sizes[@]}"; do
  name="${size%%|*}"
  device="$(xcrun simctl create "pictures-$name" "${size#*|}")"
  xcrun simctl boot "$device"
  xcrun simctl bootstatus "$device" -b
  xcrun simctl install "$device" "$app"
  xcrun simctl launch "$device" "$bundle_id"
  sleep "$settle_seconds"
  xcrun simctl io "$device" screenshot "$out/home-$name.png"
  xcrun simctl shutdown "$device"
  xcrun simctl delete "$device"
done
