// The download manager: a queue of downloads that keeps going while the screen is closed,
// shows its progress in the app and in a notification, and saves into the user's folder
// (Video and Gambar inside it) or, without folder access, into the gallery.
//
// How a file is fetched (several connections, retries, resuming) is in UnduhFile.kt; this file
// decides what runs, and keeps the list on screen and the notification up to date.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Legacy from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { canRelease, deservesDot, isOffline } from './antrian';
import {
  SpeedMeter,
  connectionsFor,
  formatBytes,
  formatEta,
  formatSpeed,
  safeName,
  subfolderFor,
  uniqueName,
} from './downloadPlan';
import {
  folderAccess,
  loadRoot,
  notificationsAllowed,
  requestNotifications,
} from './downloadSettings';
import { markDot } from '../../data/dots';
import Files from '../../data/files';
import { isSaving, isTurbo } from '../../data/network';
import { PREFS, readPref } from '../../data/prefs';

const STORE_KEY = '@reeloff_downloads_v1';
const CHANNEL = 'downloads';
const KEEP_FINISHED = 20;
const ASKED_KEY = '@reeloff_notifications_asked';

let jobs = []; // newest first
let loading = null;
let notifyOn = false;
let channelReady = false;
const listeners = new Set();
const runtime = new Map(); // file key -> { stop, connections }
const meters = new Map(); // job id -> SpeedMeter
let snapshot = { jobs, active: false, fraction: 0, speed: 0, running: 0 };

const fileUri = (path) => (path.startsWith('file://') ? path : `file://${path}`);
const isLive = (s) => s === 'queued' || s === 'running';
// Belum selesai: tidak ikut terhapus. 'waiting' = menunggu Wi-Fi (hemat data).
const isKept = (job) => isLive(job.status) || job.status === 'paused' || job.status === 'waiting';

// ---------------------------------------------------------------------------- state
function computeSnapshot() {
  const live = jobs.filter((j) => isLive(j.status));
  let bytes = 0;
  let total = 0;
  let filesDone = 0;
  let files = 0;
  let speed = 0;
  let running = 0;
  for (const job of live) {
    speed += meters.get(job.id)?.speed() || 0;
    for (const f of job.files) {
      files += 1;
      if (f.status === 'done') filesDone += 1;
      if (f.status === 'running') running += 1;
      bytes += f.bytes || 0;
      total += f.total || 0;
    }
  }
  const fraction = total > 0 ? Math.min(1, bytes / total) : files ? filesDone / files : 0;
  snapshot = { jobs, active: live.length > 0, fraction, speed, running };
}

let emitTimer = null;
function emit(now = false) {
  if (!now && emitTimer) return;
  const fire = () => {
    emitTimer = null;
    computeSnapshot();
    listeners.forEach((l) => l());
  };
  if (now) fire();
  else emitTimer = setTimeout(fire, 250); // progress arrives often; the screen needs 4 updates a second
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getSnapshot = () => snapshot;
export const useDownloads = () => useSyncExternalStore(subscribe, getSnapshot);

let saveTimer = null;
function persist() {
  // Di latar, timer React Native berhenti: simpan sekarang.
  const wait = AppState.currentState === 'active' ? 1500 : 0;
  if (saveTimer && wait) return;
  clearTimeout(saveTimer);
  const save = async () => {
    saveTimer = null;
    const keep = [];
    let finished = 0;
    for (const job of jobs) {
      if (!isKept(job) && ++finished > KEEP_FINISHED) continue;
      keep.push(job);
    }
    try {
      await AsyncStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (_) {
      /* the list is a convenience */
    }
  };
  if (wait) saveTimer = setTimeout(save, wait);
  else save();
}

/** Loads the list saved last time; what was running is shown as paused (the app was closed). */
export function initDownloads() {
  loading = loading || load();
  return loading;
}

async function load() {
  try {
    jobs = JSON.parse((await AsyncStorage.getItem(STORE_KEY)) || '[]');
  } catch (_) {
    jobs = [];
  }
  for (const job of jobs) {
    for (const f of job.files) if (isLive(f.status)) f.status = 'paused';
    if (isLive(job.status)) job.status = 'paused';
  }
  notifyOn = await notificationsAllowed();
  emit(true);
}

/** Menjalankan unduhan "Menunggu Wi-Fi" bila jaringannya sudah boleh. */
export async function releaseWaiting() {
  await initDownloads();
  const ready = (j) => j.status === 'waiting' || (j.status === 'error' && j.offline);
  if (!jobs.some(ready)) return;
  try {
    // Dibaca langsung: saat aplikasi baru dibuka, setelan di layar belum tentu siap.
    const dataSaver = readPref('dataSaver', await AsyncStorage.getItem(PREFS.dataSaver.key));
    if (!canRelease(dataSaver, await Network.getNetworkStateAsync())) return;
  } catch (_) {
    return; // jaringan tidak diketahui: tetap menunggu
  }
  jobs.filter(ready).forEach((j) => resumeJob(j.id));
}

// ------------------------------------------------------------------------- notifications
async function ensureChannel() {
  if (channelReady) return;
  channelReady = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Unduhan',
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      vibrationPattern: null,
    });
  } catch (_) {
    /* notifications are optional */
  }
}

let lastNotify = 0;
let wasActive = false;
async function notify(force = false) {
  const now = Date.now();
  if (!force && now - lastNotify < 1000) return;
  lastNotify = now;
  try {
    const live = jobs.filter((j) => isLive(j.status));
    if (live.length) {
      wasActive = true;
      const files = live.reduce((n, j) => n + j.files.length, 0);
      const done = live.reduce((n, j) => n + j.files.filter((f) => f.status === 'done').length, 0);
      const pct = Math.floor(snapshot.fraction * 100);
      const speed = formatSpeed(snapshot.speed);
      // Juga menjaga aplikasi tetap bekerja di latar (LayananUnduh.kt).
      Files?.downloadNotice?.(
        `Mengunduh ${done}/${files} file · ${pct}%`,
        [live[0].title, speed].filter(Boolean).join(' · '),
        pct
      );
    } else if (wasActive) {
      wasActive = false;
      Files?.endDownloadNotice?.();
      if (!notifyOn) return;
      await ensureChannel();
      const last = [...jobs].sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))[0];
      if (last && last.status === 'done') {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Unduhan selesai', body: `${last.title} · ${last.files.length} file` },
          trigger: { channelId: CHANNEL },
        });
      } else if (last && last.status === 'error') {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Unduhan gagal', body: last.error || last.title },
          trigger: { channelId: CHANNEL },
        });
      }
    }
  } catch (_) {
    /* ignore */
  }
}

export async function refreshNotificationState() {
  notifyOn = await notificationsAllowed();
  return notifyOn;
}

// ------------------------------------------------------------------------- targets
const cacheDir = () => `${Legacy.cacheDirectory}dl`;

async function ensureDirPath(path) {
  await Legacy.makeDirectoryAsync(fileUri(path), { intermediates: true }).catch(() => {});
}

const takenNames = new Map(); // folder -> names given out this session

async function pickName(dir, filename) {
  let taken = takenNames.get(dir);
  if (!taken) {
    taken = new Set(await Files.list(dir).catch(() => []));
    takenNames.set(dir, taken);
  }
  const name = uniqueName(safeName(filename), taken);
  taken.add(name);
  return name;
}

/**
 * Where a file goes, decided when it starts. With folder access it is written next to its final
 * place under a hidden name and only renamed at the end, so it is never copied; without it, it
 * goes through the app's cache into the gallery.
 */
async function resolveTarget(file) {
  if (file.target) return file.target; // kept on resume: same name, same place
  const root = await loadRoot();
  const base = `${cacheDir()}/${file.key.replace(/[^\w-]/g, '_')}`;
  const ext = (file.filename.match(/\.[A-Za-z0-9]{2,5}$/) || [''])[0];
  let name = safeName(file.filename);
  let final = null;
  let hidden = null;
  if (await folderAccess()) {
    const dir = `${root}/${subfolderFor(file.kind)}`;
    name = await pickName(dir, file.filename);
    final = `${dir}/${name}`;
    hidden = `${dir}/.${name}.unduhan`;
  }
  // Galeri memakai nama file sementara apa adanya, jadi beri nama aslinya.
  const full = name.toLowerCase().endsWith(ext.toLowerCase()) ? name : `${name}${ext}`;
  file.target = {
    mode: final ? 'folder' : 'gallery',
    name,
    final,
    tmp: hidden || `${base}/${encodeURIComponent(full)}`,
  };
  return file.target;
}

const partDir = (file) => `${cacheDir()}/${file.key.replace(/[^\w-]/g, '_')}`;

async function cleanupFile(file) {
  await Legacy.deleteAsync(fileUri(partDir(file)), { idempotent: true }).catch(() => {});
  if (file.target?.tmp) {
    await Files?.discardDownload?.(file.target.tmp).catch(() => {});
  }
}

// ------------------------------------------------------------------------- one file
// Kemajuan dari pengunduh Android (UnduhFile.kt), per file.
const progress = new Map(); // file key -> (bytes, total) => void
Files?.addListener?.('onDownload', ({ id, bytes, total }) => progress.get(id)?.(bytes, total));

async function finishFile(file) {
  const t = file.target;
  if (t.mode === 'folder') {
    await Files.moveFile(t.tmp, t.final);
  } else {
    await MediaLibrary.saveToLibraryAsync(t.tmp);
  }
  await cleanupFile(file);
}

function jobBytes(job) {
  return job.files.reduce((n, f) => n + (f.bytes || 0), 0);
}

async function runFile(job, file, connections) {
  file.status = 'running';
  file.error = null;
  job.status = 'running';
  job.error = null;
  job.offline = false;
  if (!meters.has(job.id)) meters.set(job.id, new SpeedMeter());
  const rt = { stop: null, connections };
  runtime.set(file.key, rt);
  emit(true);
  try {
    if (file.state) {
      // Potongan dari versi 3.4 ke bawah: bentuknya lain, jadi dibuang.
      await cleanupFile(file);
      file.state = undefined;
      file.target = undefined;
      file.bytes = 0;
    }
    const target = await resolveTarget(file);
    if (target.mode === 'gallery') await ensureDirPath(partDir(file));
    progress.set(file.key, (bytes, total) => {
      if (rt.stop) Files.stopDownload(file.key); // dihentikan tepat saat dimulai
      file.bytes = bytes;
      if (total) file.total = total;
      meters.get(job.id)?.add(jobBytes(job));
      emit();
      notify();
    });
    const result = rt.stop
      ? 'stopped'
      : await Files.download(file.key, file.uri, target.tmp, connections);
    if (result === 'done') {
      file.bytes = file.total || file.bytes;
      await finishFile(file);
      file.status = 'done';
    } else if (rt.stop === 'cancel') {
      file.status = 'cancelled';
      await cleanupFile(file);
    } else {
      file.status = 'paused';
    }
  } catch (e) {
    file.status = 'error';
    file.error = e?.message || String(e);
    // Internet putus: dilanjutkan sendiri saat tersambung lagi.
    if (isOffline(file.error)) job.offline = true;
  } finally {
    progress.delete(file.key);
    runtime.delete(file.key);
    settleJob(job);
    persist();
    emit(true);
    notify(true);
    pump();
  }
}

/** Menghentikan file yang sedang berjalan; `runFile` yang menetapkan keadaan akhirnya. */
function stopFile(file, how) {
  const rt = runtime.get(file.key);
  if (!rt) return;
  rt.stop = how;
  Files.stopDownload(file.key);
}

function settleJob(job) {
  const before = job.status;
  const states = job.files.map((f) => f.status);
  if (states.some(isLive)) return;
  if (states.includes('paused')) job.status = 'paused';
  else if (states.includes('cancelled') && job.userCancelled) job.status = 'cancelled';
  else if (states.every((s) => s === 'cancelled')) job.status = 'cancelled';
  else if (states.includes('error')) {
    // Some files failed: "Lanjutkan" tries just those again, the finished ones stay done.
    job.status = 'error';
    job.error = job.files.find((f) => f.error)?.error;
  } else job.status = 'done';
  job.finishedAt = Date.now();
  if (deservesDot(before, job)) markDot('downloads');
}

function pump() {
  // Oldest job first, so what was asked first finishes first.
  for (const job of [...jobs].reverse()) {
    for (const file of job.files) {
      if (file.status !== 'queued') continue;
      const running = [...runtime.values()].map((r) => r.connections);
      const connections = connectionsFor(file.size || file.total, running, isTurbo());
      if (!connections) return;
      runFile(job, file, connections);
    }
  }
}

// ------------------------------------------------------------------------- public API
/**
 * Queues files. `files` are { uri, id, filename, kind: 'video' | 'image', size?, thumb? }.
 */
export async function enqueue({ title, files, thumb }) {
  await initDownloads();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // Hemat data di data seluler: menunggu Wi-Fi.
  const status = isSaving() ? 'waiting' : 'queued';
  const job = {
    id,
    title,
    thumb,
    createdAt: Date.now(),
    status,
    files: files.map((f, i) => ({
      key: `${id}:${i}`,
      uri: f.uri,
      id: f.id,
      filename: f.filename || `file-${i + 1}`,
      kind: f.kind === 'video' ? 'video' : 'image',
      size: f.size || 0,
      total: f.size || 0,
      thumb: f.thumb,
      bytes: 0,
      status,
    })),
  };
  jobs = [job, ...jobs];
  // Ask once for notification permission, so progress can show in the notification shade.
  if (!notifyOn && !(await AsyncStorage.getItem(ASKED_KEY))) {
    await AsyncStorage.setItem(ASKED_KEY, '1');
    notifyOn = await requestNotifications();
  }
  // Folder mode needs no permission here; gallery mode does.
  if (!(await folderAccess())) {
    const perm = await MediaLibrary.requestPermissionsAsync().catch(() => null);
    if (!perm || perm.status !== 'granted') {
      job.status = 'error';
      job.error = 'Izin galeri ditolak';
      job.finishedAt = Date.now();
      markDot('downloads');
      job.files.forEach((f) => {
        f.status = 'error';
        f.error = job.error;
      });
    }
  }
  persist();
  emit(true);
  notify(true);
  pump();
  return job.id;
}

const find = (id) => jobs.find((j) => j.id === id);

export function pauseJob(id) {
  const job = find(id);
  if (!job) return;
  for (const f of job.files) {
    if (f.status === 'queued') f.status = 'paused';
    if (f.status === 'running') stopFile(f, 'pause');
  }
  if (!job.files.some((f) => f.status === 'running')) settleJob(job);
  persist();
  emit(true);
}

export function resumeJob(id) {
  const job = find(id);
  if (!job) return;
  for (const f of job.files) {
    if (['paused', 'error', 'waiting'].includes(f.status)) f.status = 'queued';
  }
  job.status = 'queued';
  job.error = null;
  persist();
  emit(true);
  notify(true);
  pump();
}

export async function cancelJob(id) {
  const job = find(id);
  if (!job) return;
  job.userCancelled = true;
  for (const f of job.files) {
    if (f.status === 'running') stopFile(f, 'cancel');
    else if (!['done', 'cancelled'].includes(f.status)) {
      f.status = 'cancelled';
      await cleanupFile(f);
    }
  }
  if (!job.files.some((f) => f.status === 'running')) settleJob(job);
  persist();
  emit(true);
}

/** Mengulang pekerjaan yang gagal atau dibatalkan; file yang sudah selesai tidak diulang. */
export function retryJob(id) {
  const job = find(id);
  if (!job) return;
  job.userCancelled = false;
  for (const f of job.files) {
    if (f.status !== 'cancelled') continue;
    // Potongannya sudah dihapus saat dibatalkan: mulai dari awal.
    f.state = undefined;
    f.target = undefined;
    f.bytes = 0;
    f.status = 'paused';
  }
  resumeJob(id);
}

export function clearFinished() {
  const gone = jobs.filter((j) => !isKept(j));
  gone.forEach((j) => j.files.filter((f) => f.status === 'error').forEach(cleanupFile));
  jobs = jobs.filter(isKept);
  persist();
  emit(true);
}

export const describeJob = (job) => {
  const bytes = jobBytes(job);
  const total = job.files.reduce((n, f) => n + (f.total || 0), 0);
  const speed = meters.get(job.id)?.speed() || 0;
  const eta = speed > 0 && total > bytes ? formatEta((total - bytes) / speed) : '';
  return { bytes, total, speed, eta, formatBytes, formatSpeed };
};

// Daftar dimuat begitu aplikasi dibuka; yang menunggu Wi-Fi lanjut sendiri saat boleh.
initDownloads().then(releaseWaiting);
try {
  Network.addNetworkStateListener(() => releaseWaiting());
} catch (_) {
  /* tidak tersedia: lanjut lewat tombol "Unduh sekarang" */
}
AppState.addEventListener('change', (state) => {
  if (state === 'active') releaseWaiting();
});
