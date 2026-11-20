# render/vendor

- `three.min.js` … three.js r187（MIT License, Copyright 2010-2025 three.js authors）から、`view3d.js` が使う部分だけを取り出して圧縮したもの（約530KB・gzip 135KB）。オフライン（PWA）で動くよう、CDN を使わず同梱している。
- `three.entry.js` … その元。`view3d.js` で three の新しい部品を使ったら、ここにも名前を足して作り直す（作り直しの手順は先頭のコメント）。
