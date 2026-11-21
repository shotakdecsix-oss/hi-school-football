# 選手の人形の作り直し（形・動き・sim側の顔）

SHO「円筒形のコマに手足が付いてぴょこぴょこ動くだけで迫力がない」→ 形と動きを両方作り直し、顔は sim 側のフェースを描画する。エンジン・golden は変更なし。

## 変更
- `render/looks.js`（新）: 人形の形（輪切りをつなぐ `loft`。胴・骨盤・腿・すね・靴・上腕・前腕・頭）、顔のテクスチャ、髪9種、背番号、選手ごとの見た目 `lookOf(seed,h,w,no)`（身長・体格のばらつき・靴色）。
- `data/faceparts.js`（新）: `faceFeatures`・`hairPaths`・`FACE_SKIN`・`FACE_HAIR`。**`ui/portrait.js` から移しただけ**（portrait.js は import に変更。出力は同じ。`node sim/test/productionPolish.js` OK）。2D の顔と3Dの顔が同じ特徴で描かれる。
- `render/view3d.js`: 人形を 骨盤・胸・頭・腕・脚（膝・足首・肘は画質で有無）に作り直し、走り・蹴り・ヘディング・倒れる・喜ぶ・GKの飛びつきを新しい骨組みに合わせた。走りは 歩幅・膝の曲げ・足首・腕振り・前傾・腰と胸の逆ひねり・上下動・横揺れ。画質（低/中/高）で関節数と分割が変わる（低は頭を胴に結合）。
- 表情: 得点者・祝う選手は笑顔（口を開ける）→ 終わると戻る。`view.setExpression(smile, open)`（確認用）。
- `tools/looks.html`（新）: 見た目の確認ページ（`?q=画質&cam=player|tv|low|chase&v=速さ&seed=顔の種`）。

## ChatGPT（ui/）へ
- 実データの顔・体格を出すには、試合画面で `view.setLooks([{seed: 選手.face.seed, h: 身長cm, w: 体重kg, no: 背番号} × 22])`（エンジンの選手番号の順＝自校11→相手11）を呼ぶ。呼ばなければ仮の見た目（背番号だけ）。`ui/match3d.js` に足すのが自然。
- 顔の種は `person.face.seed`（2D の顔と同じ）。`ui/portrait.js` を直すときは `data/faceparts.js` が共有元。

## 確認したこと
- ヘッドレス Chrome（ソフトウェア描画）で 低/中/高 の正面・側面・走り（v=6）・試合画面を撮って、例外なし。高画質の試合画面は 描画355回・93k三角形。
- 見てほしい点（実機）: 走りの迫力と脚・腕の振り、顔の見え方（`tools/looks.html?q=2`）、重さ（中画質で十分か）。
