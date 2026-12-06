# E3-d 天候の見た目（雨・濡れた芝・風でなびく旗／ネット・季節）— 作業メモ

- 状態: 完了（PR #331 を squash マージ・Vercel 成功。main の #327 取り込みで game-sw.js 衝突を解消し refreshPwa のみ再確認）
- 担当範囲: render/weatherfx.js（新規）、render/sky.js（季節・風で雨を傾ける）、render/view3d.js（呼び出し）、tools/（確認用）、docs/log/。engine/・sim/・data/・ui/ は触らない
- ブランチ: ai/claude-engine-E3d-weatherfx
- 決定（SHO 2026-12-06）: E3-d は見た目だけ（A）。結果が変わる天候・風（転がり・空気抵抗・風が球に効く）は E3-e として別に出す。天候・風の値は render 側の入力（view.setWind・setSky・ビューアの URL）で与える。sim で天候を持たせるのは別の依頼

## 実装
- 既にあったもの（render/sky.js）: 雨・雪の粒・霧・空・ピッチの暗さ・観客席の色づけ。今回はそれに足す。
- `render/weatherfx.js`（新規）: 水しぶき（雨のとき、地面に落ちる雨＋球が地面に落ちる／転がるとき。線分の王冠。画質 低=なし・中 36・高 90）・濡れた芝の照り（水たまりのまだら＋うっすら湿り。画質 低=なし）・風でなびく旗（コーナーフラッグを風下へ）・のぼり（四隅の外に1本ずつ。風が設定されているときだけ出す）・ゴールのネット（風でふくらむ。ゴールの波が動いている間は触らない）。風 = 速さ m/s・向き 度（0=+x・90=+z）。弱い風（0.3m/s 未満）は旗を動かさない。
- `render/sky.js`: 季節（spring/summer/autumn/winter。省略可）の色合い（空・芝・観客席などを軽く）。`normSky` は `{time, weather, season}` を返し、文字列は 'night-rain-autumn' のように足せる。`update(..., wind)` で雨が風下へ傾く（風なし = 従来と同じ）。
- `render/view3d.js`: import・`createWeatherFx`・旗の登録・`sky.update` に風を渡す＋`wfx.update`・`setWind` の公開・setSky の比較に season（計 6 行）。
- 画質: 低 = 水しぶき・照りなし（旗・のぼり・ネットの揺れは軽いので残す）。
- 確認用: `tools/viewer3d.html` に `?season=`・`?wind=速さ`・`?winddir=度`（天候は既存の `?weather=`）。`tools/wxshots.mjs`（URL を指定して1枚撮る）。

## 確認
- ヘッドレス Chrome（画質 高・中・低、雨・晴れ・風 12m/s・秋の夕方）で撮影。雨で濡れた芝の照り・風下へ傾く雨・風でなびくのぼり・ふくらむネット・低画質では照りなし、を確認。
- `npm run test:quick` 116 件通過・`node sim/test/run.js` PASS（refreshPwa 後）。GitHub Actions は枠切れ（手元が正本）。

## 未解決・引き継ぎ
- 実機（スマホ60fps）での見え方・重さは未確認（ヘッドレスは約5FPS・ソフトウェア描画）。
- 風・季節を試合の画面から与える入口は未作成（ui/ は触らない約束）。`view.setWind(速さ, 向き)`・`view.setSky({time, weather, season})` が入口。sim が天候・風を持つのは別の依頼。
- 結果に効く天候・風（転がり・空気抵抗・風が球に効く）は E3-e（エンジンの担当）。
- 戻し方: view3d.js の `wfx` の行を外す／`setWind` を呼ばない（風 0・晴れは従来と同じ）。季節は `season` を渡さない。
