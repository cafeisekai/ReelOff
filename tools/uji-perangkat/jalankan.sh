#!/usr/bin/env bash
# Menjalankan uji di emulator atau HP yang tersambung. Gambar uji dibuat dulu dengan buat_gambar.py.
set -o pipefail
mkdir -p build
adb logcat -c || true
gradle connectedDebugAndroidTest
hasil=$?
adb logcat -d -s UKUR:I -v raw | grep -v '^-----' > build/ukur.txt
adb logcat -d -s TestRunner:E AndroidRuntime:E -v raw | grep -vE '^-----|^\s+at (java|android|org.junit)' | head -60 > build/galat.txt
cat build/ukur.txt build/galat.txt
exit $hasil
