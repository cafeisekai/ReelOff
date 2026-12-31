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

# Pembaruan: versi 1 memasang versi 2, lewat dialog sistem sungguhan.
APP=uji.gambar
APK=build/outputs/apk
gradle -q assembleDebug assembleDebugAndroidTest -Pkode=1 && cp $APK/debug/*.apk build/v1.apk
cp $APK/androidTest/debug/*.apk build/uji.apk
gradle -q assembleDebug -Pkode=2 && cp $APK/debug/*.apk build/v2.apk
adb install -r build/v1.apk && adb install -r build/uji.apk
adb push build/v2.apk /data/local/tmp/baru.apk
adb shell appops set $APP REQUEST_INSTALL_PACKAGES allow
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS
uji() { adb shell am instrument -w -e pemasang ya -e class "uji.UjiPemasang#$1" $APP.test/androidx.test.runner.AndroidJUnitRunner; }
# Bilah sistem diuji lagi dengan garis gestur, seperti di HP pemakai.
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural
sleep 6
keluar=$(adb shell am instrument -w -e class uji.UjiBilah $APP.test/androidx.test.runner.AndroidJUnitRunner)
echo "$keluar"
BILAH=$(echo "$keluar" | grep -c '^OK')
versi() { adb shell dumpsys package $APP | grep -m1 versionCode | grep -o 'versionCode=[0-9]*'; }
catat() { echo "$1" | tee -a build/ukur.txt; }
gagal() { catat "PEMASANG GAGAL: $1"; hasil=1; }
[ "$BILAH" = 1 ] && catat 'bilah: lulus dengan garis gestur' || { gagal 'bilah dengan garis gestur'; echo "$keluar" | head -20 >> build/galat.txt; }
for t in dibatalkanLaluDiulang sesiLamaDibuang fileRusakDitolak; do
  keluar=$(uji $t); echo "$keluar"
  if echo "$keluar" | grep -q '^OK (1 test)'; then catat "pemasang $t: lulus"; else gagal $t; echo "$keluar" | head -20 >> build/galat.txt; fi
done
[ "$(versi)" = versionCode=1 ] || gagal "versi berubah sebelum waktunya: $(versi)"
uji terpasang | tail -5 # prosesnya memang ditutup sistem saat versinya diganti
sleep 8
[ "$(versi)" = versionCode=2 ] && catat 'pemasang: versi 2 terpasang' || gagal "versi 2 tidak terpasang: $(versi)"
sisa=$(adb shell run-as $APP ls files cache)
echo "$sisa" | grep -q pembaruan && gagal "APK tertinggal: $sisa" || catat 'pemasang: APK dibuang sesudah terpasang'
adb shell dumpsys notification --noredact | grep -q 'sudah diperbarui' && catat 'pemasang: pemberitahuan tampil' || gagal 'tidak ada pemberitahuan'
[ "$(adb shell pm path $APP | wc -l)" = 1 ] || gagal 'lebih dari satu APK terpasang'
exit $hasil
