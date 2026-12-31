import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { closeKeySheet, isKeySheetOpen, subscribeKeySheet } from './bukaLembar';
import Files from '../../data/files';
import { CHECK_TEXT, MAX_KEY, cleanKey } from '../../data/kunci';
import { recheckKey, removeKey, submitKey, useKey } from '../../data/kunciStore';
import { Button } from '../../ui/Empty';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { ask, tell } from '../../ui/dialog';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { FONT, MAX_FONT_SCALE, RADIUS, SIZE, SPACE, TYPE } from '../../ui/tokens';

const FAILED = {
  ...CHECK_TEXT,
  unsaved: 'Kunci tidak bisa disimpan di HP ini. Coba lagi.',
};

const confirmRemove = () => {
  closeKeySheet();
  ask({
    title: 'Hapus kunci koleksi?',
    text: 'Kunci dihapus dari HP ini. Kalau server mewajibkan kunci, media di Feed tidak tampil sampai diisi lagi. Suka, riwayat, koleksi, dan unduhanmu tetap tersimpan.',
    action: 'Hapus kunci',
    onConfirm: async () => {
      if (await removeKey()) toast('Kunci dihapus');
      else tell('Kunci belum terhapus', 'HP menolak menghapusnya. Coba lagi.');
    },
  });
};

/** Isian dipasang baru setiap kali lembar dibuka, jadi kuncinya tidak tertinggal di layar. */
function KeyForm({ owner }) {
  const { c } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);

  useEffect(() => {
    recheckKey();
  }, []);

  const change = (value) => {
    setText(value);
    setNote(null);
  };
  const paste = async () => {
    const value = cleanKey(await Files.readClipboard().catch(() => ''));
    if (value) change(value);
    else setNote('Belum ada teks yang disalin.');
  };
  const submit = async () => {
    if (busy || !cleanKey(text)) return;
    setBusy(true);
    setNote(null);
    const { result, name } = await submitKey(text);
    if (result === 'ok') {
      closeKeySheet();
      return toast(`Kunci tersimpan · ${name}`);
    }
    setBusy(false);
    return setNote(FAILED[result]);
  };

  return (
    <View style={styles.form}>
      <Txt color="muted" weight={400}>
        {owner
          ? owner.bad
            ? `Kunci “${owner.name}” sudah tidak berlaku. Isi kunci yang baru di bawah.`
            : `Kunci “${owner.name}” tersimpan di HP ini. Isi di bawah untuk menggantinya.`
          : 'Isi kunci dari pemilik koleksi untuk membuka media di Feed. Tab Lokal tidak memakai kunci.'}
      </Txt>
      <TextInput
        accessibilityLabel="Kunci koleksi"
        style={[styles.input, { backgroundColor: c.input, color: c.text }]}
        value={text}
        onChangeText={change}
        placeholder={owner ? 'Kunci baru' : 'Kunci'}
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        cursorColor={c.accent}
        selectionHandleColor={c.accent}
        maxLength={MAX_KEY}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        spellCheck={false}
        // Papan ketik tidak menyarankan atau mengingat isinya.
        keyboardType="visible-password"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      {note && (
        <Txt kind="caption" color="accent" accessibilityLiveRegion="polite">
          {note}
        </Txt>
      )}
      <View style={styles.row}>
        {Files?.readClipboard && (
          <Button title="Tempel" plain disabled={busy} onPress={paste} style={styles.flex} />
        )}
        <Button
          title={busy ? 'Mengecek…' : 'Simpan'}
          disabled={busy || !cleanKey(text)}
          onPress={submit}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

export default function KeySheet() {
  const open = useSyncExternalStore(subscribeKeySheet, isKeySheetOpen);
  const owner = useKey();
  return (
    <Sheet visible={open} title="Kunci koleksi" onClose={closeKeySheet}>
      <KeyForm owner={owner} />
      {owner && <SheetRow icon="trash-2" title="Hapus kunci" danger onPress={confirmRemove} />}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.s, gap: SPACE.m },
  row: { flexDirection: 'row', gap: SPACE.s },
  flex: { flex: 1 },
  input: {
    height: SIZE.touch,
    borderRadius: RADIUS.m,
    paddingHorizontal: SPACE.m,
    fontSize: TYPE.body.fontSize,
    fontFamily: FONT[500],
  },
});
