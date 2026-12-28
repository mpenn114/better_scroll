#!/usr/bin/env bash
# Runs on a booted emulator: installs the release APK and its test APK, leaves screenshots and
# logcat in smoke-results/, and fails on a test failure, crash or ANR.
set -euo pipefail
pkg=io.github.mpenn114.betterscroll
out=smoke-results
apks=app/android/app/build/outputs/apk
mkdir -p "$out"

adb install -r "$apks/release/app-release.apk"
adb install -r "$apks/androidTest/release/app-release-androidTest.apk"
adb shell settings put global hide_error_dialogs 1
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
sleep 45 # a restored snapshot keeps starting services for a while, and UI Automator misses windows meanwhile
# The launcher often freezes after a restore, and its "isn't responding" box would cover the app.
adb shell am force-stop com.google.android.apps.nexuslauncher
sleep 5
adb logcat -c
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell am instrument -w "$pkg.test/androidx.test.runner.AndroidJUnitRunner" | tee "$out/instrument.txt"
adb exec-out screencap -p > "$out/end.png" || true
adb shell dumpsys window displays > "$out/windows.txt" || true
adb logcat -d > "$out/logcat.txt"
adb pull "/sdcard/Android/data/$pkg/files/screens" "$out/" || echo "no screenshots"

if grep -qE "FATAL EXCEPTION|ANR in $pkg" "$out/logcat.txt"; then
  grep -A30 -E "FATAL EXCEPTION|ANR in $pkg" "$out/logcat.txt"
  exit 1
fi
grep -qE "^OK \(" "$out/instrument.txt"
