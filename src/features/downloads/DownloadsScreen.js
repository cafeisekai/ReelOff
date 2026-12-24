import { Image } from 'expo-image';
import { Alert, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { STATUS_TEXT, failureText, fileItem, findLocal, groupJobs, thumbOf } from './antrian';
import {
  cancelJob,
  clearFinished,
  describeJob,
  pauseJob,
  resumeJob,
  retryJob,
  useDownloads,
} from './downloadManager';
import { formatBytes, formatSpeed } from './downloadPlan';
import { useData } from '../../data/DataProvider';
import Files from '../../data/files';
import { useNav } from '../../shell/nav';
import Empty from '../../ui/Empty';
import Header, { IconButton } from '../../ui/Header';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { RADIUS, SIZE, SPACE } from '../../ui/tokens';
import { useLocal } from '../local/LocalProvider';

const confirmCancel = (id) =>
  Alert.alert('Batalkan unduhan?', 'Bagian yang sudah terunduh dihapus.', [
    { text: 'Tidak', style: 'cancel' },
    { text: 'Batalkan', style: 'destructive', onPress: () => cancelJob(id) },
  ]);

function Job({ job, thumb, onPlay }) {
  const { c } = useTheme();
  const { status } = job;
  const info = describeJob(job);
  const running = status === 'running';
  const partial = running || status === 'paused';
  const done = job.files.filter((f) => f.status === 'done').length;
  const pct = info.total > 0 ? Math.min(100, Math.floor((info.bytes / info.total) * 100)) : 0;
  const size =
    info.total > 0
      ? partial
        ? `${formatBytes(info.bytes)} / ${formatBytes(info.total)}`
        : formatBytes(info.total)
      : null;
  const detail = [
    job.files.length > 1 ? `${done}/${job.files.length} file` : null,
    size,
    running ? formatSpeed(info.speed) : null,
    running && info.eta ? `sisa ${info.eta}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const Wrap = status === 'done' ? Pressable : View;

  return (
    // Hanya yang selesai yang bisa diketuk; pembungkus nonaktif akan mematikan tombol di dalamnya.
    <Wrap
      testID="unduhan"
      {...(status === 'done' && {
        accessibilityRole: 'button',
        accessibilityLabel: job.title,
        onPress: () => onPlay(job),
      })}
      style={styles.row}>
      <View style={[styles.thumb, { backgroundColor: c.input }]}>
        <Icon
          set="mci"
          name={job.files[0]?.kind === 'video' ? 'movie-open-play' : 'image-outline'}
          size={24}
          color="muted"
        />
        {thumb && (
          <Image source={{ uri: thumb }} contentFit="cover" style={StyleSheet.absoluteFill} />
        )}
      </View>
      <View style={styles.text}>
        <Txt numberOfLines={2}>{job.title}</Txt>
        <Txt kind="caption" color={status === 'error' ? 'accent' : 'muted'} numberOfLines={2}>
          {status === 'error' ? failureText(job.error) : STATUS_TEXT[status]}
        </Txt>
        {partial && (
          <View style={[styles.track, { backgroundColor: c.line }]}>
            <View
              style={[
                styles.fill,
                { width: `${pct}%`, backgroundColor: running ? c.accent : c.muted },
              ]}
            />
          </View>
        )}
        {!!detail && (
          <Txt kind="caption" color="muted">
            {detail}
          </Txt>
        )}
        {status === 'waiting' && (
          <Pressable
            accessibilityRole="button"
            onPress={() => resumeJob(job.id)}
            style={styles.now}>
            <View style={[styles.chip, { backgroundColor: c.input }]}>
              <Txt kind="caption" weight={600}>
                Unduh sekarang
              </Txt>
            </View>
          </Pressable>
        )}
      </View>
      {(running || status === 'queued') && (
        <IconButton icon="pause" size={20} label="Jeda" onPress={() => pauseJob(job.id)} />
      )}
      {status === 'paused' && (
        <IconButton icon="play" size={20} label="Lanjutkan" onPress={() => resumeJob(job.id)} />
      )}
      {(status === 'error' || status === 'cancelled') && (
        <IconButton icon="refresh" size={22} label="Ulangi" onPress={() => retryJob(job.id)} />
      )}
      {['running', 'queued', 'paused', 'waiting'].includes(status) && (
        <IconButton icon="close" size={22} label="Batalkan" onPress={() => confirmCancel(job.id)} />
      )}
      {status === 'done' && <Icon name="play-circle-outline" size={26} color="muted" />}
    </Wrap>
  );
}

export default function DownloadsScreen() {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { jobs } = useDownloads();
  const { itemById } = useData();
  const local = useLocal();
  const nav = useNav();

  const play = async (job) => {
    const files = job.files.filter((f) => f.status === 'done');
    const items = [];
    for (const file of files) {
      const path = file.target?.final;
      if (path) {
        const names = await Files?.list(path.slice(0, path.lastIndexOf('/'))).catch(() => null);
        if (names && !names.includes(path.slice(path.lastIndexOf('/') + 1))) continue;
        items.push(findLocal(local.items, path) || fileItem(file));
      } else {
        // Tersimpan di galeri: hanya bisa dikenali dari namanya.
        const found = local.items.find((it) => it.filename === file.filename);
        if (found) items.push(found);
      }
    }
    if (!items.length) {
      const gallery = files.some((f) => f.target?.mode === 'gallery');
      toast(gallery ? 'Tersimpan di galeri HP' : 'File sudah tidak ada', true);
      return;
    }
    local.refresh(false);
    nav.setHomeTab('local');
    nav.open('player', { items, startId: items[0].id, title: job.title });
  };

  const finished = jobs.some((j) => ['done', 'error', 'cancelled'].includes(j.status));

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header
        title="Unduhan"
        right={
          finished && (
            <IconButton
              icon="trash-outline"
              size={22}
              label="Bersihkan daftar yang selesai"
              onPress={clearFinished}
            />
          )
        }
      />
      <SectionList
        sections={groupJobs(jobs)}
        keyExtractor={(job) => job.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: bottom + SPACE.l }]}
        renderSectionHeader={({ section }) => (
          <Txt kind="caption" weight={600} color="muted" style={styles.group}>
            {section.title}
          </Txt>
        )}
        // Bukan `item` biasa: objek pekerjaan diubah di tempat, jadi baris digambar tiap kali.
        renderItem={({ item }) => <Job job={item} thumb={thumbOf(item, itemById)} onPlay={play} />}
        extraData={jobs}
        ListEmptyComponent={
          <Empty
            icon="download-outline"
            title="Belum ada unduhan"
            text="Yang kamu unduh dari feed akan muncul di sini."
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { flexGrow: 1 },
  group: { paddingHorizontal: SPACE.l, paddingTop: SPACE.l, paddingBottom: SPACE.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingLeft: SPACE.l,
    paddingRight: SPACE.s,
    paddingVertical: SPACE.s,
  },
  thumb: {
    width: 54,
    height: 72,
    borderRadius: RADIUS.s,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginVertical: 3 },
  fill: { height: '100%' },
  now: { minHeight: SIZE.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  chip: { borderRadius: RADIUS.m, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s },
});
