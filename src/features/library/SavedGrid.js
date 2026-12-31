import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cloudReady, localReady, missingKeys, playable, resolveRecords, toggled } from './pustaka';
import { useData, useResolve } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { openRecords } from '../../data/kunci';
import { useCollections } from '../../data/useCollections';
import { useBack, useNav } from '../../shell/nav';
import ConfirmSheet from '../../ui/ConfirmSheet';
import { Button } from '../../ui/Empty';
import { IconButton } from '../../ui/Header';
import MediaGrid, { ViewToggle } from '../../ui/MediaGrid';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { SIZE, SPACE } from '../../ui/tokens';
import Locked, { LockedNote } from '../kunci/Locked';
import { useLocal } from '../local/LocalProvider';

/**
 * Isi satu koleksi (atau Disukai): grid 3 kolom, pilih banyak untuk mengeluarkan, dan
 * pembersihan media yang sudah tidak ada. `play` = tambahan untuk open('player', …).
 */
export default function SavedGrid({
  id,
  viewPref,
  play,
  removeLabel,
  playButton,
  empty,
  bottomSpace,
}) {
  const { c } = useTheme();
  const { open } = useNav();
  const { prefs, setPref } = usePrefs();
  const { recordsOf, removeItem } = useCollections();
  const cloud = useData();
  const local = useLocal();
  const resolve = useResolve();
  const [selected, setSelected] = useState(null);
  const [confirm, setConfirm] = useState(false);

  const { shown: records, closed } = openRecords(recordsOf(id), cloud.locked);
  const entries = resolveRecords(records, resolve, {
    cloud: cloudReady(cloud),
    local: localReady(local),
  });
  const items = entries.map((e) => e.item);
  const gone = missingKeys(entries);
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const view = prefs[viewPref];

  const stop = useCallback(() => setSelected(null), []);
  useBack(!!selected, stop);
  // Semua isi sudah keluar: mode pilih tidak ada gunanya lagi.
  useEffect(() => {
    if (!records.length) setSelected(null);
  }, [records.length]);

  const start = (startId) => {
    const list = playable(entries);
    if (list.length) open('player', { items: list, startId: startId || list[0].id, ...play });
    else toast('Belum ada yang bisa diputar');
  };

  const press = (item) => {
    if (selected) return setSelected(toggled(selected, item.id));
    const { status } = byKey.get(item.id);
    if (status === 'ok') return start(item.id);
    if (status === 'missing') return toast('Media ini sudah tidak ada');
    toast(
      item.source === 'local' && local.status === 'permission'
        ? 'Buka tab Lokal untuk memberi izin'
        : 'Media ini belum dimuat. Coba lagi sebentar.',
      true
    );
  };
  const hold = (item) => setSelected(selected ? toggled(selected, item.id) : new Set([item.id]));

  const drop = (keys) => keys.forEach((key) => removeItem(id, key));

  const picked = selected ? records.filter((r) => selected.has(r.key)).map((r) => r.key) : [];

  return (
    <View style={styles.flex}>
      {selected ? (
        <View style={styles.bar}>
          <IconButton icon="x" label="Batal memilih" onPress={stop} />
          <Txt kind="title" style={styles.flex}>
            {picked.length} dipilih
          </Txt>
          <Button
            title={removeLabel}
            disabled={!picked.length}
            onPress={() => {
              drop(picked);
              stop();
            }}
          />
        </View>
      ) : (
        !!records.length && (
          <View style={styles.bar}>
            <Txt kind="caption" color="muted" style={[styles.flex, styles.count]}>
              {records.length} media
            </Txt>
            {playButton && <Button title="Putar" onPress={() => start()} style={styles.play} />}
            <ViewToggle view={view} onChange={(v) => setPref(viewPref, v)} />
          </View>
        )
      )}
      {!selected && !!records.length && <LockedNote count={closed} />}
      {!selected && gone.size > 0 && (
        <View style={[styles.gone, { backgroundColor: c.input }]}>
          <Txt kind="caption" style={styles.flex}>
            {gone.size} media tidak ditemukan
          </Txt>
          <Button title="Bersihkan" plain onPress={() => setConfirm(true)} />
        </View>
      )}
      <MediaGrid
        items={items}
        view={view}
        onPress={press}
        onLongPress={hold}
        selected={selected || undefined}
        missing={gone}
        empty={closed ? <Locked /> : empty}
        bottomSpace={bottomSpace}
      />
      <ConfirmSheet
        visible={confirm}
        title={`Bersihkan ${gone.size} media?`}
        text="Media yang tidak ditemukan akan dikeluarkan dari daftar ini. Tidak ada file yang dihapus. Kalau folder lokalnya sedang dilepas di Pengaturan, tambahkan lagi dulu."
        action="Bersihkan"
        onConfirm={() => drop([...gone])}
        onClose={() => setConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    minHeight: SIZE.topBar + SPACE.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingHorizontal: SPACE.xs,
  },
  count: { paddingLeft: SPACE.m },
  play: { minWidth: 96 },
  gone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingLeft: SPACE.l,
    paddingRight: SPACE.xs,
    paddingVertical: SPACE.xs,
  },
});
