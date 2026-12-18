#!/bin/bash
# 사용: bash build.sh <partName>  → built/<vp>-<partName>.js (두 화면 크기용)
cd "$(dirname "$0")"
for vp in desktop mobile; do
  { echo "async (page) => {"; sed "s/__VP__/$vp/; s/__PART__/$1/" src/prelude.js; echo "try {"; cat "src/$1.js"
    echo "} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }"; echo "}"; } > "built/$vp-$1.js"
done
