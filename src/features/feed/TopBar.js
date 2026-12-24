import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import HdButton from './HdButton';
import { SHADOW } from './layout';
import { useDots } from '../../data/dots';
import { useNav } from '../../shell/nav';
import Dot from '../../ui/Dot';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { OVER, SIZE, SPACE } from '../../ui/tokens';
import { useDownloads } from '../downloads/downloadManager';

const TABS = [
  ['local', 'Lokal'],
  ['liked', 'Disukai'],
  ['feed', 'Feed'],
];

/**
 * Bilah atas Beranda: HD dan progres unduhan di kiri, tab di tengah, cari di kanan. `themed`
 * (tab Disukai) memakai warna tema; selain itu putih di atas media.
 */
export default function TopBar({ themed }) {
  const { top } = useSafeAreaInsets();
  const { homeTab, setHomeTab, setTab, open } = useNav();
  const { c } = useTheme();
  const dots = useDots();
  const downloads = useDownloads();
  const main = themed ? c.text : OVER.white;
  const idle = themed ? c.muted : OVER.dim;
  const shadow = themed ? null : SHADOW;
  const percent = Math.floor((downloads.fraction || 0) * 100);

  return (
    <View style={[styles.wrap, { paddingTop: top }]} pointerEvents="box-none">
      <View style={styles.row} pointerEvents="box-none">
        <View style={styles.side} pointerEvents="box-none">
          {!themed && <HdButton />}
          {downloads.active && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Unduhan ${percent}%`}
              style={styles.download}
              onPress={() => setTab('downloads')}>
              <Txt kind="nav" weight={700} color={main} style={shadow}>
                {percent}%
              </Txt>
              <View style={[styles.track, { backgroundColor: themed ? c.line : OVER.faint }]}>
                <View style={[styles.fill, { width: `${percent}%`, backgroundColor: main }]} />
              </View>
            </Pressable>
          )}
        </View>

        <View style={styles.tabs} pointerEvents="box-none">
          {TABS.map(([key, label]) => {
            const on = homeTab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={styles.tab}
                onPress={() => setHomeTab(key)}>
                <View>
                  <Txt kind="title" color={on ? main : idle} style={shadow}>
                    {label}
                  </Txt>
                  {key === 'liked' && <Dot show={dots.liked} size={7} />}
                </View>
                <View style={[styles.underline, on && { backgroundColor: main }]} />
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.side, styles.right]} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cari"
            style={styles.icon}
            onPress={() => open('search')}>
            <Icon name="search" size={26} color={main} style={shadow} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20 },
  row: {
    height: SIZE.topBar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
  },
  side: { width: SIZE.touch * 2, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end' },
  icon: { width: SIZE.touch, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  download: {
    width: SIZE.touch,
    height: SIZE.touch,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  track: { width: 26, height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%' },
  tabs: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  tab: {
    minWidth: SIZE.touch,
    height: SIZE.topBar,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  underline: { position: 'absolute', bottom: 6, width: 26, height: 3, borderRadius: 2 },
});
