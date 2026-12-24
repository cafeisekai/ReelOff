#!/usr/bin/env bash
set -euo pipefail
# Diisi dari tabel "Perapian GitHub" di PRD ReelOFF 3.0
C1=21e1db6b15a32bff3a036d847e41230e3e492320
C2=dd9b1c5af6ce1d031181781c6a315924bd91dad7
S1=db81430ecbce78a89998c3f5e2a4429dc8d657231c2dfef5a93915110df725ac
S2=419beeb3b474a62df23938edf537375b10d79f1c669be2e08da50876b0f150d9
export GH_REPO=cafeisekai/ReelOff
R=repos/$GH_REPO; D=$(mktemp -d)
gh workflow disable build-apk.yml
trap 'gh workflow enable build-apk.yml' EXIT
ref() { gh api -X PATCH "$R/git/refs/$1" -f sha="$2" -F force=true >/dev/null 2>&1 || gh api -X POST "$R/git/refs" -f ref="refs/$1" -f sha="$2" >/dev/null; }
simpan() { # tag commit build sha256 latest
  mkdir -p "$D/$1"
  gh release download "reeloff-build-$3" -p '*.apk' -D "$D/$1"
  mv "$D/$1"/*.apk "$D/$1/ReelOFF-$1.apk"
  echo "$4  $D/$1/ReelOFF-$1.apk" | sha256sum -c -
  ref "tags/$1" "$2"
  gh release view "$1" >/dev/null 2>&1 || gh release create "$1" "$D/$1/ReelOFF-$1.apk" --title "ReelOFF $1" --notes-file "docs/rilis/$1.md" --latest="$5"
  [ "$(gh release view "$1" --json assets -q '.assets|length')" -ge 1 ]
}
ref heads/arsip/v1 "$C1"; ref heads/arsip/v2 "$C2"
simpan v1.0.0 "$C1" 21 "$S1" false
L=true; ! gh release view v3.0.0 >/dev/null 2>&1 || L=false # jangan merebut Latest dari v3.0.0
simpan v2.0.2 "$C2" 30 "$S2" "$L"
gh release list --limit 200 --json tagName -q '.[].tagName' | grep -E '^(reeloff-)?build-[0-9]+$' | while read -r t; do gh release delete "$t" --yes; done || true
gh api --paginate "$R/git/matching-refs/tags/" -q '.[].ref' | grep -E '^refs/tags/(reeloff-)?build-[0-9]+$' | while read -r t; do gh api -X DELETE "$R/git/$t"; done || true
gh release list
