// Plain helpers for the download manager: how connections are shared, where a file is saved,
// and how progress is shown. No React, no network: tested with Node.

const MB = 1024 * 1024;

// Internet Archive limits the speed of each connection, not of the phone: many connections are
// faster, up to a total that stays polite to the server.
export const MAX_CONNECTIONS = 12;
export const MAX_FILES = 6;
const TURBO = 2; // mode turbo: dua kali lipat

/** How many connections a file of `size` bytes can use well. */
function wanted(size) {
  if (!size) return 4;
  if (size < 2 * MB) return 2;
  return size < 16 * MB ? 4 : 10;
}

/**
 * Connections for the next file, or 0 when it has to wait. `running` = connections of the files
 * downloading now. Many small pictures run side by side; a big video takes most of the budget.
 */
export function connectionsFor(size, running, turbo = false) {
  const times = turbo ? TURBO : 1;
  if (running.length >= MAX_FILES * times) return 0;
  const free = MAX_CONNECTIONS * times - running.reduce((n, c) => n + c, 0);
  const want = wanted(size) * times;
  return free >= Math.min(2, want) ? Math.min(want, free) : 0;
}

export const subfolderFor = (kind) => (kind === 'video' ? 'Video' : 'Gambar');

/** A file name that is safe on the file system: no path characters, not hidden, not endless. */
export function safeName(name, fallback = 'file') {
  let n = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/^[.\s]+/, '')
    .trim();
  if (!n) n = fallback;
  if (n.length > 120) {
    const dot = n.lastIndexOf('.');
    const ext = dot > 0 && n.length - dot <= 8 ? n.slice(dot) : '';
    n = n.slice(0, 120 - ext.length) + ext;
  }
  return n;
}

/** `name.ext`, or `name (1).ext`, `name (2).ext`... when that name is taken. */
export function uniqueName(name, taken) {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; ; n++) {
    const candidate = `${stem} (${n})${ext}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * The real path behind a folder picked with the system picker (a content:// tree address):
 * "primary:Download/ReelOFF" is /storage/emulated/0/Download/ReelOFF, an SD card
 * "1234-ABCD:Movies" is /storage/1234-ABCD/Movies. Null for providers that are not plain folders.
 */
export function treeUriToPath(uri) {
  if (typeof uri !== 'string') return null;
  const m = uri.match(
    /^content:\/\/com\.android\.externalstorage\.documents\/tree\/([^/]+)(?:\/document\/([^/]+))?/
  );
  if (!m) return null;
  const id = decodeURIComponent(m[2] || m[1]);
  const colon = id.indexOf(':');
  if (colon < 0) return null;
  const volume = id.slice(0, colon);
  const rest = id.slice(colon + 1).replace(/^\/+|\/+$/g, '');
  const base = volume === 'primary' ? '/storage/emulated/0' : `/storage/${volume}`;
  return rest ? `${base}/${rest}` : base;
}

/** Bytes per second over the last few seconds, so the figure follows the real speed. */
export class SpeedMeter {
  constructor(windowMs = 4000) {
    this.windowMs = windowMs;
    this.samples = []; // [time, totalBytes]
  }

  add(totalBytes, now = Date.now()) {
    this.samples.push([now, totalBytes]);
    while (this.samples.length > 2 && now - this.samples[0][0] > this.windowMs)
      this.samples.shift();
  }

  speed() {
    if (this.samples.length < 2) return 0;
    const [t0, b0] = this.samples[0];
    const [t1, b1] = this.samples[this.samples.length - 1];
    return t1 > t0 ? Math.max(0, ((b1 - b0) * 1000) / (t1 - t0)) : 0;
  }
}

export function formatBytes(n) {
  if (!(n >= 0)) return '–';
  if (n >= 1024 * MB) return `${(n / 1024 / MB).toFixed(2).replace('.', ',')} GB`;
  if (n >= MB) return `${(n / MB).toFixed(n >= 100 * MB ? 0 : 1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

export const formatSpeed = (bps) => (bps > 0 ? `${formatBytes(bps)}/dtk` : '');

export function formatEta(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.ceil(seconds)} dtk`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} mnt ${Math.ceil(seconds % 60)} dtk`;
  return `${Math.floor(seconds / 3600)} jam ${Math.floor((seconds % 3600) / 60)} mnt`;
}
