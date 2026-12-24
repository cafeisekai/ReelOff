import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import catatan from './catatan';
import { useNav } from '../../shell/nav';
import Header from '../../ui/Header';
import Txt from '../../ui/Txt';
import { SPACE } from '../../ui/tokens';

export default function NotesScreen() {
  const { back } = useNav();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      <Header title="Yang baru" onBack={back} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: bottom + SPACE.xl }]}>
        <Txt kind="display">{`ReelOFF ${catatan.version}`}</Txt>
        {catatan.items.map(([title, text]) => (
          <View key={title}>
            <Txt kind="title">{title}</Txt>
            <Txt color="muted" weight={400}>
              {text}
            </Txt>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.m, gap: SPACE.l },
});
