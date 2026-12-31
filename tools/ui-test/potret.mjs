// Membuka hasil `expo export -p web` dengan Playwright dan menjalankan adegan.
// Adegan: tools/ui-test/adegan/<nama>.mjs dengan
//   export default async ({ open, shot }) => {
//     const page = await open({ theme: 'dark', first: 'm001', storage: {}, files: '({…})', network });
//     await shot(page, 'nama-potret');
//   }
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

import { syncPage } from './data.mjs';

const require = createRequire(import.meta.url);
const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
const { chromium } = require(require.resolve('playwright', { paths: [globalRoot, process.cwd()] }));
const BUILD = process.env.UI_BUILD;
const OUT = process.env.UI_OUT;
const here = new URL('.', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// Gambar dan video tiruan dibuat dengan ffmpeg.
const media = path.join(BUILD, 'media');
mkdirSync(media, { recursive: true });
const make = (file, args) => {
  const f = path.join(media, file);
  if (!existsSync(f)) execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, f]);
  return readFileSync(f);
};
const still = (w, h, i) =>
  make(`p${w}x${h}-${i}.jpg`, [
    '-f',
    'lavfi',
    '-i',
    `gradients=s=${w}x${h}:c0=0x${['2b5876', 'ff7e5f', '11998e', '654ea3', 'cb356b', 'f7971e'][i]}:c1=0x${['4e4376', 'feb47b', '38ef7d', 'eaafc8', 'bd3f32', 'ffd200'][i]}:x0=0:y0=0:x1=${w}:y1=${h}:d=1`,
    '-frames:v',
    '1',
  ]);
const cutout = () =>
  make('potongan.png', [
    '-f',
    'lavfi',
    '-i',
    "color=c=0xcb356b:s=600x600,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(hypot(X-300,Y-300),240),255,0)'",
    '-frames:v',
    '1',
  ]);
const clip = (w, h) =>
  make(`v${w}x${h}.webm`, [
    '-f',
    'lavfi',
    '-i',
    `testsrc2=s=${w}x${h}:r=12:d=41`,
    '-c:v',
    'libvpx',
    '-b:v',
    '200k',
    '-deadline',
    'realtime',
    '-cpu-used',
    '8',
  ]);

const TYPES = {
  html: 'text/html',
  js: 'text/javascript',
  ttf: 'font/ttf',
  png: 'image/png',
  json: 'application/json',
};
const server = http
  .createServer((req, res) => {
    const p = path.join(BUILD, 'dist', decodeURIComponent(req.url.split('?')[0]));
    const f = existsSync(p) && !p.endsWith('/') ? p : path.join(BUILD, 'dist/index.html');
    res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' });
    res.end(readFileSync(f));
  })
  .listen(0);
const browser = await chromium.launch();
const byId = Object.fromEntries(
  syncPage.items.filter((i) => i.t === 'media').map((m) => [m.id, m])
);
const errors = [];

// react-native-web memberi setiap View z-index 0, sehingga lapisan tidak pernah saling menembus.
// Di Android lapisan tanpa zIndex dilebur dan isinya bisa naik ke depan. Ditiru di sini.
const likeAndroid = () => {
  let changed = 0;
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      const own = rule.selectorText ? [rule] : [...(rule.cssRules || [])];
      for (const r of own) {
        if (/^\.css-/.test(r.selectorText) && r.style.zIndex === '0') {
          r.style.zIndex = 'auto';
          changed += 1;
        }
      }
    }
  }
  if (!changed) throw new Error('Aturan z-index bawaan tidak ditemukan');
};

/**
 * first: id media yang tampil pertama di feed (selain itu urutannya tetap seperti data).
 * storage: isi AsyncStorage. files: kode JS untuk window.__files (modul Android tiruan).
 * server({ path, key }): jawaban /v1/sync dan /v1/viewer sebagai { status, json }, 'putus' untuk
 * sambungan yang gagal, atau undefined untuk jawaban biasa. page.withKey = alamat yang menerima kunci.
 */
async function open({
  theme = 'dark',
  first,
  storage = {},
  files,
  network,
  sync = syncPage,
  init,
  server: reply,
} = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 896 },
    deviceScaleFactor: 2,
    colorScheme: theme,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    // Chrome membatalkan play() saat sumber video diganti; pemutar Android tidak begitu.
    if (/play\(\) request was interrupted/.test(e.message)) return;
    errors.push(`${e.name}: ${e.message}`);
  });
  await page.addInitScript(
    ({ storage, files, network, init }) => {
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      if (files) window.__files = (0, eval)(files);
      window.__jaringan = network;
      if (init) (0, eval)(init);
      Math.random = () => 0.999999; // tanpa pengacakan
    },
    { storage, files, network, init }
  );
  const all = sync.items;
  const at = first ? all.findIndex((i) => i.id === first) : -1;
  const items = at < 0 ? all : [all[at], ...all.filter((_, i) => i !== at)];
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, cache-control, range, *',
  };
  page.syncCount = 0;
  page.withKey = [];
  page.asked = [];
  page.on('request', (r) => {
    const { authorization } = r.headers();
    const { origin, pathname } = new URL(r.url());
    page.asked.push(origin + pathname);
    if (authorization) page.withKey.push([origin + pathname, authorization]);
  });
  // true bila adegan sudah menjawab permintaan ini.
  const answered = async (r) => {
    if (r.request().method() === 'OPTIONS') return false;
    const [, key] = /^Bearer (.+)$/.exec(r.request().headers().authorization || '') || [];
    const out = await reply?.({ path: new URL(r.request().url()).pathname, key });
    if (!out) return false;
    await (out === 'putus'
      ? r.abort('internetdisconnected')
      : r.fulfill({ status: out.status, headers: cors, json: out.json }));
    return true;
  };
  // Bawaannya server lama: belum mengenal kunci.
  await page.route('**/v1/viewer', async (r) => {
    if (await answered(r)) return;
    await r.fulfill({
      status: r.request().method() === 'OPTIONS' ? 204 : 404,
      headers: cors,
    });
  });
  await page.route('**/v1/sync**', async (r) => {
    if (r.request().method() !== 'OPTIONS') page.syncCount += 1;
    if (await answered(r)) return undefined;
    return r.fulfill({ headers: cors, json: { ...sync, items } });
  });
  await page.route('**/v1/avatar/**', (r) =>
    r.fulfill({
      headers: cors,
      contentType: 'image/jpeg',
      body: still(256, 256, r.request().url().includes('/5/') ? 0 : 4),
    })
  );
  // Foto pemeran: foto2 transparan (bentuk bulat di tengah), yang lain foto biasa.
  page.photos = [];
  await page.route('**/v1/photo/**', (r) => {
    const [id, size] = r.request().url().split('/').slice(-2);
    page.photos.push(`${id}/${size}`);
    const body =
      id === 'foto2'
        ? cutout()
        : ['foto3', 'foto4'].includes(id)
          ? still(960, 640, 5)
          : still(640, 960, 1);
    return r.fulfill({
      headers: cors,
      contentType: id === 'foto2' ? 'image/png' : 'image/jpeg',
      body,
    });
  });
  await page.route('https://archive.org/**', (r) => {
    const f = r.request().url().split('/').pop();
    const id = f.replace(/(_[pt])?\.[a-z0-9]+$/, '');
    const m = byId[id] || { width: 600, height: 600 };
    const tall = m.height > m.width;
    if (/\.mp4$/.test(f)) {
      const body = tall ? clip(360, 640) : clip(640, 360);
      const range = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      const a = range ? Number(range[1]) : 0;
      const b = range && range[2] ? Number(range[2]) : body.length - 1;
      return r.fulfill({
        status: range ? 206 : 200,
        contentType: 'video/webm',
        body: body.subarray(a, b + 1),
        headers: {
          ...cors,
          'accept-ranges': 'bytes',
          'content-range': `bytes ${a}-${b}/${body.length}`,
        },
      });
    }
    const i = Number(id.replace(/\D/g, '')) % 6;
    return r.fulfill({
      headers: cors,
      contentType: 'image/jpeg',
      body:
        m.width === m.height ? still(600, 600, i) : tall ? still(540, 960, i) : still(960, 540, i),
    });
  });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.getByText('Beranda').waitFor({ timeout: 20000 });
  await page.evaluate(likeAndroid);
  await page.waitForTimeout(1200);
  return page;
}
const shot = async (page, name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 85 });
  console.log(`potret  ${name}`);
};

let names = process.argv.slice(2);
if (!names.length)
  names = readdirSync(path.join(here, 'adegan'))
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => f.slice(0, -4));
let gagal = 0;
for (const name of names) {
  errors.length = 0;
  try {
    await (await import(path.join(here, 'adegan', `${name}.mjs`))).default({ open, shot, browser });
    if (errors.length) throw new Error(`Galat di halaman:\n${[...new Set(errors)].join('\n')}`);
    console.log(`LULUS   ${name}`);
  } catch (e) {
    gagal += 1;
    console.log(`GAGAL   ${name}: ${e.stack || e.message}`);
  }
}
await browser.close();
server.close();
process.exit(gagal ? 1 : 0);
