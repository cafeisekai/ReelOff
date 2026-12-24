import { FlatList, Pressable, StyleSheet } from 'react-native';

import { formatCount } from '../../data/pencarian';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SIZE, SPACE } from '../../ui/tokens';

/** Daftar label yang cocok saat kotak cari diawali #. */
export default function LabelList({ labels, onPick, empty, bottomSpace }) {
  const { c } = useTheme();
  return (
    <FlatList
      data={labels}
      keyExtractor={(l) => l.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListEmptyComponent={empty}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomSpace }}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => onPick(item.key)}
          style={({ pressed }) => [
            styles.row,
            { borderBottomColor: c.line },
            pressed && { backgroundColor: c.input },
          ]}>
          <Txt numberOfLines={1} style={styles.name}>
            #{item.name}
          </Txt>
          <Txt kind="caption" color="muted">
            {item.group} · {formatCount(item.count)}
          </Txt>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: SIZE.touch + 8,
    marginHorizontal: SPACE.l,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    borderBottomWidth: 1,
  },
  name: { flex: 1 },
});
