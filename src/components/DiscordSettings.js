import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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

import { getSeed } from '../config/seed';
import { getChannelInfo, normalizeToken, parseChannelInput } from '../utils/discord';

const SEED_TOKEN = getSeed().token;

const BLURPLE = '#5865F2';

export default function DiscordSettings({
  visible,
  onClose,
  initialToken,
  initialChannels,
  initialShuffle,
  initialIncludeThreads,
  initialAutoNextPart,
  initialHideExtraParts,
  hiddenCount,
  onSave,
  onClearHidden,
}) {
  const [token, setToken] = useState(initialToken || '');
  const [showToken, setShowToken] = useState(false);
  // The built-in token is shown as "Default Token" instead of its text; "Ganti" swaps it
  // for the user's own, and "Pakai Default Token" brings it back.
  const usingDefaultToken = !!SEED_TOKEN && token === SEED_TOKEN;
  const [channels, setChannels] = useState(initialChannels || []);
  const [shuffle, setShuffle] = useState(initialShuffle ?? true);
  const [includeThreads, setIncludeThreads] = useState(initialIncludeThreads ?? false);
  const [autoNextPart, setAutoNextPart] = useState(initialAutoNextPart ?? true);
  const [hideExtraParts, setHideExtraParts] = useState(initialHideExtraParts ?? true);
  const [channelInput, setChannelInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  // Re-sync the form with the saved values every time the sheet opens.
  useEffect(() => {
    if (visible) {
      setToken(initialToken || '');
      setChannels(initialChannels || []);
      setShuffle(initialShuffle ?? true);
      setIncludeThreads(initialIncludeThreads ?? false);
      setAutoNextPart(initialAutoNextPart ?? true);
      setHideExtraParts(initialHideExtraParts ?? true);
      setChannelInput('');
      setMessage(null);
      setShowHelp(!(initialToken && initialChannels?.length));
    }
  }, [
    visible,
    initialToken,
    initialChannels,
    initialShuffle,
    initialIncludeThreads,
    initialAutoNextPart,
    initialHideExtraParts,
  ]);

  const addChannel = async () => {
    const id = parseChannelInput(channelInput);
    if (!id) {
      setMessage({ type: 'error', text: 'Tempel Channel ID (angka) atau link channel Discord.' });
      return;
    }
    if (channels.some((c) => c.id === id)) {
      setMessage({ type: 'error', text: 'Channel ini sudah ada di daftar.' });
      return;
    }
    if (!normalizeToken(token)) {
      setMessage({ type: 'error', text: 'Isi token bot dulu, baru tambahkan channel.' });
      return;
    }
    setChecking(true);
    setMessage(null);
    try {
      const info = await getChannelInfo(token, id);
      setChannels((prev) => [...prev, info]);
      setChannelInput('');
      setMessage({ type: 'ok', text: `#${info.name} berhasil ditambahkan.` });
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setChecking(false);
    }
  };

  const save = async () => {
    if (!normalizeToken(token) || channels.length === 0) {
      setMessage({ type: 'error', text: 'Butuh token bot dan minimal satu channel.' });
      return;
    }
    setSaving(true);
    try {
      await onSave({ token, channels, shuffle, includeThreads, autoNextPart, hideExtraParts });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.logo}>
              <Ionicons name="logo-discord" size={18} color="#fff" />
            </View>
            <Text style={styles.title}>Feed Discord</Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={22} color="#888" />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <TouchableOpacity
              style={styles.helpToggle}
              onPress={() => setShowHelp((v) => !v)}
              activeOpacity={0.7}>
              <Ionicons name="help-circle-outline" size={18} color={BLURPLE} />
              <Text style={styles.helpToggleText}>Cara menyiapkan bot</Text>
              <Ionicons name={showHelp ? 'chevron-up' : 'chevron-down'} size={16} color="#666" />
            </TouchableOpacity>

            {showHelp && (
              <View style={styles.helpBox}>
                <Text style={styles.helpStep}>
                  1. Buka Discord Developer Portal → New Application → menu Bot → Reset Token, lalu
                  salin token-nya.
                </Text>
                <Text style={styles.helpStep}>
                  2. Masih di menu Bot, aktifkan{' '}
                  <Text style={styles.bold}>Message Content Intent</Text>.
                </Text>
                <Text style={styles.helpStep}>
                  3. Undang bot ke server (admin server yang melakukannya) dengan izin View Channel
                  + Read Message History saja.
                </Text>
                <Text style={styles.helpStep}>
                  4. Di Discord: Settings → Advanced → Developer Mode ON. Tekan lama channel → Copy
                  Channel ID (atau Copy Link), lalu tempel di bawah.
                </Text>
                <TouchableOpacity
                  onPress={() => Linking.openURL('https://discord.com/developers/applications')}>
                  <Text style={styles.link}>Buka Developer Portal →</Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.label}>TOKEN BOT</Text>
            {usingDefaultToken ? (
              <>
                <View style={styles.inputRow}>
                  <View style={[styles.input, styles.defaultToken]}>
                    <Ionicons name="shield-checkmark-outline" size={18} color="#8ea1ff" />
                    <Text style={styles.defaultTokenText}>Default Token</Text>
                  </View>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => setToken('')}>
                    <Text style={styles.link}>Ganti</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.hint}>
                  Token bawaan aplikasi, tidak ditampilkan. Ketuk Ganti untuk memakai token bot
                  milikmu.
                </Text>
              </>
            ) : (
              <>
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={token}
                    onChangeText={setToken}
                    placeholder="Tempel token bot di sini"
                    placeholderTextColor="#555"
                    secureTextEntry={!showToken}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity style={styles.iconBtn} onPress={() => setShowToken((v) => !v)}>
                    <Ionicons
                      name={showToken ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color="#aaa"
                    />
                  </TouchableOpacity>
                </View>
                <Text style={styles.hint}>
                  Disimpan terenkripsi di HP ini saja. Jangan dibagikan.
                </Text>
                {!!SEED_TOKEN && (
                  <TouchableOpacity onPress={() => setToken(SEED_TOKEN)} style={{ marginTop: 8 }}>
                    <Text style={styles.link}>Pakai Default Token</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            <Text style={[styles.label, { marginTop: 24 }]}>CHANNEL</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={channelInput}
                onChangeText={setChannelInput}
                placeholder="Channel ID atau link channel"
                placeholderTextColor="#555"
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={addChannel}
              />
              <TouchableOpacity
                style={[styles.addBtn, checking && { opacity: 0.6 }]}
                onPress={addChannel}
                disabled={checking}>
                {checking ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="add" size={22} color="#fff" />
                )}
              </TouchableOpacity>
            </View>

            {message && (
              <Text style={[styles.message, message.type === 'ok' ? styles.ok : styles.err]}>
                {message.text}
              </Text>
            )}

            {channels.map((ch) => (
              <View key={ch.id} style={styles.channelRow}>
                <Text style={styles.hash}>#</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.channelName} numberOfLines={1}>
                    {ch.name}
                  </Text>
                  <Text style={styles.channelId}>{ch.id}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setChannels((prev) => prev.filter((c) => c.id !== ch.id))}
                  style={styles.iconBtn}>
                  <Ionicons name="trash-outline" size={18} color="#ff453a" />
                </TouchableOpacity>
              </View>
            ))}

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Urutan acak</Text>
                <Text style={styles.hint}>Mati = urut dari postingan terbaru</Text>
              </View>
              <Switch
                value={shuffle}
                onValueChange={setShuffle}
                trackColor={{ true: BLURPLE, false: '#333' }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Sertakan thread</Text>
                <Text style={styles.hint}>
                  Video di dalam thread (dan postingan forum) ikut diputar. Thread privat hanya
                  terbaca kalau bot sudah ditambahkan ke thread itu. Thread lama yang sudah
                  diarsipkan: 300 terbaru per channel.
                </Text>
              </View>
              <Switch
                value={includeThreads}
                onValueChange={setIncludeThreads}
                trackColor={{ true: BLURPLE, false: '#333' }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Lanjut ke part berikutnya otomatis</Text>
                <Text style={styles.hint}>
                  Video besar yang dipotong jadi beberapa part (nama file seperti
                  &quot;film_part1.mp4&quot;, &quot;film_part2.mp4&quot;) bisa dibuka sebagai
                  playlist lewat chip &quot;Playlist&quot; di keterangan. Di dalam playlist, saat
                  satu part selesai, part berikutnya langsung menyusul. Di luar playlist, part
                  diputar seperti video biasa.
                </Text>
              </View>
              <Switch
                value={autoNextPart}
                onValueChange={setAutoNextPart}
                trackColor={{ true: BLURPLE, false: '#333' }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>Feed: hanya part pertama</Text>
                <Text style={styles.hint}>
                  Dari video yang dipotong, feed hanya menampilkan part pertamanya. Part lainnya
                  dibuka lewat chip &quot;Playlist&quot;. Matikan untuk menampilkan semua part di
                  feed.
                </Text>
              </View>
              <Switch
                value={hideExtraParts}
                onValueChange={setHideExtraParts}
                trackColor={{ true: BLURPLE, false: '#333' }}
                thumbColor="#fff"
              />
            </View>

            {hiddenCount > 0 && (
              <TouchableOpacity style={styles.secondaryBtn} onPress={onClearHidden}>
                <Ionicons name="eye-outline" size={18} color="#ccc" />
                <Text style={styles.secondaryText}>
                  Tampilkan lagi {hiddenCount} media yang disembunyikan
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={save}
              disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="play" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.saveText}>Simpan & Putar</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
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
    backgroundColor: BLURPLE,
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
  helpToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  helpToggleText: { color: '#ddd', fontSize: 14, fontWeight: '600', flex: 1 },
  helpBox: {
    backgroundColor: 'rgba(88,101,242,0.08)',
    borderColor: 'rgba(88,101,242,0.3)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    gap: 8,
  },
  helpStep: { color: '#c9c9d1', fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '800', color: '#fff' },
  link: { color: BLURPLE, fontWeight: '700', fontSize: 13, marginTop: 4 },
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
  addBtn: {
    backgroundColor: BLURPLE,
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { color: '#666', fontSize: 12, marginTop: 6 },
  defaultToken: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  defaultTokenText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  message: { fontSize: 13, marginTop: 10, lineHeight: 18 },
  ok: { color: '#4cd964' },
  err: { color: '#ff6b60' },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141414',
    borderRadius: 12,
    paddingLeft: 14,
    paddingVertical: 6,
    marginTop: 10,
    gap: 10,
  },
  hash: { color: '#777', fontSize: 22, fontWeight: '300' },
  channelName: { color: '#fff', fontSize: 15, fontWeight: '700' },
  channelId: { color: '#555', fontSize: 11, marginTop: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 28,
    paddingVertical: 4,
  },
  switchTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262626',
  },
  secondaryText: { color: '#ccc', fontSize: 13, fontWeight: '600' },
  saveBtn: {
    marginTop: 32,
    backgroundColor: BLURPLE,
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
