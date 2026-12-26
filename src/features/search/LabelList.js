import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { toPerson } from '../../data/cloudData';
import { labelText } from '../../data/negara';
import { formatCount } from '../../data/pencarian';
import PersonAvatar from '../../ui/PersonAvatar';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SIZE, SPACE } from '../../ui/tokens';

const hasPhoto = (l) => ['character', 'actor'].includes(l.type) && l.key.startsWith('l');

/** Daftar label yang cocok saat kotak cari diawali #. `all` = semua label (db.labels). */
export default function LabelList({ labels, all, onPick, empty, bottomSpace }) {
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
          {hasPhoto(item) && (
            <PersonAvatar
              name={item.name}
              url={toPerson(all[item.key.slice(1)]).avatarUrl}
              size={36}
              square={item.type === 'actor'}
            />
          )}
          <View style={styles.name}>
            <Txt numberOfLines={1}>{labelText(item.type, item.name)}</Txt>
            {!!item.alias && (
              <Txt kind="caption" color="muted" numberOfLines={1}>
                Nama lain: {item.alias}
              </Txt>
            )}
          </View>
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
