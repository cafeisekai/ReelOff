import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearHistory, deleteHistory, useHistory } from './historyStore';
import { playable, resolveRecords } from './pustaka';
import { useData, useResolve } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { displayName } from '../../data/items';
import { openRecords } from '../../data/kunci';
import { groupByDay, timeOfDay } from '../../data/riwayat';
import { useNav } from '../../shell/nav';
import ConfirmSheet from '../../ui/ConfirmSheet';
import Empty from '../../ui/Empty';
import Header, { IconButton } from '../../ui/Header';
import Toggle from '../../ui/Toggle';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { RADIUS, SIZE, SPACE } from '../../ui/tokens';
import Locked, { LockedNote } from '../kunci/Locked';

export default function HistoryScreen() {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { open, back } = useNav();
  const { prefs, setPref } = usePrefs();
  const resolve = useResolve();
  const list = useHistory();
  const [confirm, setConfirm] = useState(false);
  const { locked } = useData();
  const { shown, closed } = useMemo(() => openRecords(list || [], locked), [list, locked]);
  const sections = useMemo(() => groupByDay(shown), [shown]);

  const play = (record) => {
    // Di sini tidak perlu membedakan "belum dimuat" dengan "hilang".
    const items = playable(resolveRecords(shown, resolve, { cloud: false, local: false }));
    if (!items.some((i) => i.id === record.key)) return toast('Media ini belum bisa diputar');
    open('player', { items, startId: record.key, title: 'Riwayat' });
  };

  const renderItem = ({ item: r }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={displayName(r)}
      onPress={() => play(r)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.input }]}>
      <Image
        source={r.thumb ? { uri: r.thumb } : undefined}
        recyclingKey={r.key}
        contentFit="cover"
        cachePolicy="memory-disk"
        style={[styles.thumb, { backgroundColor: c.input }]}
      />
      <View style={styles.flex}>
        <Txt numberOfLines={2}>{displayName(r)}</Txt>
        <Txt kind="caption" color="muted" numberOfLines={1}>
          {[r.channelName, timeOfDay(r.savedAt)].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      <IconButton
        icon="x"
        size={20}
        color="muted"
        label="Hapus dari riwayat"
        onPress={() => deleteHistory(r.key)}
      />
    </Pressable>
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header
        title="Riwayat tontonan"
        onBack={back}
        right={
          !!list?.length && (
            <IconButton
              icon="trash-2"
              size={22}
              label="Hapus semua riwayat"
              onPress={() => setConfirm(true)}
            />
          )
        }
      />
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Catat riwayat"
        accessibilityState={{ checked: prefs.history }}
        onPress={() => setPref('history', !prefs.history)}
        style={[styles.switchRow, { borderBottomColor: c.line }]}>
        <View style={styles.flex}>
          <Txt>Catat riwayat</Txt>
          <Txt kind="caption" color="muted">
            {prefs.history ? 'Hanya tersimpan di HP ini' : 'Mati. Tontonan baru tidak dicatat'}
          </Txt>
        </View>
        <Toggle value={prefs.history} />
      </Pressable>
      {shown.length > 0 && <LockedNote count={closed} />}
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.key}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => (
          <View style={[styles.day, { backgroundColor: c.bg }]}>
            <Txt kind="caption" weight={600} color="muted">
              {section.title}
            </Txt>
          </View>
        )}
        ListEmptyComponent={
          closed ? (
            <Locked />
          ) : (
            <Empty
              loading={!list}
              icon="clock"
              title={list && 'Belum ada riwayat'}
              text={list && 'Media yang tampil minimal 3 detik muncul di sini.'}
            />
          )
        }
        contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom }}
      />
      <ConfirmSheet
        visible={confirm}
        title="Hapus semua riwayat?"
        text="Media, koleksi, dan unduhanmu tidak ikut terhapus."
        action="Hapus semua"
        onConfirm={clearHistory}
        onClose={() => setConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    minHeight: SIZE.touch + SPACE.l,
    paddingHorizontal: SPACE.l,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  day: { paddingHorizontal: SPACE.l, paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingLeft: SPACE.l,
    paddingRight: SPACE.xs,
    paddingVertical: SPACE.s,
  },
  thumb: { width: 54, height: 72, borderRadius: RADIUS.s },
});
