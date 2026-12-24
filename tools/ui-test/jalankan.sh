#!/usr/bin/env bash
# Memotret tampilan tanpa HP. Pakai: tools/ui-test/jalankan.sh [adegan ...]
#   adegan = nama berkas di tools/ui-test/adegan (tanpa .mjs); kosong = semua.
#   UI_BUILD = folder salinan kerja (bawaan /tmp/ui-<nama folder repo>), UI_OUT = folder potret.
#   UI_SKIP_BUILD=1 = pakai hasil bundel terakhir.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
export UI_BUILD=${UI_BUILD:-/tmp/ui-$(basename "$ROOT")}
export UI_OUT=${UI_OUT:-$UI_BUILD/potret}
mkdir -p "$UI_BUILD" "$UI_OUT"
if [ -z "${UI_SKIP_BUILD:-}" ]; then
  (cd "$UI_BUILD" && rm -rf src modules tools assets App.js)
  tar -C "$ROOT" -cf - App.js index.js app.json src modules tools assets | tar -C "$UI_BUILD" -xf -
  cp "$ROOT/tools/ui-test/metro.config.js" "$UI_BUILD/metro.config.js"
  node -e '
    const p=require(process.argv[1]+"/package.json");
    Object.assign(p.dependencies,{"react-dom":"19.1.0","react-native-web":"~0.21.0","@expo/metro-runtime":"~6.1.2"});
    require("fs").writeFileSync(process.argv[2]+"/package.json",JSON.stringify(p,null,2))' "$ROOT" "$UI_BUILD"
  cd "$UI_BUILD"
  pnpm install --no-frozen-lockfile --prefer-offline >/dev/null
  # Satu bundel pada satu waktu: beberapa cabang bisa diuji bersamaan di mesin yang sama.
  flock /tmp/ui-test.lock npx expo export -p web --output-dir dist
fi
cd "$ROOT" && node tools/ui-test/potret.mjs "$@"
