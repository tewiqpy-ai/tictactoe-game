#!/usr/bin/env bash
set -euo pipefail

adb shell input keyevent 82
adb shell wm size 480x900
adb shell wm density 160
curl -fsSL --retry 2 -o "$RUNNER_TEMP/arcade-v126.apk" https://github.com/tewiqpy-ai/tictactoe-game/releases/download/v1.2.6/app-release.apk
adb install "$RUNNER_TEMP/arcade-v126.apk"
python3 - <<'PY'
import os, re, subprocess, time, xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.run(['adb', *args], check=True, capture_output=True, text=True, timeout=40).stdout

def launch():
    adb('shell', 'am', 'start', '-W', '-n', 'com.tictactoe.tiktoker/.MainActivity')

def ui():
    adb('shell', 'uiautomator', 'dump', '/sdcard/arcade-test.xml')
    return list(ET.fromstring(adb('shell', 'cat', '/sdcard/arcade-test.xml')).iter('node'))

def find(phrase, prefix=False):
    for _ in range(10):
        try:
            labels = []
            for item in ui():
                values = [item.get('text', ''), item.get('content-desc', '')]
                labels.extend(value for value in values if value)
                if any(text.startswith(phrase) if prefix else text == phrase for text in values):
                    return item
        except (subprocess.SubprocessError, ET.ParseError):
            pass
        time.sleep(1)
    print(locals().get('labels', []), flush=True)
    raise AssertionError(f'Could not find: {phrase}')

def tap(phrase, prefix=False, count=1):
    node = find(phrase, prefix)
    a, b, c, d = map(int, re.findall(r'\d+', node.get('bounds', '')))
    assert c > a and d > b, node.attrib
    for _ in range(count):
        adb('shell', 'input', 'tap', str((a+c)//2), str((b+d)//2))

launch()
tap('Орбита', True)
tap('Зарядить реактор', True, count=5)
find('5')
print('Created a real Orbit save in the published v1.2.6 APK.', flush=True)
adb('shell', 'am', 'force-stop', 'com.tictactoe.tiktoker')
print(adb('install', '-r', 'android/app/build/outputs/apk/release/app-release.apk').strip(), flush=True)
package = adb('shell', 'dumpsys', 'package', 'com.tictactoe.tiktoker')
assert 'versionName=1.2.7' in package
launch()
tap('После сирены', True)
find('5')
find('Прогресс «Орбиты» перенесён', True)
tap('Собрать припасы', True)
find('6')
tap('Вылазки')
tap('Отправить группу · Проверить переулки', True)
find('Проверить переулки · до возвращения', True)
print('Signed v1.2.7 updates v1.2.6, migrates supplies and starts a sortie on Android 14.', flush=True)
PY
