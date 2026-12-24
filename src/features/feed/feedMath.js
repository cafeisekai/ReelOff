// Hitungan tata letak dan pilihan di feed. Fungsi murni, diuji di tools/uji/feed.mjs.

/** Letak video di halaman pada rasio Asli (seluruh gambar terlihat, di tengah). */
export function videoRect(pageW, pageH, videoW, videoH) {
  if (!(pageW > 0 && pageH > 0 && videoW > 0 && videoH > 0)) return null;
  const scale = Math.min(pageW / videoW, pageH / videoH);
  const width = videoW * scale;
  const height = videoH * scale;
  return { left: (pageW - width) / 2, top: (pageH - height) / 2, width, height };
}

/**
 * Jarak chip "Layar penuh" dari atas halaman: 12 di bawah tepi video, dinaikkan sampai tepat di
 * atas keterangan bila bertabrakan. null = bukan video mendatar.
 */
export function chipTop({ pageW, pageH, videoW, videoH, captionTop, chipHeight, gap = 12 }) {
  if (!(videoW > videoH)) return null;
  const rect = videoRect(pageW, pageH, videoW, videoH);
  if (!rect) return null;
  const below = rect.top + rect.height + gap;
  const limit = (captionTop ?? pageH) - chipHeight;
  return Math.max(0, Math.min(below, limit));
}

/**
 * Berapa tagar utuh yang muat di satu baris. Bila tidak semua muat, disisakan tempat untuk
 * "… lainnya". Paling sedikit 1 (yang pertama boleh terpotong).
 */
export function fitTags(widths, available, moreWidth, gap) {
  const total = widths.reduce((n, w) => n + w, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= available) return widths.length;
  let used = 0;
  let count = 0;
  for (const w of widths) {
    const next = used + (count ? gap : 0) + w;
    if (next + gap + moreWidth > available) break;
    used = next;
    count += 1;
  }
  return Math.max(1, count);
}

/** Kreator urut abjad; yang pertama tampil di tombol kanan. */
export const sortCreators = (creators) =>
  [...(creators || [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

/** Ketukan foto kreator: ke mana harus pergi. */
export function creatorTarget(item) {
  if (item.source === 'local') {
    return { screen: 'localFolder', params: { path: item.folderPath, name: item.channelName } };
  }
  const creators = sortCreators(item.creators);
  if (creators.length > 1) return { choose: creators };
  return { screen: 'creator', params: { id: creators[0]?.id ?? null } };
}

/** Posisi (detik) dari titik sentuh di garis seek selebar `width` dengan jarak tepi `inset`. */
export function seekTarget(x, width, inset, duration) {
  const usable = width - inset * 2;
  if (!(usable > 0) || !(duration > 0)) return 0;
  const fraction = Math.max(0, Math.min((x - inset) / usable, 1));
  return fraction * duration;
}
