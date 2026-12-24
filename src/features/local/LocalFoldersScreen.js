import { Directory } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { baseName, cleanFolders, effectiveFolders, folderLabel, isInside } from './localItems.js';
import { usePrefs } from '../../data/PrefsProvider';
import { useNav } from '../../shell/nav';
import Empty, { Button } from '../../ui/Empty';
import Header, { IconButton } from '../../ui/Header';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { SIZE, SPACE } from '../../ui/tokens';
import { treeUriToPath } from '../downloads/downloadPlan';
import { loadRoot } from '../downloads/downloadSettings';

/** Folder yang ditampilkan di tab Lokal. Melepas folder tidak menghapus apa pun. */
export default function LocalFoldersScreen() {
  const { back, open } = useNav();
  const { c } = useTheme();
  const { prefs, setPref } = usePrefs();
  const { bottom } = useSafeAreaInsets();
  const [root, setRoot] = useState(null);

  useEffect(() => {
    loadRoot().then(setRoot);
  }, []);

  const folders = root ? effectiveFolders(prefs.localFolders, root) : [];

  const add = async () => {
    let dir;
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch (_) {
      return; // dibatalkan
    }
    const path = treeUriToPath(dir.uri);
    if (!path) toast('Pilih folder di penyimpanan internal atau kartu SD.', true);
    else if (folders.some((f) => isInside(path, f))) toast('Folder itu sudah ditampilkan.');
    else setPref('localFolders', cleanFolders([...folders, path]));
  };

  return (
    <View style={styles.flex}>
      <Header title="Folder yang ditampilkan" onBack={back} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + SPACE.l }]}>
        {root && !folders.length && <Empty icon="folder-open-outline" title="Belum ada folder" />}
        {folders.map((path) => (
          <Pressable
            key={path}
            accessibilityRole="button"
            onPress={() => open('localFolder', { path, name: baseName(path) })}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.input }]}>
            <Icon name="folder-outline" size={24} color="muted" />
            <View style={styles.flex}>
              <Txt numberOfLines={1}>{baseName(path)}</Txt>
              <Txt kind="caption" color="muted" numberOfLines={2}>
                {folderLabel(path)}
              </Txt>
            </View>
            <IconButton
              icon="close"
              size={20}
              color="muted"
              label={`Lepas folder ${baseName(path)}`}
              onPress={() =>
                setPref(
                  'localFolders',
                  folders.filter((f) => f !== path)
                )
              }
            />
          </Pressable>
        ))}
        <Txt kind="caption" color="muted" style={styles.note}>
          Subfolder ikut terbaca. Melepas folder tidak menghapus file di HP.
        </Txt>
        <View style={styles.actions}>
          <Button title="Tambah folder" onPress={add} />
          {prefs.localFolders && (
            <Button plain title="Kembali ke bawaan" onPress={() => setPref('localFolders', null)} />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: SPACE.s },
  row: {
    minHeight: SIZE.touch + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingLeft: SPACE.l,
    paddingRight: SPACE.xs,
    paddingVertical: SPACE.s,
  },
  note: { paddingHorizontal: SPACE.l, paddingTop: SPACE.s },
  actions: { padding: SPACE.l, gap: SPACE.s },
});
