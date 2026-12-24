import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { byKind, creatorMedia, shuffled } from './pustaka';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { playList, toCreator, toFeedItem } from '../../data/cloudData';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Avatar from '../../ui/Avatar';
import Empty, { Button } from '../../ui/Empty';
import Header from '../../ui/Header';
import Icon from '../../ui/Icon';
import MediaGrid, { ViewToggle } from '../../ui/MediaGrid';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SIZE, SPACE } from '../../ui/tokens';

const TABS = [
  ['all', 'ion', 'grid-outline', 'Semua'],
  ['video', 'mci', 'movie-open-play', 'Video'],
  ['image', 'mci', 'image-outline', 'Gambar'],
];

/** Halaman kreator; id null = "Tanpa kreator". */
export default function CreatorScreen({ id = null }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { open, back } = useNav();
  const { prefs, setPref } = usePrefs();
  const { likedKeys } = useCollections();
  const { db, series, hidden } = useData();
  const [tab, setTab] = useState('all');

  const all = useMemo(
    () => (db ? creatorMedia(db, series, hidden, id) : []),
    [db, series, hidden, id]
  );
  const shown = useMemo(() => byKind(all, tab), [all, tab]);
  const items = useMemo(() => shown.map((m) => toFeedItem(db, m, series)), [db, series, shown]);

  const label = id == null ? null : db?.labels[id];
  const creator = label ? toCreator(label) : null;
  const name = id == null ? 'Tanpa kreator' : creator?.name || 'Kreator';
  const videos = byKind(all, 'video').length;
  const view = prefs.viewCreator;

  // Daftar putar dibentangkan ke semua part-nya.
  const play = (media, startId) => {
    const list = playList(db, series, media);
    if (list.length) open('player', { items: list, startId: startId || list[0].id, title: name });
  };

  const header = (
    <View>
      <View style={styles.top}>
        <Avatar url={creator?.avatarUrl} size={96} />
        <Txt kind="display" numberOfLines={2} style={styles.center}>
          {name}
        </Txt>
        <Txt kind="caption" color="muted">
          {videos} video · {all.length - videos} gambar
        </Txt>
        <View style={styles.actions}>
          <Button
            title="Putar semua"
            disabled={!all.length}
            onPress={() => play(all)}
            style={styles.action}
          />
          <Button
            title="Acak"
            plain
            disabled={!all.length}
            onPress={() => play(shuffled(all))}
            style={styles.action}
          />
        </View>
      </View>
      <View style={[styles.tabs, { borderBottomColor: c.line }]}>
        {TABS.map(([key, set, icon, text]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={text}
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={styles.tab}>
            <Icon set={set} name={icon} size={24} color={tab === key ? 'text' : 'muted'} />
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
        right={<ViewToggle view={view} onChange={(v) => setPref('viewCreator', v)} />}
      />
      {db ? (
        <MediaGrid
          items={items}
          view={view}
          likedKeys={likedKeys}
          header={header}
          empty={<Empty icon="images-outline" title="Belum ada media" />}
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
  line: { position: 'absolute', bottom: 0, width: 48, height: 2 },
});
