#!/usr/bin/env bash
set -euo pipefail

package=com.tictactoe.tiktoker
test_package="$package.test"
component="$test_package/androidx.test.runner.AndroidJUnitRunner"
debug=android/app/build/outputs/apk/debug/app-debug.apk
test_apk=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
stable=android/app/build/outputs/apk/release/app-release.apk
archive="$RUNNER_TEMP/arcade-profile.tar"
device_archive=/data/local/tmp/arcade-upgrade-profile.tar
profile="/data/user/0/$package/app_webview/Default"
build_tools="$ANDROID_HOME/build-tools/36.0.0"
previous="$RUNNER_TEMP/arcade-previous/app-release.apk"
trap 'adb logcat -d -t 300 -s AndroidRuntime Capacitor ArcadeUpdates || true' ERR

old_code="$("$build_tools/aapt" dump badging "$previous" | sed -n "s/^package:.* versionCode='\([0-9]*\)'.*/\1/p")"
new_code="$(node -p "require('./release-info.json').versionCode")"
test "$new_code" -gt "$old_code"

run_test() {
  local method="$1" mode="$2"
  local result="$RUNNER_TEMP/arcade-$mode-result.txt"
  adb shell am instrument -w -e class "$package.SignedUpgradeTest#$method" -e arcadeUpgrade "$mode" "$component" | tee "$result"
  grep -F 'OK (1 test)' "$result"
}

adb root
adb wait-for-device
test "$(adb shell id -u | tr -d '\r')" = 0
adb install "$debug"
adb install -t "$test_apk"
run_test seedOldProfile seed
adb shell am force-stop "$package"
adb exec-out "tar -C '$profile' -cf - 'Local Storage' IndexedDB" > "$archive"
test -s "$archive"

adb uninstall "$test_package"
adb uninstall "$package"
adb install "$previous"
adb shell am start -W -n "$package/.MainActivity"
for _ in {1..20}; do
  if adb shell test -d "$profile"; then break; fi
  sleep 1
done
adb shell test -d "$profile"
adb shell am force-stop "$package"
owner="$(adb shell stat -c '%u:%g' "/data/user/0/$package" | tr -d '\r')"
[[ "$owner" =~ ^[0-9]+:[0-9]+$ ]]
adb push "$archive" "$device_archive"
adb shell "tar -C '$profile' -xf '$device_archive' && chown -R '$owner' '$profile' && restorecon -RF '$profile'"

adb install -r "$stable"
adb shell dumpsys package "$package" | grep -F "versionCode=$new_code "
adb install -t "$RUNNER_TEMP/arcade-rotated-test.apk"
run_test readsProfileAfterSignedUpgrade verify
