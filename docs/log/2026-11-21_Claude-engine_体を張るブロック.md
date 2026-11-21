# 体を張るブロック（特性 body_block）2026-11-21 Claude-engine

- 入力のみの追加。特性が無ければ従来と同じ（golden・ENGINE_VERSION 37 のまま）。`npm test` 全通過（`block:` 追加）。
- 特性 `body_block`（武器）: 相手のシュートに対し、足・体の届く範囲 +30%（`K_TR_BB`）。`engine/brain.js` の `looseTouch` のみ。
- 測定: 標準どうしでシュートの約30%を相手外野手が最初に触る（現実 25〜30%）。全員が付けた側は被シュートのブロック率 30%→43%。60試合の勝敗は中立〜わずか。
- ChatGPT へ: 特性の選択UIに `body_block` が増える（`data/traits.js` の `TRAITS` を読めば自動で出る）。
- 未対応: 撃つ側の見込み（`shotQ`）に反映していない／ブロック数の統計（ST）は無い（N の長さを変えると golden が変わるため見送り）。
