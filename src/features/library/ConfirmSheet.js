import { StyleSheet, View } from 'react-native';

import { Button } from '../../ui/Empty';
import Sheet from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { SPACE } from '../../ui/tokens';

/** Lembar tanya sebelum menghapus sesuatu. */
export default function ConfirmSheet({ visible, title, text, action, onConfirm, onClose }) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={styles.body}>
        <Txt color="muted" weight={400} style={styles.text}>
          {text}
        </Txt>
        <Button
          title={action}
          onPress={() => {
            onClose();
            onConfirm();
          }}
        />
        <Button title="Batal" plain onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACE.l, gap: SPACE.s },
  text: { textAlign: 'center', marginBottom: SPACE.s },
});
