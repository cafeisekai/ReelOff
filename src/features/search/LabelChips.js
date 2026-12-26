import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import PersonRow from './PersonRow';
import { labelText } from '../../data/negara';
import { formatCount } from '../../data/pencarian';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SIZE, SPACE } from '../../ui/tokens';

const FIRST = 30;
const PAGES = { character: 'person', actor: 'creator' }; // jenis label -> layar

function Chip({ text, count, onPress }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.touch}>
      <View style={[styles.chip, { backgroundColor: c.input }]}>
        <Txt numberOfLines={1}>
          {text}
          {count != null && <Txt color="muted" weight={400}>{` (${formatCount(count)})`}</Txt>}
        </Txt>
      </View>
    </Pressable>
  );
}

/** Keadaan awal: label per kelompok, dipisah garis tipis. Pemeran dan Kreator berupa deretan foto. */
export default function LabelChips({ groups, labels, onPick, onOpen, bottomSpace }) {
  const { c } = useTheme();
  const [all, setAll] = useState({});
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: bottomSpace + SPACE.l }}>
      {groups.map((group, i) => {
        const named = group.items.filter((l) => !l.key.startsWith('n'));
        const rest = group.items.filter((l) => l.key.startsWith('n'));
        const people = PAGES[group.type];
        const cut = !people && named.length > FIRST && !all[group.type];
        const chip = (l) => (
          <Chip
            key={l.key}
            text={labelText(group.type, l.name)}
            count={l.count}
            onPress={() => onPick(l.key)}
          />
        );
        return (
          <View
            key={group.type}
            style={[styles.group, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
            <Txt weight={700}>{group.title}</Txt>
            {people && named.length > 0 && (
              <PersonRow
                people={named}
                labels={labels}
                square={people === 'creator'}
                onPick={(id) => onOpen(people, id)}
              />
            )}
            <View style={styles.wrap}>
              {!people && (cut ? named.slice(0, FIRST) : named).map(chip)}
              {cut && (
                <Chip
                  text="Lihat semua"
                  onPress={() => setAll((prev) => ({ ...prev, [group.type]: true }))}
                />
              )}
              {rest.map(chip)}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  group: { marginHorizontal: SPACE.l, paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACE.s },
  touch: { minHeight: SIZE.touch, maxWidth: '100%', justifyContent: 'center' },
  chip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: SPACE.m,
    borderRadius: RADIUS.pill,
  },
});
