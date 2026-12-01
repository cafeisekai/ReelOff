import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const ACCENT = '#ff8a3d';

export default function PikpakSettings({
  visible,
  onClose,
  feed, // result of usePikpakFeed
  onSaved, // called after "Simpan & Putar"
}) {
  const { loggedIn, username: savedUser, config, hiddenCount } = feed;

  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const [folder, setFolder] = useState({ id: '', name: 'Semua file' });
  const [recursive, setRecursive] = useState(true);
  const [shuffle, setShuffle] = useState(true);

  // Folder picker state
  const [browsing, setBrowsing] = useState(false);
  const [trail, setTrail] = useState([{ id: '', name: 'Semua file' }]);
  const [folders, setFolders] = useState([]);
  const [nextToken, setNextToken] = useState(null);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState(null);

  useEffect(() => {
    if (visible) {
      setUser(savedUser || '');
      setPassword('');
      setMessage(null);
      setFolder({ id: config.folderId, name: config.folderName });
      setRecursive(config.recursive);
      setShuffle(config.shuffle);
      setBrowsing(false);
    }
  }, [visible, savedUser, config.folderId, config.folderName, config.recursive, config.shuffle]);

  const current = trail[trail.length - 1];

  const loadFolders = useCallback(
    async (parentId, pageToken) => {
      setBrowseLoading(true);
      setBrowseError(null);
      try {
        const res = await feed.browseFolders(parentId, pageToken);
        setFolders((prev) => (pageToken ? [...prev, ...res.files] : res.files));
        setNextToken(res.nextPageToken);
      } catch (e) {
        setBrowseError(e.message);
      } finally {
        setBrowseLoading(false);
      }
    },
    [feed]
  );

  const openPicker = () => {
    const start = [{ id: '', name: 'Semua file' }];
    setTrail(start);
    setFolders([]);
    setBrowsing(true);
    loadFolders('', null);
  };

  const enter = (f) => {
    setTrail((t) => [...t, { id: f.id, name: f.name }]);
    setFolders([]);
    loadFolders(f.id, null);
  };

  const goUp = () => {
    if (trail.length <= 1) {
      setBrowsing(false);
      return;
    }
    const next = trail.slice(0, -1);
    setTrail(next);
    setFolders([]);
    loadFolders(next[next.length - 1].id, null);
  };

  const chooseCurrent = () => {
    setFolder({ id: current.id, name: current.id ? current.name : 'Semua file' });
    setBrowsing(false);
  };

  const doLogin = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await feed.login(user, password);
      setPassword('');
      setMessage({ type: 'ok', text: 'Berhasil masuk ke PikPak.' });
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const doLogout = async () => {
    await feed.logout();
    setMessage({ type: 'ok', text: 'Sudah keluar dari PikPak.' });
  };

  const save = async () => {
    setBusy(true);
    try {
      await feed.saveSettings({
        folderId: folder.id,
        folderName: folder.name,
        recursive,
        shuffle,
      });
      onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={browsing ? goUp : onClose}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.logo}>
              <Ionicons name="cloud" size={17} color="#fff" />
            </View>
            <Text style={styles.title}>{browsing ? 'Pilih Folder' : 'PikPak'}</Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={browsing ? goUp : onClose}>
            <Ionicons name={browsing ? 'arrow-back' : 'close'} size={22} color="#888" />
          </TouchableOpacity>
        </View>

        {browsing ? (
          <View style={{ flex: 1 }}>
            <Text style={styles.crumbs} numberOfLines={2}>
              {trail.map((t) => t.name).join('  ›  ')}
            </Text>
            <ScrollView contentContainerStyle={styles.content}>
              {folders.map((f) => (
                <TouchableOpacity key={f.id} style={styles.folderRow} onPress={() => enter(f)}>
                  <Ionicons name="folder" size={22} color={ACCENT} />
                  <Text style={styles.folderName} numberOfLines={1}>
                    {f.name}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color="#555" />
                </TouchableOpacity>
              ))}
              {browseLoading && <ActivityIndicator style={{ marginTop: 20 }} color={ACCENT} />}
              {!browseLoading && !browseError && folders.length === 0 && (
                <Text style={styles.hint}>Tidak ada subfolder di sini.</Text>
              )}
              {!!browseError && <Text style={[styles.message, styles.err]}>{browseError}</Text>}
              {!browseLoading && nextToken && (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => loadFolders(current.id, nextToken)}>
                  <Text style={styles.secondaryText}>Muat lebih banyak</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
            <View style={styles.pickBar}>
              <TouchableOpacity style={styles.saveBtn} onPress={chooseCurrent}>
                <Ionicons name="checkmark" size={20} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.saveText} numberOfLines={1}>
                  Pilih “{current.id ? current.name : 'Semua file'}”
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>AKUN</Text>
              {loggedIn ? (
                <View style={styles.accountRow}>
                  <Ionicons name="checkmark-circle" size={20} color="#4cd964" />
                  <Text style={styles.accountText} numberOfLines={1}>
                    {savedUser || 'Sudah masuk'}
                  </Text>
                  <TouchableOpacity onPress={doLogout}>
                    <Text style={styles.link}>Keluar</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <TextInput
                    style={styles.input}
                    value={user}
                    onChangeText={setUser}
                    placeholder="Email / nomor HP PikPak"
                    placeholderTextColor="#555"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                  <View style={[styles.inputRow, { marginTop: 10 }]}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Password"
                      placeholderTextColor="#555"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      onSubmitEditing={doLogin}
                    />
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => setShowPassword((v) => !v)}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#aaa"
                      />
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={[styles.loginBtn, busy && { opacity: 0.6 }]}
                    onPress={doLogin}
                    disabled={busy}>
                    {busy ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.saveText}>Masuk</Text>
                    )}
                  </TouchableOpacity>
                  <Text style={styles.hint}>
                    Disimpan terenkripsi di HP ini saja. Login memakai API tidak resmi PikPak; kalau
                    gagal karena captcha, masuk dulu di aplikasi resmi PikPak.
                  </Text>
                </>
              )}

              {message && (
                <Text style={[styles.message, message.type === 'ok' ? styles.ok : styles.err]}>
                  {message.text}
                </Text>
              )}

              {loggedIn && (
                <>
                  <Text style={[styles.label, { marginTop: 28 }]}>FOLDER SUMBER</Text>
                  <TouchableOpacity style={styles.folderPick} onPress={openPicker}>
                    <Ionicons name="folder-open" size={22} color={ACCENT} />
                    <Text style={styles.folderName} numberOfLines={1}>
                      {folder.name}
                    </Text>
                    <Text style={styles.link}>Ganti</Text>
                  </TouchableOpacity>

                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.switchTitle}>Termasuk subfolder</Text>
                      <Text style={styles.hint}>Putar video di semua folder di dalamnya</Text>
                    </View>
                    <Switch
                      value={recursive}
                      onValueChange={setRecursive}
                      trackColor={{ true: ACCENT, false: '#333' }}
                      thumbColor="#fff"
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.switchTitle}>Urutan acak</Text>
                      <Text style={styles.hint}>Mati = urut sesuai daftar file</Text>
                    </View>
                    <Switch
                      value={shuffle}
                      onValueChange={setShuffle}
                      trackColor={{ true: ACCENT, false: '#333' }}
                      thumbColor="#fff"
                    />
                  </View>

                  {hiddenCount > 0 && (
                    <TouchableOpacity style={styles.secondaryBtn} onPress={feed.clearHidden}>
                      <Ionicons name="eye-outline" size={18} color="#ccc" />
                      <Text style={styles.secondaryText}>
                        Tampilkan lagi {hiddenCount} video yang disembunyikan
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.saveBtn, { marginTop: 32 }, busy && { opacity: 0.6 }]}
                    onPress={save}
                    disabled={busy}>
                    <Ionicons name="play" size={18} color="#fff" style={{ marginRight: 8 }} />
                    <Text style={styles.saveText}>Simpan & Putar</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#050505' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  closeButton: {
    backgroundColor: '#222',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 20, paddingBottom: 60 },
  label: { color: '#666', fontSize: 12, fontWeight: '800', letterSpacing: 1.2, marginBottom: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: '#141414',
    borderColor: '#262626',
    borderWidth: 1,
    borderRadius: 12,
    color: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  iconBtn: { padding: 8 },
  loginBtn: {
    marginTop: 14,
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#141414',
    borderRadius: 12,
    padding: 14,
  },
  accountText: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  link: { color: ACCENT, fontWeight: '700', fontSize: 13 },
  hint: { color: '#666', fontSize: 12, marginTop: 8, lineHeight: 17 },
  message: { fontSize: 13, marginTop: 12, lineHeight: 18 },
  ok: { color: '#4cd964' },
  err: { color: '#ff6b60' },
  folderPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#141414',
    borderRadius: 12,
    padding: 14,
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#141414',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  folderName: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  crumbs: { color: '#888', fontSize: 12, paddingHorizontal: 20, paddingTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  switchTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262626',
  },
  secondaryText: { color: '#ccc', fontSize: 13, fontWeight: '600' },
  pickBar: { padding: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  saveBtn: {
    backgroundColor: ACCENT,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
