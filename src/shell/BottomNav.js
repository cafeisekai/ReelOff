import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Dot from '../ui/Dot';
import Icon from '../ui/Icon';
import Txt from '../ui/Txt';
import { useTheme } from '../ui/theme';
import { OVER, SIZE } from '../ui/tokens';

const TABS = [
  ['home', 'house', 'Beranda'],
  ['collections', 'bookmark', 'Koleksi'],
  null, // tombol tengah
  ['downloads', 'circle-arrow-down', 'Unduhan'],
  ['settings', 'settings', 'Pengaturan'],
];

/** Navigasi bawah: Beranda | Koleksi | Segarkan | Unduhan | Pengaturan. */
export default function BottomNav({ tab, onTab, onRefresh, refreshing, dots }) {
  const { c, dark } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: bottom },
      ]}>
      {TABS.map((t) => {
        if (!t) {
          return (
            <Pressable
              key="refresh"
              accessibilityRole="button"
              accessibilityLabel="Segarkan"
              style={styles.item}
              disabled={refreshing}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onRefresh();
              }}>
              <View style={[styles.center, { backgroundColor: dark ? OVER.white : OVER.black }]}>
                {refreshing ? (
                  <ActivityIndicator size="small" color={dark ? OVER.black : OVER.white} />
                ) : (
                  <Icon name="refresh-cw" size={22} color={dark ? OVER.black : OVER.white} />
                )}
              </View>
            </Pressable>
          );
        }
        const [id, icon, label] = t;
        const on = tab === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            style={styles.item}
            onPress={() => onTab(id)}>
            <View>
              <Icon name={on ? `${icon}-isi` : icon} size={24} color={on ? 'text' : 'muted'} />
              <Dot show={!!dots[id]} />
            </View>
            <Txt kind="nav" color={on ? 'text' : 'muted'} numberOfLines={1}>
              {label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, height: SIZE.nav, alignItems: 'center', justifyContent: 'center', gap: 1 },
  center: {
    width: 44,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
