// Sumber Lokal: pencocokan folder dan pemetaan baris MediaStore.
import assert from 'node:assert/strict';

import {
  cleanFolders,
  effectiveFolders,
  folderItems,
  folderLabel,
  isInside,
  localIdsIn,
  rowToItem,
  signature,
} from '../../src/features/local/localItems.js';

assert.ok(isInside('/A/B', '/A/B'));
assert.ok(isInside('/A/B/C', '/A/B/'));
assert.ok(!isInside('/A/BC', '/A/B'));
assert.ok(!isInside('/A', '/A/B'));
assert.ok(isInside('/sdcard/Movies', '/storage/emulated/0/Movies'));
assert.ok(isInside('/a/b/c', '/A/B')); // penyimpanan bersama tidak membedakan huruf

assert.deepEqual(cleanFolders(['/A/B/', '/A/B', '/A/B/C', '/A/BC', 'x']), ['/A/B', '/A/BC']);
assert.deepEqual(effectiveFolders(null, '/s/Download/ReelOFF'), ['/s/Download/ReelOFF']);
assert.deepEqual(effectiveFolders([], '/s/Download/ReelOFF'), []);
assert.equal(folderLabel('/storage/emulated/0/Download/ReelOFF'), 'Internal/Download/ReelOFF');
assert.equal(folderLabel('/storage/1A2B-3C4D/Film'), 'Kartu SD/Film');

const row = {
  id: '7',
  uri: 'content://media/external/video/media/7',
  name: 'klip.mp4',
  folder: '/storage/emulated/0/Download/ReelOFF/Video',
  size: 10,
  width: 720,
  height: 1280,
  duration: 12.5,
  date: 1000,
  mime: 'video/mp4',
};
const item = rowToItem(row);
assert.equal(item.id, 'local-7');
assert.equal(item.source, 'local');
assert.equal(item.kind, 'video');
assert.equal(item.type, 'video');
assert.equal(item.channelName, 'Video');
assert.equal(item.posterUri, row.uri);
assert.equal(item.filePath, `${row.folder}/klip.mp4`);
assert.equal(item.duration, 12.5);
assert.deepEqual([item.labels, item.creators], [[], []]);
assert.equal(rowToItem({ ...row, mime: 'image/gif', name: 'a.gif' }).type, 'gif');
assert.equal(rowToItem({ ...row, mime: 'image/jpeg', name: 'a.jpg' }).kind, 'image');

const items = [
  rowToItem(row),
  rowToItem({ ...row, id: '8', date: 2000, folder: '/storage/emulated/0/Download/ReelOFF' }),
  rowToItem({ ...row, id: '9', folder: '/storage/emulated/0/Download/ReelOFF lama' }),
];
assert.deepEqual(
  folderItems(items, '/storage/emulated/0/Download/ReelOFF').map((i) => i.id),
  ['local-8', 'local-7']
);
assert.deepEqual(localIdsIn([{ keys: ['local-1', 'abc'] }, { keys: ['local-1', 'local-2'] }]), [
  'local-1',
  'local-2',
]);
assert.notEqual(signature(items), signature(items.slice(1)));
