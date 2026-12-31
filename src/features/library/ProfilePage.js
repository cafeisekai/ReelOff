import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { byKind, shuffled } from './pustaka';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { playList, toFeedItem, toPerson } from '../../data/cloudData';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Empty, { Button } from '../../ui/Empty';
import Header from '../../ui/Header';
import Icon from '../../ui/Icon';
import MediaGrid, { ViewToggle } from '../../ui/MediaGrid';
import PersonAvatar from '../../ui/PersonAvatar';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SIZE, SPACE } from '../../ui/tokens';
import { LockedScreen } from '../kunci/Locked';

const KINDS = [
  ['video', 'play-isi', 'Video'],
  ['image', 'image', 'Gambar'],
];
const ALL = ['all', 'layout-grid', 'Semua'];
const CAST = ['cast', 'users', 'Pemeran'];

/** Pemeran milik satu kreator, tiga per baris. Ketuk untuk membuka halamannya. */
function Cast({ cast, onPick }) {
  return (
    <View testID="pemeran-kreator" style={styles.cast}>
      {cast.map(({ label, count }) => (
        <Pressable
          key={label.id}
          accessibilityRole="button"
          accessibilityLabel={`${label.name}, ${count} media`}
          onPress={() => onPick(label.id)}
          style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
          <PersonAvatar name={label.name} url={toPerson(label).avatarUrl} size={84} />
          <Txt weight={600} numberOfLines={1} style={styles.center}>
            {label.name}
          </Txt>
          <Txt kind="caption" color="muted">
            {count} media
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Halaman kreator dan pemeran: `picture` di atas nama, `about` di bawahnya, jumlah media, tombol
 * putar, lalu grid `media` (baris media dari server). Dengan `cast` (halaman kreator) tab pertamanya
 * daftar pemeran, bukan semua media.
 */
export default function ProfilePage({ name, picture, about, media, cast }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { open, back } = useNav();
  const { prefs, setPref } = usePrefs();
  const { likedKeys } = useCollections();
  const { db, series, locked } = useData();
  const tabs = [cast ? CAST : ALL, ...KINDS];
  const [picked, setTab] = useState(null);
  // Tanpa pemeran berlabel, langsung ke jenis media yang ada isinya.
  const first =
    !cast || cast.length ? tabs[0][0] : byKind(media, 'video').length ? 'video' : 'image';
  const tab = picked || first;

  const shown = useMemo(() => (tab === 'cast' ? [] : byKind(media, tab)), [media, tab]);
  const items = useMemo(() => shown.map((m) => toFeedItem(db, m, series)), [db, series, shown]);
  const videos = byKind(media, 'video').length;
  const view = prefs.viewCreator;

  // Daftar putar dibentangkan ke semua part-nya.
  const play = (rows, startId) => {
    const list = playList(db, series, rows);
    if (list.length) open('player', { items: list, startId: startId || list[0].id, title: name });
  };

  if (locked) return <LockedScreen />;

  const header = (
    <View>
      <View style={styles.top}>
        {picture}
        <Txt kind="display" numberOfLines={2} style={styles.center}>
          {name}
        </Txt>
        {about}
        <Txt kind="caption" color="muted">
          {videos} video · {media.length - videos} gambar
        </Txt>
        <View style={styles.actions}>
          <Button
            title="Putar semua"
            disabled={!media.length}
            onPress={() => play(media)}
            style={styles.action}
          />
          <Button
            title="Acak"
            plain
            disabled={!media.length}
            onPress={() => play(shuffled(media))}
            style={styles.action}
          />
        </View>
      </View>
      <View style={[styles.tabs, { borderBottomColor: c.line }]}>
        {tabs.map(([key, icon, text]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={text}
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={styles.tab}>
            <Icon name={icon} size={24} color={tab === key ? 'text' : 'muted'} />
            {tab === key && <View style={[styles.line, { backgroundColor: c.text }]} />}
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header
        onBack={back}
        right={
          tab !== 'cast' && <ViewToggle view={view} onChange={(v) => setPref('viewCreator', v)} />
        }
      />
      {db && tab === 'cast' ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom + SPACE.l }}>
          {header}
          {cast.length ? (
            <Cast cast={cast} onPick={(id) => open('person', { id })} />
          ) : (
            <Empty icon="users" title="Belum ada pemeran" />
          )}
        </ScrollView>
      ) : db ? (
        <MediaGrid
          items={items}
          view={view}
          likedKeys={likedKeys}
          header={header}
          empty={<Empty icon="images" title="Belum ada media" />}
          bottomSpace={bottom}
          onPress={(item) => play(shown, item.id)}
        />
      ) : (
        <Empty loading />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  top: { alignItems: 'center', gap: SPACE.s, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.m },
  actions: { flexDirection: 'row', gap: SPACE.s, alignSelf: 'stretch', marginTop: SPACE.s },
  action: { flex: 1 },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 1.5 },
  tab: { flex: 1, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  cast: { flexDirection: 'row', flexWrap: 'wrap', padding: SPACE.s },
  person: { width: '33.33%', alignItems: 'center', gap: 2, padding: SPACE.s },
  pressed: { opacity: 0.6 },
  line: { position: 'absolute', bottom: 0, width: 48, height: 2 },
});
