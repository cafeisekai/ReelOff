// Cek pembaruan otomatis, lembar pembaruan, dan "Yang baru" setelah versi baru terpasang.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Legacy from 'expo-file-system/legacy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { SNOOZE_KEY, autoCheck, onOffer } from './cek';
import { errorMessage, formatSize, justUpdated, snooze } from './logika';
import { VERSION_CODE } from './versi';
import Files from '../../data/files';
import { isSaving } from '../../data/network';
import { useNav } from '../../shell/nav';
import { Button } from '../../ui/Empty';
import Sheet from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SPACE } from '../../ui/tokens';

const SEEN_KEY = '@reeloff_seen_version';
const folder = () => `${Legacy.cacheDirectory}pembaruan`;
const remove = (uri) => Legacy.deleteAsync(uri, { idempotent: true }).catch(() => {});
const plainPath = (uri) => decodeURIComponent(uri.replace(/^file:\/\//, ''));

/** step: 'offer' | 'cellular' | 'download' | 'permission' | 'install' | 'error' */
export default function UpdateHost() {
  const { open } = useNav();
  const { c } = useTheme();
  const [info, setInfo] = useState(null);
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState('offer');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const job = useRef(null); // { task, cancelled, uri }
  const busy = useRef(false);

  useEffect(() => {
    const off = onOffer((latest) => {
      // Unduhan yang sedang berjalan tidak diganti.
      if (!busy.current) {
        setInfo(latest);
        setStep('offer');
        setProgress(0);
      }
      setVisible(true);
    });
    autoCheck();
    return off;
  }, []);

  useEffect(() => {
    (async () => {
      const seen = await AsyncStorage.getItem(SEEN_KEY);
      if (seen === String(VERSION_CODE)) return;
      await AsyncStorage.setItem(SEEN_KEY, String(VERSION_CODE));
      if (!justUpdated(seen, VERSION_CODE)) return;
      remove(folder());
      open('notes');
    })().catch(() => {});
  }, [open]);

  const fail = useCallback(async (code) => {
    busy.current = false;
    if (job.current) await remove(job.current.uri);
    job.current = null;
    setError(errorMessage(code));
    setStep('error');
  }, []);

  const install = useCallback(async () => {
    const current = job.current;
    if (!current) return;
    if (Files && !Files.canInstall()) return setStep('permission');
    setStep('install');
    try {
      await Files.installApk(plainPath(current.uri), info.sha256);
      busy.current = false;
    } catch (e) {
      await fail(e?.code);
    }
  }, [info, fail]);

  // Kembali dari layar izin sistem: lanjutkan sendiri.
  useEffect(() => {
    if (step !== 'permission') return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Files?.canInstall()) install();
    });
    return () => sub.remove();
  }, [step, install]);

  const download = async () => {
    busy.current = true;
    setStep('download');
    setProgress(0);
    const uri = `${folder()}/ReelOFF-${info.version}.apk`;
    const current = { uri, cancelled: false, task: null };
    job.current = current;
    try {
      await remove(folder());
      await Legacy.makeDirectoryAsync(folder(), { intermediates: true });
      if (current.cancelled) return;
      current.task = Legacy.createDownloadResumable(info.apk, uri, {}, (p) =>
        setProgress(Math.min(1, p.totalBytesWritten / info.size))
      );
      const res = await current.task.downloadAsync();
      if (current.cancelled) return;
      if (res?.status !== 200) return await fail('DOWNLOAD');
    } catch (_) {
      if (!current.cancelled) await fail('DOWNLOAD');
      return;
    }
    await install();
  };

  const cancel = async () => {
    const current = job.current;
    job.current = null;
    busy.current = false;
    setVisible(false);
    if (!current) return;
    current.cancelled = true;
    await current.task?.cancelAsync().catch(() => {});
    await remove(current.uri);
  };

  const later = () => {
    setVisible(false);
    AsyncStorage.setItem(SNOOZE_KEY, JSON.stringify(snooze(info.versionCode))).catch(() => {});
  };

  if (!info) return null;
  const working = step === 'download' || step === 'install';
  const close = () => {
    if (working) return; // hanya lewat tombol Batal
    if (step === 'offer' || step === 'cellular') later();
    else if (step === 'permission') cancel();
    else setVisible(false);
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <View style={styles.body}>
        <Txt kind="title">{`ReelOFF ${info.version}`}</Txt>
        <Txt kind="caption" color="muted">
          {`Pembaruan tersedia · ${formatSize(info.size)}`}
        </Txt>

        {step === 'offer' && (
          <>
            <View style={styles.notes}>
              {info.notes.map((note) => (
                <Txt key={note} weight={400}>{`•  ${note}`}</Txt>
              ))}
            </View>
            <Button
              title="Perbarui"
              onPress={() => (isSaving() ? setStep('cellular') : download())}
            />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {step === 'cellular' && (
          <>
            <Txt weight={400} style={styles.notes}>
              {`Kamu memakai data seluler. Unduh ${formatSize(info.size)} sekarang?`}
            </Txt>
            <Button title="Unduh sekarang" onPress={download} />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {working && (
          <>
            <View style={[styles.track, { backgroundColor: c.input }]}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: c.accent, width: `${Math.round(progress * 100)}%` },
                ]}
              />
            </View>
            <Txt kind="caption" color="muted" style={styles.status}>
              {step === 'install' ? 'Memasang…' : `Mengunduh ${Math.round(progress * 100)}%`}
            </Txt>
            {step === 'download' && <Button title="Batal" plain onPress={cancel} />}
          </>
        )}

        {step === 'permission' && (
          <>
            <Txt weight={400} style={styles.notes}>
              Izinkan ReelOFF memasang aplikasi, supaya pembaruan ini bisa dipasang.
            </Txt>
            <Button title="Buka izin" onPress={() => Files?.openInstallSettings()} />
            <Button title="Batal" plain onPress={cancel} />
          </>
        )}

        {step === 'error' && (
          <>
            <Txt weight={400} style={styles.notes}>
              {error}
            </Txt>
            <Button title="Coba lagi" onPress={download} />
            <Button title="Tutup" plain onPress={() => setVisible(false)} />
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACE.l, paddingTop: SPACE.xl, gap: SPACE.s },
  notes: { gap: SPACE.xs, marginVertical: SPACE.m },
  track: { height: 8, borderRadius: RADIUS.pill, overflow: 'hidden', marginTop: SPACE.l },
  fill: { height: '100%' },
  status: { textAlign: 'center', marginBottom: SPACE.s },
});
