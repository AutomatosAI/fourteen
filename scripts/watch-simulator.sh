#!/usr/bin/env bash
# Gives a Mac that is about to compile the app the watchOS simulator Xcode's icon compiler needs, when
# it has none. Xcode 26.0.1 on GitHub's Mac refused the watch app's icon, for a real watch as well as
# for the simulator: "No simulator runtime version ... available to use with watchsimulator SDK". The
# machine had the SDK and no simulator of the same age (docs/native-modules.md, Apple Watch).
#
#   bash scripts/watch-simulator.sh
#
# Run after prebuild, which draws the icon: by .github/workflows/native-compile.yml, and by the cloud
# builder as package.json's `eas-build-post-install`. It asks Xcode to compile the icon first, and
# fetches the simulator (a few minutes) only when that fails. Anywhere but on a Mac it does nothing, so
# an Android build passes straight through. Never run on a person's own machine.
set -euo pipefail

if [ "$(uname)" != 'Darwin' ]; then
  echo 'watch-simulator: not a Mac, nothing to do.'
  exit 0
fi

icons='targets/watch/Assets.xcassets'
[ -d "$icons" ] || { echo "watch-simulator: no $icons. Run it after prebuild." >&2; exit 1; }
out="$(mktemp -d)"

compiles() {
  xcrun actool "$icons" --compile "$out" --platform "$1" --minimum-deployment-target 10.0 \
    --app-icon AppIcon --target-device watch --output-partial-info-plist "$out/partial.plist" \
    --output-format human-readable-text
}

if compiles watchos && compiles watchsimulator; then
  echo 'watch-simulator: Xcode compiles the watch icon as it is.'
  exit 0
fi
echo 'watch-simulator: fetching the watchOS simulator for this Xcode.'
xcodebuild -downloadPlatform watchOS
compiles watchos
compiles watchsimulator
echo 'watch-simulator: Xcode compiles the watch icon now.'
