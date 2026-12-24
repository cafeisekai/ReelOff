import { Share } from 'react-native';

import Files from '../../data/files';
import { toast } from '../../ui/toast';
import { enqueue } from '../downloads/downloadManager';

/** Media lokal dikirim filenya; media ReelOFF dikirim tautannya. */
export async function shareMedia(item) {
  if (item.source !== 'local') {
    const message = `${item.filename}\n${item.originalUri || item.uri}`;
    return Share.share({ message }).catch(() => {});
  }
  try {
    await Files.share(item.uri, item.mime || null);
  } catch (_) {
    toast('Tidak bisa membagikan file ini');
  }
  return undefined;
}

// What the download manager needs to know about a file.
const fileOf = (m, asset) => ({
  uri: m.originalUri || m.uri,
  id: m.id,
  filename: m.filename,
  kind: asset.kind === 'video' ? 'video' : 'image',
  size: m.size,
  thumb: m.thumbUri || asset.thumbUri,
});

// Hands the files to the download manager; progress shows in the top bar and notification.
function startDownload(files, title) {
  enqueue({ title, files, thumb: files[0]?.thumb }).catch(() =>
    toast('Gagal memulai unduhan', true)
  );
  toast(files.length > 1 ? `${files.length} file masuk antrean unduhan` : 'Unduhan dimulai');
}

/**
 * Unduh media. Album atau video ber-part mengembalikan pilihan
 * { message, options: [{ text, run }] }; selain itu unduhan langsung dimulai dan hasilnya null.
 */
export async function downloadMedia(asset, slide, getParts) {
  if (!asset.uri && !asset.images?.length) {
    toast('Belum siap, coba sebentar lagi');
    return null;
  }
  const self = fileOf(asset, asset);
  const name = asset.filename || 'Unduhan';

  // An album of pictures: this slide, or all of them.
  const images = asset.images;
  if (images?.length > 1) {
    const at = Math.min(Math.max(slide, 0), images.length - 1);
    return {
      message: `Slide ${at + 1} dari ${images.length}`,
      options: [
        {
          text: `Slide ini (${at + 1}/${images.length})`,
          run: () => startDownload([fileOf(images[at], asset)], images[at].filename || name),
        },
        {
          text: `Seluruh album (${images.length} gambar)`,
          run: () =>
            startDownload(
              images.map((im) => fileOf(im, asset)),
              `Album · ${images.length} gambar`
            ),
        },
      ],
    };
  }

  // A video that is a part of a series: this part, or every part.
  if (asset.kind === 'video' && asset.partStrong && getParts) {
    let parts = [];
    try {
      parts = await getParts(asset);
    } catch (_) {
      parts = [];
    }
    if (parts.length > 1) {
      return {
        message: `Video ini terdiri dari ${parts.length} part. Mengunduh semuanya bisa memakan banyak kuota dan ruang.`,
        options: [
          {
            text: `Semua part (${parts.length})`,
            run: () =>
              startDownload(
                parts.map((p) => fileOf(p, p)),
                `Video · ${parts.length} part`
              ),
          },
          { text: 'Part ini saja', run: () => startDownload([self], name) },
        ],
      };
    }
  }

  startDownload([self], name);
  return null;
}
