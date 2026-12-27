import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MAX_NAME } from '../../data/collections';
import { Button } from '../../ui/Empty';
import { useTheme } from '../../ui/theme';
import { FONT, MAX_FONT_SCALE, RADIUS, SIZE, SPACE, TYPE } from '../../ui/tokens';

/** Kotak nama koleksi dengan tombolnya. Dipasang baru setiap kali lembar dibuka. */
export default function NameForm({ initial = '', action, onSubmit }) {
  const { c } = useTheme();
  const [name, setName] = useState(initial);
  const submit = () => name.trim() && onSubmit(name.trim());
  return (
    <View style={styles.row}>
      <TextInput
        style={[styles.input, { backgroundColor: c.input, color: c.text }]}
        value={name}
        onChangeText={setName}
        placeholder="Nama koleksi"
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        cursorColor={c.accent}
        selectionHandleColor={c.accent}
        maxLength={MAX_NAME}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Button title={action} onPress={submit} disabled={!name.trim()} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  input: {
    flex: 1,
    height: SIZE.touch,
    borderRadius: RADIUS.m,
    paddingHorizontal: SPACE.m,
    fontSize: TYPE.body.fontSize,
    fontFamily: FONT[500],
  },
});
