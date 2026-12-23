/* global AbortController */
// The download manager: a queue of downloads that keeps going while the screen is closed,
// shows its progress in the app and in a notification, and saves into the user's folder
// (Video and Gambar inside it) or, without folder access, into the gallery.
//
// How a file is fetched (blocks, several connections, retries) is in downloadEngine.js; this
// file connects it to the phone: files, notifications, the list of downloads on screen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File } from 'expo-file-system';
import * as Legacy from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';

import { downloadFile } from './downloadEngine';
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

const STORE_KEY = '@reeloff_downloads_v1';
const CHANNEL = 'downloads';
const PROGRESS_ID = 'reeloff-downloads';
const MAX_FILES = 3; // files downloading at the same time
const KEEP_FINISHED = 20;
const ASKED_KEY = '@reeloff_notifications_asked';

let jobs = []; // newest first
let loaded = false;
let urlRefresher = null;
let notifyOn = false;
let channelReady = false;
const listeners = new Set();
const runtime = new Map(); // file key -> { control, stop }
const meters = new Map(); // job id -> SpeedMeter
let snapshot = { jobs, active: false, fraction: 0, speed: 0, running: 0 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileUri = (path) => (path.startsWith('file://') ? path : `file://${path}`);
const isLive = (s) => s === 'queued' || s === 'running';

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
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const keep = [];
    let finished = 0;
    for (const job of jobs) {
      if (!isLive(job.status) && job.status !== 'paused' && ++finished > KEEP_FINISHED) continue;
      keep.push(job);
    }
    try {
      await AsyncStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (_) {
      /* the list is a convenience */
    }
  }, 1500);
}

/** Loads the list saved last time; what was running is shown as paused (the app was closed). */
export async function initDownloads() {
  if (loaded) return;
  loaded = true;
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

/** Gives the manager a way to get a new link for a file whose link has expired. */
export function setUrlRefresher(fn) {
  urlRefresher = fn;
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
  if (!notifyOn) return;
  const now = Date.now();
  if (!force && now - lastNotify < 1000) return;
  lastNotify = now;
  await ensureChannel();
  try {
    const live = jobs.filter((j) => isLive(j.status));
    if (live.length) {
      wasActive = true;
      const files = live.reduce((n, j) => n + j.files.length, 0);
      const done = live.reduce((n, j) => n + j.files.filter((f) => f.status === 'done').length, 0);
      const pct = Math.floor(snapshot.fraction * 100);
      const speed = formatSpeed(snapshot.speed);
      await Notifications.scheduleNotificationAsync({
        identifier: PROGRESS_ID,
        content: {
          title: `Mengunduh ${done}/${files} file · ${pct}%`,
          body: [live[0].title, speed].filter(Boolean).join(' · '),
          sticky: true,
          priority: Notifications.AndroidNotificationPriority.LOW,
        },
        trigger: { channelId: CHANNEL },
      });
    } else if (wasActive) {
      wasActive = false;
      await Notifications.dismissNotificationAsync(PROGRESS_ID);
      const last = jobs[0];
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

function pickName(dir, filename) {
  let taken = takenNames.get(dir);
  if (!taken) {
    taken = new Set();
    try {
      for (const entry of new Directory(fileUri(dir)).list()) taken.add(entry.name);
    } catch (_) {
      /* the folder does not exist yet */
    }
    takenNames.set(dir, taken);
  }
  const name = uniqueName(safeName(filename), taken);
  taken.add(name);
  return name;
}

/** Folder mode (with access) or gallery mode (without); decided per file when it starts. */
async function resolveTarget(file) {
  if (file.target) return file.target; // kept on resume: same name, same place
  const root = await loadRoot();
  if (await folderAccess(root)) {
    const dir = `${root}/${subfolderFor(file.kind)}`;
    await ensureDirPath(dir);
    const name = pickName(dir, file.filename);
    file.target = {
      mode: 'folder',
      dir,
      name,
      final: `${dir}/${name}`,
      tmp: `${dir}/${name}.part`,
    };
  } else {
    const base = `${cacheDir()}/${file.key.replace(/[^\w-]/g, '_')}`;
    const ext = (file.filename.match(/\.[A-Za-z0-9]{2,5}$/) || [''])[0];
    // Galeri memakai nama file sementara apa adanya, jadi beri nama aslinya.
    const name = safeName(file.filename);
    const full = name.toLowerCase().endsWith(ext.toLowerCase()) ? name : `${name}${ext}`;
    file.target = { mode: 'gallery', name, tmp: `${base}/${encodeURIComponent(full)}` };
  }
  return file.target;
}

const partDir = (file) => `${cacheDir()}/${file.key.replace(/[^\w-]/g, '_')}`;

async function cleanupFile(file) {
  await Legacy.deleteAsync(fileUri(partDir(file)), { idempotent: true }).catch(() => {});
  if (file.target?.tmp) {
    await Legacy.deleteAsync(fileUri(file.target.tmp), { idempotent: true }).catch(() => {});
  }
}

// ------------------------------------------------------------------------- one file
async function probe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-0' }, signal: controller.signal });
    const range = res.headers.get('content-range');
    const total = Number((range || '').split('/')[1]) || 0;
    if (res.status === 206 && total) return { total, ranges: true };
    return { total: Number(res.headers.get('content-length')) || 0, ranges: false };
  } finally {
    clearTimeout(timer);
    controller.abort(); // only the headers were wanted: do not let the body come
  }
}

async function request({ url, headers, path, onBytes, onStart }) {
  await Legacy.deleteAsync(fileUri(path), { idempotent: true }).catch(() => {});
  const task = Legacy.createDownloadResumable(url, fileUri(path), { headers }, (p) =>
    onBytes(p.totalBytesWritten)
  );
  const off = onStart(() => {
    // Cancelling makes downloadAsync() resolve with nothing, so the caller sees "aborted".
    Promise.resolve()
      .then(() => task.cancelAsync())
      .catch(() => {});
  });
  try {
    const res = await task.downloadAsync();
    if (!res) return { status: 0, aborted: true };
    return { status: res.status };
  } finally {
    off();
  }
}

async function assemble(file, parts) {
  const out = new File(fileUri(file.target.tmp));
  if (out.exists) out.delete();
  out.create();
  const handle = out.open();
  try {
    for (const part of parts) handle.writeBytes(await new File(fileUri(part)).bytes());
  } finally {
    handle.close();
  }
}

async function finishFile(file) {
  const t = file.target;
  if (t.mode === 'folder') {
    new File(fileUri(t.tmp)).move(new File(fileUri(t.final)));
  } else {
    await MediaLibrary.saveToLibraryAsync(fileUri(t.tmp));
    await Legacy.deleteAsync(fileUri(t.tmp), { idempotent: true }).catch(() => {});
  }
  await Legacy.deleteAsync(fileUri(partDir(file)), { idempotent: true }).catch(() => {});
}

function jobBytes(job) {
  return job.files.reduce((n, f) => n + (f.bytes || 0), 0);
}

async function runFile(job, file) {
  file.status = 'running';
  file.error = null;
  job.status = 'running';
  job.error = null;
  if (!meters.has(job.id)) meters.set(job.id, new SpeedMeter());
  const rt = { control: {}, stop: null };
  runtime.set(file.key, rt);
  emit(true);
  try {
    const target = await resolveTarget(file);
    await ensureDirPath(partDir(file));
    const deps = {
      probe,
      fetchBlock: ({ url, block, part, onBytes, onStart }) =>
        request({
          url,
          headers: { Range: `bytes=${block.start}-${block.end}` },
          path: part,
          onBytes,
          onStart,
        }).then(async (res) => {
          // A server that ignores Range sends the whole file with 200: not a usable block.
          if (res.status === 200 && block.start > 0) return { status: 0 };
          if (res.status !== 206 && res.status !== 200) {
            await Legacy.deleteAsync(fileUri(part), { idempotent: true }).catch(() => {});
          }
          return res;
        }),
      fetchWhole: ({ url, onBytes, onStart }) =>
        request({ url, headers: {}, path: target.tmp, onBytes, onStart }),
      assemble: (parts) => assemble(file, parts),
      partPath: (i) => `${partDir(file)}/p${i}`,
      refreshUrl: async () => {
        const next = urlRefresher ? await urlRefresher(file).catch(() => null) : null;
        if (next) file.uri = next;
        return next;
      },
      saveState: (state) => {
        file.state = state;
        persist();
      },
      shouldStop: () => rt.stop,
      onProgress: (bytes, total) => {
        file.bytes = bytes;
        if (total) file.total = total;
        const meter = meters.get(job.id);
        meter?.add(jobBytes(job));
        emit();
        notify();
      },
      sleep,
    };
    const result = await downloadFile(
      {
        url: file.uri,
        size: file.size,
        state: file.state,
        control: rt.control,
        connections: connectionsFor(file.size || file.state?.total),
      },
      deps
    );
    if (result.status === 'done') {
      await finishFile(file);
      file.status = 'done';
      file.bytes = file.total || file.bytes;
    } else if (result.status === 'paused') {
      file.status = 'paused';
    } else {
      file.status = 'cancelled';
      await cleanupFile(file);
    }
  } catch (e) {
    file.status = 'error';
    file.error = e?.message || String(e);
  } finally {
    runtime.delete(file.key);
    settleJob(job);
    persist();
    emit(true);
    notify(true);
    pump();
  }
}

function settleJob(job) {
  const states = job.files.map((f) => f.status);
  if (states.some(isLive)) return;
  if (states.includes('paused')) job.status = 'paused';
  else if (states.every((s) => s === 'cancelled')) job.status = 'cancelled';
  else if (states.includes('error')) {
    // Some files failed: "Lanjutkan" tries just those again, the finished ones stay done.
    job.status = 'error';
    job.error = job.files.find((f) => f.error)?.error;
  } else job.status = 'done';
  job.finishedAt = Date.now();
}

function pump() {
  let running = 0;
  for (const job of jobs) for (const f of job.files) if (f.status === 'running') running += 1;
  // Oldest job first, so what was asked first finishes first.
  for (const job of [...jobs].reverse()) {
    for (const file of job.files) {
      if (running >= MAX_FILES) return;
      if (file.status === 'queued') {
        running += 1;
        runFile(job, file);
      }
    }
  }
}

// ------------------------------------------------------------------------- public API
/**
 * Queues files. `files` are { uri, id, filename, kind: 'video' | 'image', size?, ref? }; `ref`
 * says where the file came from, so a new link can be fetched when the old one expires.
 */
export async function enqueue({ title, files }) {
  await initDownloads();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const job = {
    id,
    title,
    createdAt: Date.now(),
    status: 'queued',
    files: files.map((f, i) => ({
      key: `${id}:${i}`,
      uri: f.uri,
      id: f.id,
      filename: f.filename || `file-${i + 1}`,
      kind: f.kind === 'video' ? 'video' : 'image',
      size: f.size || 0,
      total: f.size || 0,
      bytes: 0,
      ref: f.ref || null,
      status: 'queued',
    })),
  };
  jobs = [job, ...jobs];
  // Ask once for notification permission, so progress can show in the notification shade.
  if (!notifyOn && !(await AsyncStorage.getItem(ASKED_KEY))) {
    await AsyncStorage.setItem(ASKED_KEY, '1');
    notifyOn = await requestNotifications();
  }
  // Folder mode needs no permission here; gallery mode does.
  const root = await loadRoot();
  if (!(await folderAccess(root))) {
    const perm = await MediaLibrary.requestPermissionsAsync().catch(() => null);
    if (!perm || perm.status !== 'granted') {
      job.status = 'error';
      job.error = 'Izin galeri ditolak';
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
    const rt = runtime.get(f.key);
    if (f.status === 'running' && rt) {
      rt.stop = 'pause';
      rt.control.abort?.();
    }
  }
  if (!job.files.some((f) => f.status === 'running')) settleJob(job);
  persist();
  emit(true);
}

export function resumeJob(id) {
  const job = find(id);
  if (!job) return;
  for (const f of job.files) if (f.status === 'paused' || f.status === 'error') f.status = 'queued';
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
  for (const f of job.files) {
    const rt = runtime.get(f.key);
    if (f.status === 'running' && rt) {
      rt.stop = 'cancel';
      rt.control.abort?.();
    } else if (!['done', 'cancelled'].includes(f.status)) {
      f.status = 'cancelled';
      await cleanupFile(f);
    }
  }
  if (!job.files.some((f) => f.status === 'running')) settleJob(job);
  persist();
  emit(true);
}

export function clearFinished() {
  jobs = jobs.filter((j) => isLive(j.status) || j.status === 'paused');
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
