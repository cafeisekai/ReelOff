// Alur pembaruan tanpa React Native, diuji dengan Node (tools/uji/alur-pembaruan.mjs).
//
// APK yang sudah diunduh TIDAK dihapus sampai versi barunya terbukti terpasang. Pemindaian Play
// Protect bisa menggagalkan pemasangan atau menutup aplikasi di tengah jalan; setelah itu cukup
// "Pasang lagi". Keadaannya disimpan, jadi berlaku juga setelah aplikasi dibuka ulang.
//
// step: 'none' | 'offer' | 'download' | 'ready' | 'install' | 'failed'

export const KEEP_MS = 7 * 24 * 60 * 60 * 1000; // APK yang tidak jadi dipasang dibuang setelah ini
// File yang memang tidak boleh dipasang: dibuang dan diunduh ulang.
const BAD_FILE = ['SHA256', 'PACKAGE', 'VERSION', 'SIGNATURE', 'UNREADABLE'];

const EMPTY = {
  step: 'none',
  info: null,
  received: 0,
  error: null,
  failures: 0,
  readyAt: 0,
  needsPermission: false,
};
const same = (a, b) => !!a && !!b && a.versionCode === b.versionCode && a.sha256 === b.sha256;
export const apkName = (info) => `ReelOFF-${info.versionCode}.apk`;
const partName = (info) => `${apkName(info)}.bagian`;

/**
 * store: { load(), save(object) }
 * disk: { size(name), remove(name), clear(), rename(from, to),
 *         download({ url, name, offset, onProgress, onTask }) -> status HTTP }
 * installer: { allowed(), check(name, info), install(name, info), openSystem(name), tidy() };
 *            kegagalan dilempar dengan `code`.
 */
export function createFlow({
  currentCode,
  store,
  disk,
  installer,
  now = Date.now,
  onChange = () => {},
}) {
  let state = EMPTY;
  let attempt = 0;
  let task = null;

  const set = async (patch, keep = true) => {
    state = { ...state, ...patch };
    onChange(state);
    if (!keep) return;
    const { step, info, error, failures, readyAt } = state;
    await store.save({ step, info, error, failures, readyAt });
  };
  const reset = (patch) => set({ ...EMPTY, ...patch });

  /** Saat aplikasi dibuka. Membuang semua sisa yang tidak lagi diperlukan. */
  async function start() {
    const saved = (await store.load().catch(() => null)) || {};
    const { info } = saved;
    await installer.tidy();
    if (!info || !(info.versionCode > currentCode)) {
      // Tidak ada pembaruan, atau versinya sudah terpasang.
      await disk.clear();
      return reset();
    }
    let { step } = saved;
    // Aplikasi tertutup di tengah jalan: unduhan bisa dilanjutkan, pemasangan bisa diulang.
    if (step === 'install') step = 'ready';
    if (step === 'ready' || step === 'failed') {
      const old = now() - (saved.readyAt || 0) > KEEP_MS || saved.readyAt > now();
      if (!old && (await disk.size(apkName(info))) === info.size) {
        return reset({ ...saved, step, received: info.size });
      }
      await disk.clear();
    }
    return reset({ step: 'offer', info, received: await disk.size(partName(info)) });
  }

  /** Ada versi baru. Versi yang sama meneruskan keadaannya; yang berbeda membuang file lama. */
  async function offer(info) {
    if (state.step === 'download' || state.step === 'install') return;
    if (same(info, state.info)) await set({ info });
    else {
      await disk.clear();
      await reset({ step: 'offer', info });
    }
  }

  /** Mengunduh atau melanjutkan, memeriksa, lalu langsung memasang. */
  async function download() {
    const { info, step } = state;
    if (step !== 'offer') return;
    const part = partName(info);
    const mine = { stopped: false };
    task = mine;
    await set({ step: 'download', error: null, received: await disk.size(part) });
    try {
      if ((await disk.size(part)) > info.size) await disk.remove(part);
      const offset = await disk.size(part);
      if (offset < info.size) {
        const status = await disk.download({
          url: info.apk,
          name: part,
          offset,
          onProgress: (received) => task === mine && set({ received }, false),
          onTask: (t) => {
            mine.cancel = t.cancel;
            if (mine.stopped) t.cancel();
          },
        });
        if (!mine.stopped && status !== (offset ? 206 : 200)) {
          // Halaman galat atau file utuh yang tersambung ke potongan lama.
          await disk.remove(part);
          throw Object.assign(new Error(`HTTP ${status}`), { code: 'DOWNLOAD' });
        }
      }
      if (mine.stopped) throw new Error('dijeda');
      if ((await disk.size(part)) !== info.size) throw new Error('belum utuh');
      await installer.check(part, info);
      await disk.rename(part, apkName(info));
    } catch (e) {
      const bad = BAD_FILE.includes(e?.code);
      if (bad) await disk.remove(part);
      await set({
        step: 'offer',
        error: mine.stopped ? null : bad ? e.code : 'DOWNLOAD',
        received: await disk.size(part),
      });
      return;
    } finally {
      if (task === mine) task = null;
    }
    await set({ step: 'ready', received: info.size, readyAt: now(), failures: 0, error: null });
    await install();
  }

  /** Bagian yang sudah terunduh disimpan. */
  function pause() {
    if (!task) return;
    task.stopped = true;
    task.cancel?.();
  }

  const installable = () => ['ready', 'failed', 'install'].includes(state.step);

  async function hasFile() {
    if (!installable()) return false;
    if ((await disk.size(apkName(state.info))) === state.info.size) return true;
    await reset({ step: 'offer', info: state.info, error: 'MISSING' });
    return false;
  }

  /** Memasang file yang tersimpan; tidak pernah mengunduh. Boleh diulang selama menunggu. */
  async function install() {
    if (!(await hasFile())) return;
    if (!installer.allowed()) return set({ needsPermission: true });
    const { info } = state;
    const mine = ++attempt;
    await set({ step: 'install', error: null, needsPermission: false });
    let code = null;
    try {
      await installer.install(apkName(info), info);
    } catch (e) {
      code = e?.code || 'FAILED';
    }
    if (mine !== attempt || state.step !== 'install') return; // sudah ada percobaan yang lebih baru
    if (code === null) return; // aplikasi segera ditutup sistem; start() yang membereskan
    if (BAD_FILE.includes(code)) {
      await disk.clear();
      await reset({ step: 'offer', info, error: code });
    } else await set({ step: 'failed', error: code, failures: state.failures + 1 });
  }

  /** Kembali dari layar izin sistem. */
  async function resume() {
    if (state.needsPermission && installer.allowed()) await install();
  }

  /** Cadangan setelah dua kali gagal: pemasang bawaan sistem. */
  async function openSystem() {
    if (!(await hasFile())) return;
    try {
      await installer.openSystem(apkName(state.info));
    } catch (_) {
      await set({ error: 'NO_INSTALLER' });
    }
  }

  const dismiss = () => set({ needsPermission: false }, false);

  return {
    get state() {
      return state;
    },
    start,
    offer,
    download,
    pause,
    install,
    resume,
    openSystem,
    dismiss,
  };
}
