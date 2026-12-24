// pnpm test — menjalankan semua berkas di tools/uji/ dengan Node.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const dir = new URL('./uji/', import.meta.url);
let gagal = 0;
for (const file of readdirSync(dir)
  .filter((f) => f.endsWith('.mjs'))
  .sort()) {
  const r = spawnSync(process.execPath, ['--no-warnings', new URL(file, dir).pathname], {
    encoding: 'utf8',
  });
  const ok = r.status === 0;
  if (!ok) gagal += 1;
  console.log(`${ok ? 'LULUS' : 'GAGAL'}  ${file}`);
  if (!ok) console.log(r.stdout + r.stderr);
}
process.exit(gagal ? 1 : 0);
