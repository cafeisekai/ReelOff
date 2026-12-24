// Keterangan rilis untuk pembaruan dalam aplikasi. Butir "Yang baru" diambil dari
// docs/rilis/v<versi>.md, bagian "## Yang baru".
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const { version, android } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const apk = readFileSync(process.env.NAMA);
const file = `docs/rilis/v${version.replace(/-.*/, '')}.md`;
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const part = text.split(/^## Yang baru\s*$/m)[1]?.split(/^## /m)[0] || '';
const notes = [...part.matchAll(/^- (.+)$/gm)].map((m) => m[1].replace(/[*`]/g, '').trim());

console.log(
  JSON.stringify({
    version,
    versionCode: android.versionCode,
    apk: `https://github.com/cafeisekai/ReelOff/releases/download/v${version}/${process.env.NAMA}`,
    size: apk.length,
    sha256: createHash('sha256').update(apk).digest('hex'),
    notes,
  })
);
