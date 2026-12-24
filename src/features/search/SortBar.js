import { Pressable, StyleSheet, View } from 'react-native';

import { KINDS, SORTS } from '../../data/pencarian';
import { ViewToggle } from '../../ui/MediaGrid';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SIZE, SPACE } from '../../ui/tokens';

/** Tab urutan bergaris bawah, lalu chip tipe dan tombol Grid / Daftar. */
export default function SortBar({ sort, onSort, type, onType, view, onView }) {
  const { c } = useTheme();
  return (
    <View>
      <View style={[styles.tabs, { borderBottomColor: c.line }]}>
        {SORTS.map((s) => {
          const on = s.id === sort;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              onPress={() => onSort(s.id)}
              style={styles.tab}>
              <Txt weight={on ? 700 : 500} color={on ? 'text' : 'muted'} numberOfLines={1}>
                {s.name}
              </Txt>
              {on && <View style={[styles.line, { backgroundColor: c.text }]} />}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.kinds}>
        {KINDS.map((k) => {
          const on = k.id === type;
          return (
            <Pressable
              key={k.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              onPress={() => onType(k.id)}
              style={styles.touch}>
              <View style={[styles.kind, { backgroundColor: on ? c.input : c.bgSoft }]}>
                <Txt kind="caption" weight={on ? 700 : 500} color={on ? 'text' : 'muted'}>
                  {k.name}
                </Txt>
              </View>
            </Pressable>
          );
        })}
        <View style={styles.flex} />
        <ViewToggle view={view} onChange={onView} color="muted" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: { flex: 1, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', bottom: 0, left: SPACE.l, right: SPACE.l, height: 2 },
  kinds: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACE.m,
    paddingRight: SPACE.xs,
    paddingVertical: SPACE.xs,
    gap: SPACE.s,
  },
  touch: { minHeight: SIZE.touch, minWidth: SIZE.touch, justifyContent: 'center' },
  kind: {
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.m,
    borderRadius: RADIUS.m,
  },
});
