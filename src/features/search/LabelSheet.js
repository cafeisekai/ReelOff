import { useMemo } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { labelText } from '../../data/negara';
import { formatCount, groupLabels } from '../../data/pencarian';
import { Button } from '../../ui/Empty';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { SPACE } from '../../ui/tokens';

/** Lembar bawah: label yang ada pada hasil sekarang; boleh pilih lebih dari satu. */
export default function LabelSheet({ visible, onClose, index, counts, selected, onToggle }) {
  const rows = useMemo(
    () =>
      visible
        ? groupLabels(index, counts, selected).flatMap((g) => [
            { key: g.type, title: g.title },
            ...g.items.map((l) => ({ ...l, type: g.type })),
          ])
        : [],
    [visible, index, counts, selected]
  );
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Saring label"
      scroll={false}
      footer={<Button title="Selesai" onPress={onClose} style={styles.done} />}>
      <FlatList
        style={styles.list}
        data={rows}
        keyExtractor={(r) => r.key}
        ListEmptyComponent={
          <Txt color="muted" style={styles.none}>
            Tidak ada label.
          </Txt>
        }
        renderItem={({ item }) =>
          item.title ? (
            <Txt kind="caption" weight={700} color="muted" style={styles.head}>
              {item.title}
            </Txt>
          ) : (
            <SheetRow
              title={labelText(item.type, item.name)}
              right={<Txt color="muted">{formatCount(item.count)}</Txt>}
              checked={selected.includes(item.key)}
              onPress={() => onToggle(item.key)}
            />
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  head: { paddingHorizontal: SPACE.l, paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  none: { textAlign: 'center', padding: SPACE.xl },
  done: { marginHorizontal: SPACE.l, marginTop: SPACE.s },
});
