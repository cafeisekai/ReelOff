// expo-file-system/legacy tiruan: kosong.js, ditambah file di memori untuk pembaruan.
const kosong = require('./kosong');

const files = (window.__apk = window.__apk || {});
const tiruan = {
  documentDirectory: 'file:///document/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async (uri) => ({ exists: uri in files, size: files[uri] }),
  makeDirectoryAsync: async () => {},
  deleteAsync: async (uri) => {
    for (const k of Object.keys(files)) if (k.startsWith(uri)) delete files[k];
  },
  moveAsync: async ({ from, to }) => {
    files[to] = files[from];
    delete files[from];
  },
  createDownloadResumable: (url, uri, _, onProgress) => {
    // Unduhan media tidak pernah selesai di sini, seperti sebelumnya.
    if (!uri.includes('/pembaruan/')) return kosong.createDownloadResumable(url, uri);
    const run = async () => {
      window.__unduh = (window.__unduh || 0) + 1;
      files[uri] = window.__ukuranApk;
      onProgress({ totalBytesWritten: files[uri] });
      return { status: 200 };
    };
    return { downloadAsync: run, resumeAsync: run, cancelAsync: async () => {} };
  },
};
module.exports = new Proxy(kosong, { get: (o, k) => (k in tiruan ? tiruan[k] : o[k]) });
