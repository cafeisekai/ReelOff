import { Ionicons } from '@expo/vector-icons';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  cancelJob,
  clearFinished,
  describeJob,
  pauseJob,
  resumeJob,
  useDownloads,
} from '../utils/downloadManager';
import { formatBytes, formatSpeed } from '../utils/downloadPlan';
import { C } from '../utils/theme';

const STATUS = {
  queued: 'Menunggu',
  running: 'Mengunduh',
  paused: 'Dijeda',
  done: 'Selesai',
  error: 'Gagal',
  cancelled: 'Dibatalkan',
};

/**
 * The list of downloads: progress, speed and time left of each, with pause / resume / cancel.
 * `destination` says where files go (the user's folder, or the gallery without folder access).
 */
export default function DownloadSheet({ visible, onClose, destination }) {
  const { jobs } = useDownloads();

  const renderJob = ({ item: job }) => {
    const live = job.status === 'queued' || job.status === 'running';
    const info = describeJob(job);
    const done = job.files.filter((f) => f.status === 'done').length;
    const pct = info.total > 0 ? Math.min(100, Math.floor((info.bytes / info.total) * 100)) : 0;
    const detail = [
      `${done}/${job.files.length} file`,
      info.total > 0 ? `${formatBytes(info.bytes)} / ${formatBytes(info.total)}` : null,
      live ? formatSpeed(info.speed) : null,
      live && info.eta ? `sisa ${info.eta}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <View style={styles.job}>
        <View style={styles.jobTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.jobTitle} numberOfLines={1}>
              {job.title}
            </Text>
            <Text style={styles.jobStatus}>
              {STATUS[job.status]}
              {job.status === 'error' && job.error ? ` · ${job.error}` : ''}
            </Text>
          </View>
          {live && (
            <TouchableOpacity style={styles.iconBtn} onPress={() => pauseJob(job.id)} hitSlop={8}>
              <Ionicons name="pause" size={18} color="#fff" />
            </TouchableOpacity>
          )}
          {(job.status === 'paused' || job.status === 'error') && (
            <TouchableOpacity style={styles.iconBtn} onPress={() => resumeJob(job.id)} hitSlop={8}>
              <Ionicons name="play" size={18} color="#fff" />
            </TouchableOpacity>
          )}
          {(live || job.status === 'paused') && (
            <TouchableOpacity
              style={styles.iconBtn}
              hitSlop={8}
              onPress={() =>
                Alert.alert('Batalkan unduhan?', 'Bagian yang sudah terunduh dihapus.', [
                  { text: 'Lanjutkan', style: 'cancel' },
                  { text: 'Batalkan', style: 'destructive', onPress: () => cancelJob(job.id) },
                ])
              }>
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
        {(live || job.status === 'paused') && (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${pct}%` }]} />
          </View>
        )}
        <Text style={styles.detail}>{detail}</Text>
      </View>
    );
  };

  const hasFinished = jobs.some((j) => !['queued', 'running', 'paused'].includes(j.status));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <Ionicons name="download-outline" size={20} color="#fff" />
            <Text style={styles.title}>Unduhan</Text>
            {hasFinished && (
              <TouchableOpacity onPress={clearFinished} hitSlop={8}>
                <Text style={styles.link}>Hapus yang selesai</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.destination} numberOfLines={2}>
            Tujuan: {destination}
          </Text>
          {jobs.length === 0 ? (
            <Text style={styles.empty}>Belum ada unduhan.</Text>
          ) : (
            <FlatList
              data={jobs}
              keyExtractor={(j) => j.id}
              renderItem={renderJob}
              style={{ maxHeight: 420 }}
              showsVerticalScrollIndicator={false}
            />
          )}
          <TouchableOpacity style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>Tutup</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  sheet: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', flex: 1 },
  link: { color: C.accent, fontSize: 13, fontWeight: '700' },
  destination: { color: C.muted, fontSize: 12, marginTop: 8, marginBottom: 10, lineHeight: 17 },
  empty: { color: C.muted, fontSize: 14, textAlign: 'center', paddingVertical: 28 },
  job: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  jobTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  jobTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
  jobStatus: { color: C.muted, fontSize: 12, marginTop: 2 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.input,
  },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 10 },
  fill: { height: '100%', borderRadius: 3, backgroundColor: '#fff' },
  detail: { color: C.muted, fontSize: 12, marginTop: 8 },
  close: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    marginTop: 14,
  },
  closeText: { color: '#000', fontWeight: '700' },
});
