import { FlatList, Pressable, StyleSheet } from 'react-native';

import { toPerson } from '../../data/cloudData';
import { formatCount } from '../../data/pencarian';
import PersonAvatar from '../../ui/PersonAvatar';
import Txt from '../../ui/Txt';
import { SPACE } from '../../ui/tokens';

const PHOTO = 64;
const CELL = 80;

/**
 * Deretan foto pemeran (bulat) atau kreator (kotak) yang digeser ke samping.
 * `people` = label { key, name, count }.
 */
export default function PersonRow({ people, labels, square, onPick }) {
  return (
    <FlatList
      testID={square ? 'deretan-kreator' : 'deretan-pemeran'}
      horizontal
      data={people}
      keyExtractor={(p) => p.key}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.row}
      contentContainerStyle={styles.content}
      getItemLayout={(_, index) => ({ length: CELL, offset: SPACE.s + CELL * index, index })}
      renderItem={({ item }) => {
        const label = labels[item.key.slice(1)];
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.count} media`}
            onPress={() => onPick(label.id)}
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}>
            <PersonAvatar
              name={item.name}
              url={toPerson(label).avatarUrl}
              size={PHOTO}
              square={square}
            />
            <Txt kind="caption" weight={600} numberOfLines={1} style={styles.text}>
              {item.name}
            </Txt>
            <Txt kind="nav" weight={400} color="muted" numberOfLines={1} style={styles.text}>
              {formatCount(item.count)} media
            </Txt>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  // Keluar dari jarak tepi kelompoknya, supaya deretan digeser sampai tepi layar.
  row: { marginHorizontal: -SPACE.l, flexGrow: 0 },
  content: { paddingHorizontal: SPACE.s, paddingTop: SPACE.m, paddingBottom: SPACE.s },
  cell: { width: CELL, alignItems: 'center', paddingHorizontal: 2 },
  text: { alignSelf: 'stretch', textAlign: 'center', marginTop: SPACE.xs },
  pressed: { opacity: 0.6 },
});
