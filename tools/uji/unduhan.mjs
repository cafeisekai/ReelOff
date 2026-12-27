// Aturan daftar unduhan: menunggu Wi-Fi, titik merah, kelompok, gambar kecil, putar di Lokal.
import assert from 'node:assert/strict';

import * as A from '../../src/features/downloads/antrian.js';

const net = (type) => ({ type });
assert.equal(A.canRelease(true, net('WIFI')), true);
assert.equal(A.canRelease(true, net('CELLULAR')), false);
assert.equal(A.canRelease(true, net('UNKNOWN')), false);
assert.equal(A.canRelease(true, undefined), false);
assert.equal(A.canRelease(true, net('NONE')), false);
assert.equal(A.canRelease(false, net('CELLULAR')), true);
assert.equal(A.canRelease(false, net('NONE')), false);

assert.equal(A.deservesDot('running', { status: 'done' }), true);
assert.equal(A.deservesDot('running', { status: 'error' }), true);
assert.equal(A.deservesDot('done', { status: 'done' }), false);
assert.equal(A.deservesDot('running', { status: 'paused' }), false);
assert.equal(A.deservesDot('running', { status: 'cancelled' }), false);
assert.equal(A.deservesDot('running', { status: 'error', userCancelled: true }), false);

const jobs = ['done', 'waiting', 'running', 'cancelled', 'paused', 'queued', 'error'].map((s) => ({
  id: s,
  status: s,
}));
assert.deepEqual(
  A.groupJobs(jobs).map((g) => [g.title, g.data.map((j) => j.id)]),
  [
    ['Berjalan', ['running']],
    ['Menunggu', ['waiting', 'paused', 'queued']],
    ['Selesai', ['done']],
    ['Gagal', ['cancelled', 'error']],
  ]
);
assert.deepEqual(A.groupJobs([]), []);
for (const j of jobs) assert.ok(A.STATUS_TEXT[j.status]);

assert.equal(A.failureText('Gagal mengunduh (HTTP 503)'), 'Gagal · periksa internet');
assert.equal(A.failureText('Izin galeri ditolak'), 'Gagal · izin galeri ditolak');
assert.equal(A.failureText(undefined), 'Gagal · coba ulangi');

const file = (extra) => ({ id: 'm1', kind: 'video', status: 'done', ...extra });
assert.equal(A.thumbOf({ thumb: 'a', files: [file({ thumb: 'b' })] }), 'a');
assert.equal(A.thumbOf({ files: [file({ thumb: 'b' })] }), 'b');
assert.equal(
  A.thumbOf({ files: [file()] }, () => ({ posterUri: 'p' })),
  'p'
);
assert.equal(
  A.thumbOf({ files: [file()] }, () => null),
  null
);
assert.equal(
  A.thumbOf({ files: [file({ kind: 'image', target: { final: '/a/b #1.jpg' } })] }),
  'file:///a/b%20#1.jpg'
);

const path = '/storage/emulated/0/Download/ReelOFF/Video/Contoh #1.mp4';
const item = A.fileItem(file({ target: { final: path }, total: 9 }));
assert.equal(item.filename, 'Contoh #1.mp4');
assert.equal(item.channelName, 'Video');
assert.equal(item.folderPath, '/storage/emulated/0/Download/ReelOFF/Video');
assert.ok(item.id.startsWith('local-'));
assert.ok(item.uri.includes('Contoh%20%231.mp4'));
assert.equal(item.type, 'video');
assert.equal(A.fileItem(file({ kind: 'image', target: { final: '/a/x.GIF' } })).type, 'gif');

const byUri = { id: 'local-1', uri: `file://${encodeURI(path).replace('#', '%23')}` };
const byName = {
  id: 'local-2',
  uri: 'content://media/2',
  filename: 'Contoh #1.mp4',
  folderPath: '/storage/emulated/0/Download/ReelOFF/Video/',
};
assert.equal(A.findLocal([byName, byUri], path), byUri);
assert.equal(A.findLocal([byName], path), byName);
assert.equal(A.findLocal([{ ...byName, folderPath: '/lain' }], path), null);

// Pembagian sambungan: video besar memakai hampir semuanya, gambar kecil jalan berdampingan.
{
  const {
    connectionsFor: of,
    MAX_CONNECTIONS,
    MAX_FILES,
  } = await import('../../src/features/downloads/downloadPlan.js');
  const MB = 1024 * 1024;
  const fill = (size) => {
    const running = [];
    for (let n = of(size, running); n; n = of(size, running)) running.push(n);
    return running;
  };
  assert.deepEqual(fill(900 * MB), [10, 2]);
  assert.deepEqual(fill(MB), [2, 2, 2, 2, 2, 2]);
  assert.equal(of(900 * MB, [], true), 20);
  for (const size of [0, MB, 5 * MB, 90 * MB]) {
    const running = fill(size);
    assert.ok(running.length <= MAX_FILES && running.reduce((a, b) => a + b) <= MAX_CONNECTIONS);
  }
}

// Hanya gangguan jaringan yang dilanjutkan sendiri.
for (const e of ['Sambungan jaringan terputus', 'Unable to resolve host "archive.org"', 'timeout'])
  assert.equal(A.isOffline(e), true);
for (const e of ['Gagal mengunduh (HTTP 404)', 'Penyimpanan HP penuh', undefined])
  assert.equal(A.isOffline(e), false);
assert.equal(A.failureText('Penyimpanan HP penuh'), 'Gagal · penyimpanan HP penuh');
