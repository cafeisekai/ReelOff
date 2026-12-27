import { StyleSheet, View } from 'react-native';

import { Button } from './Empty';
import Sheet from './Sheet';
import Txt from './Txt';
import { SPACE } from './tokens';

/** Lembar tanya atau kabar. `cancel={null}` = hanya satu tombol. */
export default function ConfirmSheet({
  visible,
  title,
  text,
  action,
  cancel = 'Batal',
  onConfirm,
  onClose,
}) {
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
            onConfirm?.();
          }}
        />
        {cancel && <Button title={cancel} plain onPress={onClose} />}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACE.l, gap: SPACE.s },
  text: { textAlign: 'center', marginBottom: SPACE.s },
});
