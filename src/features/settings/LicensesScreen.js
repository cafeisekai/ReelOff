import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import OFL from './ofl';
import { useNav } from '../../shell/nav';
import Header from '../../ui/Header';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { SIZE, SPACE } from '../../ui/tokens';

const CREDITS = [
  [
    'OffReel',
    'Dasar aplikasi ini, buatan elvisthebuilder',
    'https://github.com/elvisthebuilder/OffReel',
  ],
  ['TikTok Sans', 'Huruf, lisensi SIL OFL 1.1', 'https://github.com/tiktok/TikTokSans'],
];
const LIBRARIES = [
  ['React Native dan React', 'MIT', 'https://github.com/facebook/react-native'],
  ['Expo dan modul Expo', 'MIT', 'https://github.com/expo/expo'],
  ['Ikon Ionicons', 'MIT', 'https://github.com/ionic-team/ionicons'],
  ['Ikon Material Design', 'Apache 2.0', 'https://pictogrammers.com/library/mdi/'],
  ['noble-ciphers', 'MIT', 'https://github.com/paulmillr/noble-ciphers'],
  ['Async Storage', 'MIT', 'https://github.com/react-native-async-storage/async-storage'],
  ['Safe Area Context', 'MIT', 'https://github.com/AppAndFlow/react-native-safe-area-context'],
];

export default function LicensesScreen() {
  const { c } = useTheme();
  const { back } = useNav();
  const { bottom } = useSafeAreaInsets();
  const [full, setFull] = useState(false);

  const link = ([name, text, url]) => (
    <Pressable
      key={name}
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => {})}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.input }]}>
      <View style={styles.flex}>
        <Txt>{name}</Txt>
        <Txt kind="caption" color="muted">
          {text}
        </Txt>
      </View>
      <Icon name="open-outline" size={18} color="muted" />
    </Pressable>
  );
  const label = (text) => (
    <Txt kind="caption" weight={600} color="muted" style={styles.label}>
      {text}
    </Txt>
  );

  return (
    <View style={styles.flex}>
      <Header title="Lisensi dan kredit" onBack={back} />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + SPACE.xl }}>
        {label('Kredit')}
        {CREDITS.map(link)}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: full }}
          onPress={() => setFull(!full)}
          style={styles.row}>
          <Txt style={styles.flex}>Teks lisensi TikTok Sans</Txt>
          <Icon name={full ? 'chevron-up' : 'chevron-down'} size={18} color="muted" />
        </Pressable>
        {full && (
          <Txt kind="caption" color="muted" style={styles.license}>
            {OFL}
          </Txt>
        )}
        {label('Pustaka utama')}
        {LIBRARIES.map(link)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  label: { paddingHorizontal: SPACE.l, paddingTop: SPACE.l, paddingBottom: SPACE.xs },
  row: {
    minHeight: SIZE.touch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  license: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.m },
});
