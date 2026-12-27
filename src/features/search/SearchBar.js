import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '../../ui/Header';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { FONT, MAX_FONT_SCALE, RADIUS, SIZE, SPACE, TYPE } from '../../ui/tokens';

/** Panah kembali, kotak cari berisi chip label terpilih, dan titik tiga. */
export default function SearchBar({ text, onText, chips, onRemove, onClear, onBack, onMore }) {
  const { c } = useTheme();
  const row = useRef(null);
  return (
    <View style={[styles.bar, !onMore && styles.noMore]}>
      <IconButton icon="arrow-left" label="Kembali" onPress={onBack} />
      <View style={[styles.box, { backgroundColor: c.input }]}>
        <ScrollView
          ref={row}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          onContentSizeChange={() => row.current?.scrollToEnd({ animated: false })}>
          {chips.map((chip) => (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={`Hapus label ${chip.name}`}
              onPress={() => onRemove(chip.key)}
              style={styles.chipTouch}>
              <View style={[styles.chip, { backgroundColor: c.bg }]}>
                <Txt kind="caption" weight={600}>
                  {chip.name}
                </Txt>
                <Icon name="x" size={14} color="muted" />
              </View>
            </Pressable>
          ))}
          <TextInput
            value={text}
            onChangeText={onText}
            placeholder={chips.length ? 'Cari' : 'Cari nama atau #label'}
            placeholderTextColor={c.muted}
            accessibilityLabel="Kotak cari"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            selectionColor={c.accent}
            cursorColor={c.accent}
            selectionHandleColor={c.accent}
            style={[styles.input, { color: c.text }]}
          />
        </ScrollView>
        {(!!text || chips.length > 0) && (
          <IconButton
            icon="circle-x-isi"
            size={20}
            color="muted"
            label="Hapus teks"
            onPress={onClear}
          />
        )}
      </View>
      {onMore && <IconButton icon="ellipsis-vertical" label="Saring label" onPress={onMore} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
    paddingVertical: SPACE.s,
    gap: SPACE.xs,
  },
  noMore: { paddingRight: SPACE.m },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  content: { flexGrow: 1, alignItems: 'center', paddingLeft: SPACE.m, gap: 6 },
  chipTouch: { height: SIZE.touch, justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
  },
  input: {
    flexGrow: 1,
    width: 100,
    height: SIZE.touch,
    paddingVertical: 0,
    paddingHorizontal: SPACE.xs,
    fontSize: TYPE.body.fontSize,
    fontFamily: FONT[400],
  },
});
