#!/bin/bash
# Builds the app, taps through it in Apple's simulator, and leaves screenshots, a video and
# a build to try in a browser in build/out. Needs a Mac with Xcode, rustup, jq and XcodeGen;
# the cloud Macs in .github/workflows/ios-simulator.yml and codemagic.yaml run this.
set -euo pipefail
cd "$(dirname "$0")"
device=${DEVICE:-iPhone 17}
rm -rf build/out build/shots build/*.xcresult; mkdir -p build/out build/shots

echo "== Start the simulator ($device)"
# Booting takes a while, so it happens while the app builds.
sim=$(xcrun simctl list devices available -j | jq -r --arg n "$device" \
  '[.devices | to_entries[] | select(.key | contains("iOS")) | .key as $os | .value[] | select(.name == $n) | {os: $os, id: .udid}] | sort_by(.os) | last | .id // empty')
[ -n "$sim" ] || { echo "No $device simulator here. There are:"; xcrun simctl list devices available; exit 1; }
xcrun simctl boot "$sim" 2>/dev/null || true
open -a Simulator || true

echo "== Build the core"
./build-xcframework.sh sim >build/core.log 2>&1 || { tail -30 build/core.log; exit 1; }

echo "== Build the app"
xcodegen -q
xcode() {
  xcodebuild "$@" -project SimpleTax.xcodeproj -scheme SimpleTax -destination "id=$sim" -derivedDataPath build/dd
}
xcode build-for-testing ARCHS=arm64 >build/xcodebuild.log 2>&1 || { grep -E "error:" build/xcodebuild.log | sort -u | head -60; tail -5 build/xcodebuild.log; exit 1; }
ditto -c -k --keepParent build/dd/Build/Products/Debug-iphonesimulator/SimpleTax.app build/out/SimpleTax-simulator.zip

echo "== Use the app"
xcrun simctl bootstatus "$sim" >/dev/null
xcrun simctl status_bar "$sim" override --time 9:41 --batteryState charged --batteryLevel 100
set -m  # without job control, background programs ignore the interrupt that ends the recording
xcrun simctl io "$sim" recordVideo --codec h264 --force build/out/tour.mp4 >/dev/null 2>&1 & video=$!
set +m
status=0
: >build/test.log
for look in light dark; do
  # From here, because switching from inside a test leaves the simulator light.
  xcrun simctl ui "$sim" appearance $look
  [ $look = dark ] && only=testDarkMode || only=testTour
  xcode test-without-building -only-testing "SimpleTaxUITests/TourTests/$only" -resultBundlePath build/$look.xcresult \
    -parallel-testing-enabled NO >>build/test.log 2>&1 || status=$?
done
grep -E "error:|^Test Case.*(passed|failed)" build/test.log || true
kill -INT $video 2>/dev/null || true
for _ in $(seq 20); do kill -0 $video 2>/dev/null || break; sleep 1; done
kill -9 $video 2>/dev/null || true

# Attachments get random file names; the manifest has the real ones.
for look in light dark; do
  xcrun xcresulttool export attachments --path build/$look.xcresult --output-path build/shots/$look >/dev/null
  jq -r '.[].attachments[] | [.exportedFileName, .suggestedHumanReadableName] | @tsv' build/shots/$look/manifest.json |
    while IFS=$'\t' read -r file name; do
      case $file in *.png) cp "build/shots/$look/$file" "build/out/${name%%_*}.png";; esac
    done
done
# Leave it open, for anyone looking at this Mac's screen.
xcrun simctl launch "$sim" ng.simpletax.app -demo >/dev/null || true
ls build/out
exit $status
