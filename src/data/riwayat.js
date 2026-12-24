// Riwayat tontonan sebagai fungsi murni, diuji dengan Node (tools/uji/pustaka.mjs).
// Tiap catatan sama ringkasnya dengan catatan koleksi; `savedAt` = waktu terakhir ditonton.

import { snapshot } from './collections.js';
import { shortDate } from './items.js';

export const HISTORY_KEY = '@reeloff_history_v1';
export const MAX_HISTORY = 500;

/** Membaca isi penyimpanan; yang kosong atau rusak menjadi daftar kosong. */
export function parseHistory(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter((r) => r && typeof r.key === 'string').slice(0, MAX_HISTORY)
      : [];
  } catch (_) {
    return [];
  }
}

/** Terbaru di depan; media yang ditonton lagi pindah ke depan. */
export function addHistory(list, item, now = Date.now()) {
  if (!item?.id) return list;
  return [snapshot(item, now), ...list.filter((r) => r.key !== item.id)].slice(0, MAX_HISTORY);
}

export const removeHistory = (list, key) => list.filter((r) => r.key !== key);

const dayOf = (ms) => new Date(ms).toDateString();

export function dayTitle(ms, now = Date.now()) {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayOf(ms) === dayOf(now)) return 'Hari ini';
  if (dayOf(ms) === yesterday.toDateString()) return 'Kemarin';
  return shortDate(ms, now);
}

/** Daftar (sudah berurutan) menjadi [{ title, data }] per hari, untuk SectionList. */
export function groupByDay(list, now = Date.now()) {
  const out = [];
  let last;
  for (const r of list) {
    const day = dayOf(r.savedAt);
    if (day !== last) out.push({ title: dayTitle(r.savedAt, now), data: [] });
    out[out.length - 1].data.push(r);
    last = day;
  }
  return out;
}

/** "14.05" */
export function timeOfDay(ms) {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join('.');
}
