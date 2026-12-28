// Aturan daftar unduhan sebagai fungsi murni (tanpa React Native), diuji dengan Node.

/** Unduhan yang menunggu Wi-Fi boleh jalan? Saat hemat data, jenis jaringannya harus jelas. */
export function canRelease(dataSaver, network) {
  const type = network?.type;
  if (type === 'NONE') return false;
  if (!dataSaver) return true;
  return !!type && type !== 'CELLULAR' && type !== 'UNKNOWN';
}

/** Titik merah: hanya saat pekerjaan baru saja selesai atau gagal, bukan dibatalkan pemakai. */
export const deservesDot = (before, job) =>
  before !== job.status && (job.status === 'done' || job.status === 'error') && !job.userCancelled;

const GROUP_OF = {
  running: 'Berjalan',
  queued: 'Menunggu',
  waiting: 'Menunggu',
  paused: 'Menunggu',
  done: 'Selesai',
  error: 'Gagal',
  cancelled: 'Gagal',
};

/** [{ title, data }] untuk SectionList; kelompok kosong dilewati. */
export function groupJobs(jobs) {
  return ['Berjalan', 'Menunggu', 'Selesai', 'Gagal']
    .map((title) => ({ title, data: jobs.filter((j) => GROUP_OF[j.status] === title) }))
    .filter((g) => g.data.length);
}

export const STATUS_TEXT = {
  running: 'Mengunduh',
  queued: 'Dalam antrean',
  waiting: 'Menunggu Wi-Fi',
  paused: 'Dijeda',
  done: 'Selesai',
  error: 'Gagal',
  cancelled: 'Dibatalkan',
};

/** Gagal karena jaringan (bukan ditolak server): layak dilanjutkan sendiri saat tersambung lagi. */
export const isOffline = (error) =>
  /jaringan|unable to resolve|failed to connect|timeout|timed out|reset|abort|unreachable/i.test(
    error || ''
  );

/** Alasan gagal dengan kata-kata biasa (pesan asli mesin terlalu teknis untuk layar). */
export function failureText(error) {
  if (/izin/i.test(error)) return 'Gagal · izin galeri ditolak';
  if (/penuh/i.test(error)) return 'Gagal · penyimpanan HP penuh';
  if (isOffline(error) || /http|network|fetch|connect/i.test(error))
    return 'Gagal · periksa internet';
  return 'Gagal · coba ulangi';
}

/** Gambar kecil: dari pemanggil, dari daftar server, atau file gambar yang sudah tersimpan. */
export function thumbOf(job, itemById) {
  if (job.thumb) return job.thumb;
  for (const f of job.files) {
    const item = f.thumb ? null : itemById?.(f.id);
    const uri = f.thumb || item?.thumbUri || item?.posterUri;
    if (uri) return uri;
  }
  const image = job.files.find((f) => f.kind === 'image' && f.status === 'done' && f.target?.final);
  return image ? encodeURI(`file://${image.target.final}`) : null;
}

const pathOf = (uri) => {
  const path = String(uri || '').replace(/^file:\/\//, '');
  try {
    return decodeURIComponent(path);
  } catch (_) {
    return path;
  }
};

const split = (path) => {
  const at = path.lastIndexOf('/');
  return [path.slice(0, at), path.slice(at + 1)];
};

/** Item tab Lokal untuk file di `path`, atau null bila belum terbaca. */
export function findLocal(items, path) {
  const [dir, name] = split(path);
  return (
    items.find((it) => pathOf(it.uri) === path) ||
    items.find((it) => it.filename === name && String(it.folderPath).replace(/\/$/, '') === dir) ||
    null
  );
}

/** Item sementara dari path file, bila tab Lokal belum mengenalnya. */
export function fileItem(file) {
  const path = file.target.final;
  const [dir, name] = split(path);
  const uri = `file://${path.split('/').map(encodeURIComponent).join('/')}`;
  const video = file.kind === 'video';
  return {
    id: `local-file-${path}`,
    source: 'local',
    kind: video ? 'video' : 'image',
    type: video ? 'video' : /\.gif$/i.test(name) ? 'gif' : 'image',
    uri,
    posterUri: uri,
    thumbUri: uri,
    filename: name,
    channelName: split(dir)[1],
    folderPath: dir,
    size: file.total || file.bytes || 0,
    labels: [],
    creators: [],
  };
}
