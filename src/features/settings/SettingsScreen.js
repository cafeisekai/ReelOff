import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Group, Row } from './Rows';
import { CHOICES } from './pilihan';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { BackupError } from '../../data/backup';
import { exportToFolder, exportViaShare, importFromPicker } from '../../data/backupIO';
import { useKey } from '../../data/kunciStore';
import { useNav, useScreenActive } from '../../shell/nav';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { tell } from '../../ui/dialog';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { SPACE } from '../../ui/tokens';
import { refreshNotificationState, releaseWaiting } from '../downloads/downloadManager';
import {
  DEFAULT_ROOT,
  folderAccess,
  loadRoot,
  openAllFilesSettings,
  pickRoot,
  requestNotifications,
  saveRoot,
} from '../downloads/downloadSettings';
import { openKeySheet } from '../kunci/bukaLembar';
import { manualCheck } from '../update/cek';
import { VERSION } from '../update/versi';

const cancelled = (e) => /cancel/i.test(e?.message || '');
const CHECK_TEXT = {
  checking: 'Mengecek…',
  latest: 'Sudah versi terbaru',
  update: 'Ada versi baru',
  failed: 'Tidak bisa mengecek',
};

export default function SettingsScreen({ onRestored }) {
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  const { open } = useNav();
  const active = useScreenActive();
  const { prefs, setPref } = usePrefs();
  const { locked } = useData();
  const owner = useKey();
  const badKey = owner && (owner.bad || locked === 'invalid');
  const [sheet, setSheet] = useState(null); // nama di CHOICES, 'export', atau 'import'
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(null);
  const [root, setRoot] = useState(DEFAULT_ROOT);
  const [access, setAccess] = useState(null);
  const [notify, setNotify] = useState(null);

  // Izin bisa berubah di layar sistem, jadi dibaca lagi saat aplikasi kembali.
  const reload = useCallback(async () => {
    setRoot(await loadRoot());
    setAccess(await folderAccess());
    setNotify(await refreshNotificationState());
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    reload();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && reload());
    return () => sub.remove();
  }, [active, reload]);

  const canBlank = !(Platform.OS === 'android' && Platform.Version < 33);
  const valueOf = (name) =>
    name === 'recents' && !canBlank && prefs[name] === 'blank' ? 'blur' : prefs[name];
  const labelOf = (name) => CHOICES[name].options.find((o) => o[0] === valueOf(name))?.[1];
  const choiceRow = (name, icon) => (
    <Row
      icon={icon}
      title={CHOICES[name].title}
      value={labelOf(name)}
      onPress={() => setSheet(name)}
    />
  );

  const toggleDataSaver = () => {
    const on = !prefs.dataSaver;
    setPref('dataSaver', on);
    if (on) setPref('turbo', false);
    if (!on) setTimeout(releaseWaiting, 100); // setelah tersimpan
  };

  const toggleTurbo = () => {
    const on = !prefs.turbo;
    setPref('turbo', on);
    if (on && prefs.dataSaver) {
      setPref('dataSaver', false);
      setTimeout(releaseWaiting, 100); // setelah tersimpan
    }
  };

  const chooseFolder = async () => {
    try {
      await pickRoot();
      await reload();
    } catch (e) {
      if (!cancelled(e))
        tell(
          'Folder unduhan',
          'Folder itu tidak bisa dipakai. Pilih folder di penyimpanan internal atau kartu SD.'
        );
    }
  };
  const resetFolder = async () => {
    await saveRoot(null);
    await reload();
    toast('Folder kembali ke bawaan');
  };
  const allowNotifications = async () => {
    if (!(await requestNotifications())) Linking.openSettings();
    await reload();
  };

  const exportBackup = async (task, done) => {
    setSheet(null);
    setBusy(true);
    try {
      const name = await task();
      tell('Cadangan siap', `${done}\n${name}`);
    } catch (e) {
      if (!cancelled(e)) tell('Gagal mencadangkan', 'Cadangan belum tersimpan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };
  const importBackup = async () => {
    setSheet(null);
    setBusy(true);
    try {
      const count = await importFromPicker();
      tell('Berhasil dipulihkan', `${count} pengaturan dipulihkan.`);
      onRestored?.();
    } catch (e) {
      if (e instanceof BackupError) tell('Cadangan tidak bisa dibuka', e.message);
      else if (!cancelled(e)) tell('Gagal memulihkan', 'File itu tidak bisa dibaca.');
    } finally {
      setBusy(false);
    }
  };

  const checkUpdate = async () => {
    setCheck('checking');
    const result = await manualCheck();
    setCheck(result);
    if (result !== 'update') toast(CHECK_TEXT[result]);
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.bgSoft }]}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: top + SPACE.xl }]}>
        <Txt kind="display" style={styles.title}>
          Pengaturan
        </Txt>

        <Group title="Tampilan">
          {choiceRow('theme', 'contrast')}
          {choiceRow('fit', 'proportions')}
          {choiceRow('speed', 'gauge')}
        </Group>

        <Group title="Feed">
          <Row
            icon="lock"
            title="Kunci koleksi"
            sub={badKey ? `Kunci “${owner.name}” salah atau sudah dicabut` : null}
            value={badKey ? 'Tidak berlaku' : owner?.name || 'Belum diisi'}
            active={!!owner && !badKey}
            onPress={openKeySheet}
          />
        </Group>

        <Group title="Lokal">
          <Row
            icon="folder-open"
            title="Folder yang ditampilkan"
            onPress={() => open('localFolders')}
          />
        </Group>

        <Group title="Unduhan">
          <Row
            icon="shield-check"
            title="Akses semua file"
            sub={access === false ? 'Tanpa ini, unduhan masuk ke galeri' : null}
            value={access == null ? '' : access ? 'Aktif' : 'Belum aktif'}
            active={access}
            onPress={openAllFilesSettings}
          />
          <Row
            icon="folder-down"
            title="Folder unduhan"
            sub={root.replace('/storage/emulated/0/', '')}
            onPress={chooseFolder}
            onLongPress={resetFolder}
          />
          <Row
            icon="bell"
            title="Notifikasi progres"
            value={notify == null ? '' : notify ? 'Aktif' : 'Belum aktif'}
            active={notify}
            onPress={allowNotifications}
          />
        </Group>

        <Group title="Data dan penyimpanan">
          <Row
            icon="signal"
            title="Hemat data seluler"
            sub="Unduhan menunggu Wi-Fi"
            toggle={prefs.dataSaver}
            onPress={toggleDataSaver}
          />
          <Row
            icon="zap"
            title="Mode turbo"
            sub="Paling lancar, tetapi boros kuota dan baterai"
            toggle={prefs.turbo}
            onPress={toggleTurbo}
          />
          <Row icon="database" title="Penyimpanan dan cache" onPress={() => open('cache')} />
        </Group>

        <Group title="Privasi">
          <Row icon="clock" title="Riwayat tontonan" onPress={() => open('history')} />
          {choiceRow('recents', 'eye-off')}
        </Group>

        <Group title="Cadangan">
          <Row
            icon="cloud-upload"
            title="Ekspor"
            disabled={busy}
            onPress={() => setSheet('export')}
          />
          <Row
            icon="cloud-download"
            title="Impor"
            disabled={busy}
            onPress={() => setSheet('import')}
          />
        </Group>

        <Group title="Tentang">
          <Row
            icon="info"
            title="Versi"
            sub={check ? CHECK_TEXT[check] : 'Ketuk untuk cek pembaruan'}
            value={VERSION}
            disabled={check === 'checking'}
            onPress={checkUpdate}
          />
          <Row icon="sparkles" title="Yang baru" onPress={() => open('notes')} />
          <Row icon="file-text" title="Lisensi dan kredit" onPress={() => open('licenses')} />
        </Group>
      </ScrollView>

      {Object.entries(CHOICES).map(([name, choice]) => (
        <Sheet
          key={name}
          visible={sheet === name}
          title={choice.title}
          onClose={() => setSheet(null)}>
          {choice.options
            .filter(([value]) => canBlank || value !== 'blank')
            .map(([value, label, sub]) => (
              <SheetRow
                key={value}
                title={label}
                sub={sub}
                checked={valueOf(name) === value}
                onPress={() => {
                  setPref(name, value);
                  setSheet(null);
                }}
              />
            ))}
          {name === 'recents' && canBlank && (
            <Txt kind="caption" color="muted" style={styles.note}>
              Bila sesekali masih terlihat, pilih Kosong.
            </Txt>
          )}
        </Sheet>
      ))}

      <Sheet visible={sheet === 'export'} title="Ekspor cadangan" onClose={() => setSheet(null)}>
        <Txt kind="caption" color="muted" style={styles.note}>
          Berisi koleksi dan pengaturan. File-nya terkunci dan hanya bisa dibuka ReelOFF. Simpan di
          tempat yang privat.
        </Txt>
        <SheetRow
          icon="folder"
          title="Simpan ke folder"
          onPress={() => exportBackup(exportToFolder, 'Tersimpan di folder yang kamu pilih.')}
        />
        <SheetRow
          icon="share-2"
          title="Bagikan atau Google Drive"
          onPress={() => exportBackup(exportViaShare, 'Pilih Drive di daftar yang muncul.')}
        />
      </Sheet>

      <Sheet visible={sheet === 'import'} title="Impor cadangan" onClose={() => setSheet(null)}>
        <Txt kind="caption" color="muted" style={styles.note}>
          Pengaturan dan koleksi di aplikasi ini akan diganti dengan isi cadangan.
        </Txt>
        <SheetRow icon="file" title="Pilih file" onPress={importBackup} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { paddingBottom: SPACE.xl },
  title: { paddingHorizontal: 26, paddingBottom: SPACE.s },
  note: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
});
