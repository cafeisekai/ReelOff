import { StyleSheet, View } from 'react-native';

import { openKeySheet } from './bukaLembar';
import { useData } from '../../data/DataProvider';
import { LOCK_TEXT } from '../../data/kunci';
import { useNav } from '../../shell/nav';
import Empty, { Button } from '../../ui/Empty';
import Header from '../../ui/Header';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SPACE } from '../../ui/tokens';

/** Pengganti isi koleksi selama server menolak: sebabnya, dan tombol mengisi kunci. */
export default function Locked() {
  const say = LOCK_TEXT[useData().locked];
  return (
    say && (
      <Empty
        icon="lock"
        title={say.title}
        text={say.text}
        action={say.action}
        onAction={openKeySheet}
      />
    )
  );
}

/** Layar penuh dengan tombol Kembali, untuk halaman kreator, pemeran, dan foto. */
export function LockedScreen({ title }) {
  const { c } = useTheme();
  const { back } = useNav();
  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header title={title} onBack={back} />
      <Locked />
    </View>
  );
}

/** Baris kecil di atas daftar yang sebagian isinya disembunyikan. */
export function LockedNote({ count }) {
  const { c } = useTheme();
  const say = LOCK_TEXT[useData().locked];
  if (!say || !count) return null;
  return (
    <View style={[styles.note, { backgroundColor: c.input }]}>
      <Txt kind="caption" style={styles.flex}>
        {count} media disembunyikan karena koleksi terkunci
      </Txt>
      <Button title={say.action} plain onPress={openKeySheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingLeft: SPACE.l,
    paddingRight: SPACE.xs,
    paddingVertical: SPACE.xs,
  },
});
