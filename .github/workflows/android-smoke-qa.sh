#!/usr/bin/env bash
set -euo pipefail
adb shell input keyevent 82
adb shell wm size 480x900
adb shell wm density 160
adb install android/app/build/outputs/apk/release/app-release.apk
adb shell am start -W -n com.tictactoe.tiktoker/.MainActivity
python3 - <<'PY'
import re, subprocess, time, xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.run(['adb', *args], check=True, capture_output=True, text=True, timeout=25).stdout

def ui():
    adb('shell', 'uiautomator', 'dump', '/sdcard/arcade-test.xml')
    return list(ET.fromstring(adb('shell', 'cat', '/sdcard/arcade-test.xml')).iter('node'))

def find(phrase, prefix=False):
    for _ in range(10):
        try:
            for item in ui():
                values = [item.get('text', ''), item.get('content-desc', '')]
                if any(text.startswith(phrase) if prefix else text == phrase for text in values):
                    return item
        except (subprocess.SubprocessError, ET.ParseError):
            pass
        time.sleep(1)
    raise AssertionError(f'Could not find: {phrase}')

def tap(phrase, prefix=False):
    node = find(phrase, prefix)
    a, b, c, d = map(int, re.findall(r'\d+', node.get('bounds', '')))
    assert c > a and d > b, node.attrib
    adb('shell', 'input', 'tap', str((a+c)//2), str((b+d)//2))

find('Игровой зал', True)
tap('Орбита', True)
find('Реактор')
tap('Зарядить реактор', True)
find('1')
tap('Журнал запусков')
tap('Закрыть')
tap('Все игры', True) if any(n.get('text') == 'Все игры' for n in ui()) else adb('shell', 'input', 'keyevent', '4')
find('Игровой зал', True)
tap('Крестики-нолики', True)
tap('Начать матч')
find('Твой ход', True)
tap('Клетка 1', True)
find('Клетка 1, крестик')
find('Твой ход', True)
tap('Войти через Google')
time.sleep(2)
logs = adb('logcat', '-d', '-s', 'Capacitor/Plugin', 'Capacitor')
assert re.search(r'pluginId: FirebaseAuthentication, methodName: signInWithGoogle|pluginId=FirebaseAuthentication.*signInWithGoogle|signInWithGoogle', logs), 'Native Google entry point missing from logcat'
print('Signed APK installed and opened. Both games respond to touch, and Google sign-in calls the native plugin.')
PY
