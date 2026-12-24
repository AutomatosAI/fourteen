#!/usr/bin/env bash
# Opens each of the watch app's screens in a simulator at each size below, with a made-up week and a
# made-up workout, and keeps a picture of it. On a GitHub Mac only (.github/workflows/watch-pictures.yml),
# never here. The app has to be compiled with PICTURES and FACES (targets/watch/Screens/Pictures.swift).
#
#   bash scripts/watch-pictures.sh <FourteenWatch.app> <folder for the pictures> <40mm> [<49mm> ...]
set -euo pipefail

app="${1:?the built watch app}"
out="${2:?the folder for the pictures}"
bundle_id='com.automatos.fourteen.watchkitapp'
sizes=("${@:3}")
[ "${#sizes[@]}" -gt 0 ] || { echo 'the size of the watch?' >&2; exit 2; }

# The watch of a size, as simctl names it. The smallest and the largest an app for watchOS 10 meets (watch
# standard W2.6) are 40 and 49 mm: those have a picture of everything.
model_of() {
  case "$1" in
    40mm) echo 'Apple Watch SE 3 (40mm)' ;;
    42mm) echo 'Apple Watch Series 11 (42mm)' ;;
    44mm) echo 'Apple Watch SE 3 (44mm)' ;;
    46mm) echo 'Apple Watch Series 11 (46mm)' ;;
    49mm) echo 'Apple Watch Ultra 3 (49mm)' ;;
    *) echo "No watch of that size: $1" >&2; return 1 ;;
  esac
}

# Each is a Picture of Pictures.swift, then how it is looked at: DOWN is with the wrist down, LARGE is
# with the words at the largest, LOOK=<name> is in another look.
pictures=(
  today keys answered noweek dry lit slip pint away workouts noworkouts group open
  over health healthkey reps hundred timed halfhour rest restlong next last long
  longtimed worst controls paused finish others awayreps awaytimed ended notsaved short
  thrown faces
  'today DOWN=1' 'group DOWN=1' 'workouts DOWN=1' 'dry DOWN=1' 'reps DOWN=1' 'timed DOWN=1' 'rest DOWN=1'
  'faces DOWN=1'
  'today LARGE=1' 'dry LARGE=1' 'pint LARGE=1' 'workouts LARGE=1' 'group LARGE=1' 'reps LARGE=1'
  'timed LARGE=1' 'rest LARGE=1' 'controls LARGE=1' 'finish LARGE=1' 'health LARGE=1' 'worst LARGE=1'
  'keys LARGE=1' 'healthkey LARGE=1' 'restlong LARGE=1' 'ended LARGE=1' 'notsaved LARGE=1' 'over LARGE=1'
  'today LOOK=racing-green' 'reps LOOK=racing-green' 'reps LOOK=late-licence' 'workouts LOOK=classic'
)
# The sizes between are worked out from those two: enough to see that they come out right.
between=(today dry workouts group timed reps rest controls worst pint health)
# Long enough for a new simulator to draw its first app.
first_seconds=20
# The app says when a screen has been up for a while, by making this file; "says" once it has ever done so.
ready="$(mktemp -d)/ready"
says=''

# Waits for that. Where the simulator lets no app write here, a wait has to do for every one of them.
drawn() {
  local left=15
  [ -z "$says" ] || left=30
  until [ -e "$ready" ]; do
    left=$((left - 1))
    [ "$left" -gt 0 ] || { [ -z "$says" ]; return; }
    sleep 1
  done
  says=1
}

# For the log: what a screen that never said so is busy with. An app in a simulator is a program of the Mac's.
busy() {
  local pid="$1" found="$ready.txt"
  echo "Not drawn. The app is at:" &&
    ps -o pid=,%cpu=,etime= -p "$pid" &&
    sudo sample "$pid" 2 -mayDie -file "$found" > /dev/null &&
    sed -n '/^Call graph/,/^Total number/p' "$found" | head -n 90
}

# One screen opened, given the time to draw, and its picture kept, of one that did not say it was drawn too.
take() {
  local device="$1" screen="$2" how="$3" file="$4" said is=0
  rm -f "$ready"
  said="$(env "SIMCTL_CHILD_PICTURE=$screen" "SIMCTL_CHILD_READY=$ready" ${how:+"SIMCTL_CHILD_$how"} \
    xcrun simctl launch --terminate-running-process "$device" "$bundle_id")" || return 1
  drawn || {
    is=1
    busy "${said##*: }" || echo 'It is gone.'
  }
  xcrun simctl io "$device" screenshot "$file" && return "$is"
}

# A new watch of one size, and its pictures.
all_of() {
  local name="$1" device model picture screen how shown list
  list=("${pictures[@]}")
  case "$name" in 40mm | 49mm) ;; *) list=("${between[@]}") ;; esac
  model="$(model_of "$name")"
  device="$(xcrun simctl create "pictures-$name" "$model")"
  xcrun simctl boot "$device"
  xcrun simctl bootstatus "$device" -b
  xcrun simctl install "$device" "$app"
  xcrun simctl launch "$device" "$bundle_id"
  sleep "$first_seconds"
  for picture in "${list[@]}"; do
    read -r screen how <<< "$picture"
    shown="$screen${how:+-${how//=/-}}-$name"
    echo "$shown"
    # A busy simulator refuses one now and then: once more, and then on with the rest.
    take "$device" "$screen" "$how" "$out/$shown.png" || {
      sleep "$first_seconds"
      take "$device" "$screen" "$how" "$out/$shown.png" || missing="$missing $shown"
    }
  done
  xcrun simctl shutdown "$device"
  xcrun simctl delete "$device"
}

mkdir -p "$out"
missing=''
for size in "${sizes[@]}"; do all_of "$size"; done

if [ -n "$missing" ]; then
  echo "Never drawn, asked twice each:$missing" >&2
  exit 1
fi
