# 観戦バー2（2026-11-29 / 機能（代行）Claude）
ブランチ ai/claude-proxy-matchbar2。engine/・render/・保存形式は変更なし。`ui/match3d.js` も無変更（変更は `ui/matches.js` の数行・`ui/matches.css` 1行・`sim/matchClock.js` に関数追加）。

## 1. 攻め向きを「全ボタン表示オンオフ」（画面タップの bare）に連動
- 原因: bare は `.pitch-max-bar` などを CSS で隠すだけで、攻め向きのバッジ（`.attack-badge`）・2D の矢印とゴール色帯（`atkSvg`）・3D の矢印（`attack` プロップ）が対象外だった。
- 変更: バッジは `.bare .attack-badge{display:none}`、2D は `atkSvg` を bare のとき空に、3D は既存の `Pitch3D attack` に bare のとき 'off' を渡す（`setAttack` の既存経路。render/ は無変更）。
- ゴール色の帯は矢印と同じ3Dグループ／同じ SVG の一部なので、一緒に隠れる（出るときも一緒）。理由: 攻め向きの表示は「矢印＋ゴール色」で1つの意味で、片方だけ残すと「連動していない」に戻るため。ユーザーの「攻め向き：オン/オフ」の設定（`match.attack`）は変えない（bare を解除すれば元の設定で戻る）。
- 画像: matchbar2-h1-on-667.png（通常）→ matchbar2-h1-bare-667.png（全非表示）。※ヘッドレス Chrome は WebGL が無く 3D の絵は撮れない。3D 側は bare 切替で `attack='off'` が渡ることを試験（matchBar2View `?3d&bare`）で確認、実機での矢印の消え出しは SHO に確認依頼。

## 2. 経過時間: 「前半 12:30（45分ハーフ）」
- `sim/matchClock.js` に `matchClockLong(rules, events, tick, frame)`: 区間名＋時刻＋（`rules.half`分ハーフ／延長は `rules.et`分）。アディショナルは「前半 45+2:30（45分ハーフ）」、PK戦は「PK戦」。既存の `matchClockLabel` は残した（他で使う・既存試験）。長さの取得元は `rules.half`・`rules.et`（試合入力。35・40・45分など大会ごと）。ライブ・ハイライト・再生とも同じ関数。
- 観戦バー（`.pitch-max-bar small`）と上部ヘッダの時計に同じ文言。バーは校名が `flex` で縮むので、校名・時計の幅の改修（前PR）はそのまま。
- 画像: matchbar2-{h1-on,h2-on,h3-on,added}-667.png（前半・後半・延長前半・追加時間）。

## 試験
- `sim/test/uiFix3.js` に `matchClockLong`（前半・35分ハーフ・後半・追加時間・延長・PK戦）。
- 新規 `sim/test/matchBar2View.html`（captureHandoff 対応）: 前半・後半・延長前半・延長後半・追加時間の文言、bare で攻め向きボタンが消える（2D・3D とも）。9件 PASS。
- `npm run test:quick`・`node sim/test/run.js` は PR 前に実行（結果は報告）。
