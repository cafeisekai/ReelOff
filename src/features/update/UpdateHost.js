// Lembar pembaruan, dan "Yang baru" setelah versi baru terpasang. Alurnya ada di alur.js.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { SNOOZE_KEY, autoCheck, onOffer } from './cek';
import { errorMessage, formatSize, justUpdated, snooze } from './logika';
import { flow, startFlow, subscribe } from './pembaruan';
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
const PLAY_PROTECT =
  'Bila Play Protect muncul, pilih pindai atau tetap pasang. Kalau gagal, tekan Pasang lagi; tidak perlu mengunduh ulang.';

export default function UpdateHost() {
  const { open } = useNav();
  const { c } = useTheme();
  const state = useSyncExternalStore(subscribe, () => flow.state);
  const [visible, setVisible] = useState(false);
  const [cellular, setCellular] = useState(false); // bertanya dulu sebelum memakai data seluler

  useEffect(() => {
    const off = onOffer(async (latest) => {
      await startFlow();
      if (latest) await flow.offer(latest);
      if (flow.state.info) setVisible(true);
    });
    startFlow().then(() => autoCheck(flow.state));
    return off;
  }, []);

  useEffect(() => {
    (async () => {
      const seen = await AsyncStorage.getItem(SEEN_KEY);
      if (seen === String(VERSION_CODE)) return;
      await AsyncStorage.setItem(SEEN_KEY, String(VERSION_CODE));
      if (justUpdated(seen, VERSION_CODE)) open('notes');
    })().catch(() => {});
  }, [open]);

  // Kembali dari layar izin sistem: lanjutkan sendiri.
  useEffect(() => {
    if (!state.needsPermission) return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flow.resume();
    });
    return () => sub.remove();
  }, [state.needsPermission]);

  const { info, received, error, needsPermission } = state;
  if (!info || state.step === 'none') return null;

  const hide = () => {
    setVisible(false);
    setCellular(false);
    if (needsPermission) flow.dismiss();
  };
  const later = () => {
    hide();
    AsyncStorage.setItem(SNOOZE_KEY, JSON.stringify(snooze(info.versionCode))).catch(() => {});
  };
  const download = () => {
    setCellular(false);
    flow.download();
  };
  const step = needsPermission ? 'permission' : cellular ? 'cellular' : state.step;
  const percent = Math.min(100, Math.floor((received / info.size) * 100));
  const working = step === 'download' || step === 'install';

  const para = (text, color = 'text') => (
    <Txt weight={400} color={color}>
      {text}
    </Txt>
  );
  const problem = !!error && para(errorMessage(error), 'accent');

  return (
    <Sheet visible={visible} onClose={working ? hide : later}>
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
              {problem}
            </View>
            <Button
              title={percent > 0 ? `Lanjutkan unduhan (${percent}%)` : 'Perbarui'}
              onPress={() => (isSaving() ? setCellular(true) : download())}
            />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {step === 'cellular' && (
          <>
            <View style={styles.notes}>
              {para(
                `Kamu memakai data seluler. Unduh ${formatSize(info.size - received)} sekarang?`
              )}
            </View>
            <Button title="Unduh sekarang" onPress={download} />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {step === 'download' && (
          <>
            <View style={[styles.track, { backgroundColor: c.input }]}>
              <View style={[styles.fill, { backgroundColor: c.accent, width: `${percent}%` }]} />
            </View>
            <Txt kind="caption" color="muted" style={styles.status}>
              {`Mengunduh ${percent}%`}
            </Txt>
            <Button title="Jeda" plain onPress={() => flow.pause()} />
          </>
        )}

        {step === 'permission' && (
          <>
            <View style={styles.notes}>
              {para(
                'Izinkan ReelOFF memasang aplikasi, lalu kembali ke sini. Pemasangan berlanjut sendiri.'
              )}
            </View>
            <Button title="Buka izin" onPress={() => Files?.openInstallSettings()} />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {step === 'ready' && (
          <>
            <View style={styles.notes}>
              {para('Sudah diunduh dan diperiksa.')}
              {para(PLAY_PROTECT, 'muted')}
            </View>
            <Button title="Pasang" onPress={() => flow.install()} />
            <Button title="Nanti" plain onPress={later} />
          </>
        )}

        {step === 'install' && (
          <>
            <View style={styles.notes}>
              {para('Memasang… Aplikasi akan tertutup sendiri bila berhasil.')}
              {para(PLAY_PROTECT, 'muted')}
            </View>
            <Button title="Pasang lagi" plain onPress={() => flow.install()} />
            <Button title="Sembunyikan" plain onPress={hide} />
          </>
        )}

        {step === 'failed' && (
          <>
            <View style={styles.notes}>
              {problem}
              {para('Berkasnya masih tersimpan, tidak perlu diunduh ulang.')}
              {para(PLAY_PROTECT, 'muted')}
            </View>
            <Button title="Pasang lagi" onPress={() => flow.install()} />
            {state.failures >= 2 && (
              <Button
                title="Pasang lewat pemasang sistem"
                plain
                onPress={() => flow.openSystem()}
              />
            )}
            <Button title="Nanti" plain onPress={later} />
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
