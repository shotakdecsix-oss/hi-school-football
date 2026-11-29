# 2026-11-29 機能（代行）Claude: ゲームデザイン調査と測定

- 依頼: 格の式の調査／選択の効きの測定／効きを強める式の候補。ゲームのコードは変更なし（観察のみ）。
- 成果物: `docs/design/gd-decisions-2026-11-29.md`（SHOの決定①〜⑤）、`docs/design/gd-observe-2026-11-29.md`（報告）、`tools/gdobserve.js`（再実行できる道具。冒頭に使い方）。
- 結論: 格はバグでなく式の設計（カップ平均・段なし）。選択の効きの上限は約 +10%（目標 ±30% に届かず）。強める候補と SHO の判断点は報告書の §4。
- 測定の生データ: `/tmp/gd_all.json`（保存していない作業領域。再現は `node tools/gdobserve.js grid --seeds 1,2,3,4,5,6 --reps 1`、約40分）。
- テスト: 変更は tools と docs だけ（sim/・engine/・ui/ 無変更）なので、既存のテストは対象外。`node --check tools/gdobserve.js` と実行で確認。
- 残り: 実エンジン版の測定（`--engine` 未実装）、格の式の実装・選択の効きの強化・年間目標・ライバル校は別作業。
