// Modul HP yang tidak ada di web: fungsi apa pun mengembalikan izin aktif / nilai kosong.
// Adegan bisa memalsukan izin ditolak dengan window.__izin = false.
const fn = async () => {
  const granted = window.__izin !== false;
  return { granted, canAskAgain: true, status: granted ? 'granted' : 'denied' };
};
module.exports = new Proxy(
  { __esModule: true, addNotificationResponseReceivedListener: () => ({ remove() {} }) },
  {
    get: (o, k) =>
      k in o ? o[k] : /^[A-Z]/.test(String(k)) ? new Proxy({}, { get: () => 0 }) : fn,
  }
);
