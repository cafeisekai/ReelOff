// Aturan yang mudah terlanggar: jalur lama, toast langsung, dan warna di luar tokens.js.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const files = ['App.js'];
for (const dir of ['src', 'modules']) {
  for (const f of readdirSync(root + dir, { recursive: true })) {
    if (/\.(js|kt)$/.test(f)) files.push(path.join(dir, f));
  }
}
const find = (re, skip = () => false) =>
  files
    .filter((f) => !skip(f))
    .flatMap((f) =>
      readFileSync(root + f, 'utf8')
        .split('\n')
        .filter((l) => re.test(l))
        .map((l) => `${f}: ${l.trim()}`)
    );

assert.deepEqual(find(/discord|pikpak/i), []);
// Tidak ada tampilan bawaan Android: pakai ui/dialog, ui/toast, ui/Toggle, dan ui/Spinner.
assert.deepEqual(
  find(
    /ToastAndroid|\bAlert\b|ActivityIndicator|<Switch|AlertDialog/,
    (f) => f === 'src/ui/dialog.js'
  ),
  []
);
assert.deepEqual(
  find(/['"`]#[0-9a-f]{3,8}['"`]|rgba?\(/i, (f) => f === 'src/ui/tokens.js' || f.endsWith('.kt')),
  []
);

// Setiap nama ikon yang ditulis di layar ada di huruf ikon.
{
  const glyphs = JSON.parse(readFileSync(root + 'src/ui/ikon.json', 'utf8'));
  const unknown = files
    .filter((f) => f.endsWith('.js'))
    .flatMap((f) => {
      const text = readFileSync(root + f, 'utf8');
      const used = [...text.matchAll(/(?:\bicon|<Icon[^>]*?\bname)=(?:"([^"]+)"|\{([^}]*)\})/g)];
      return used
        .flatMap((m) =>
          m[1]
            ? [m[1]]
            : [...m[2].replace(/=== '[^']+'/g, '').matchAll(/'([^']+)'/g)].map((x) => x[1])
        )
        .filter((name) => !(name in glyphs) && name !== 'grid')
        .map((name) => `${f}: ${name}`);
    });
  assert.deepEqual(unknown, []);
}
