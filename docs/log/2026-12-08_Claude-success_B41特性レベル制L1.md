# 作業メモ: 2026-12-08 Claude-success サクセスの特性レベル制 L1（B41 第2段）

- 状態: 完了
- 担当範囲: sim/success/、ui/success*、data/traitTiers.js（新規）、tools/、sim/test/、docs/（engine/ は不変）
- ブランチ: ai/claude-success-trait-levels
- 目的: 特性を3つ揃えたあとも練習を選ぶ理由を作る。設計 `docs/design/success-trait-levels-2026-12-08.md`（§9 はすべて推奨。SHO 2026-12-08。保存の任意項目2つも承認）。
- 変えたファイル: data/traitTiers.js・sim/success/{consts,practice,week,camp,state,check,matchInput}.js・ui/success{Text,Week,Camp,Report,Feel}.js・tools/{successTraitPace,successTraitLv}.js・sim/test/{successTraitLv,run}.js・game-sw.js
- 保存: 版7のまま `hero.traitLv`・`hero.lvGauge` だけ追加。週の `leveled` は保存しない（そのため「前節のレポート」を開き直すと一言は出ない）。
- 加点は `matchAbilities`（`inputPlayer` と途中交代の作り直しの両方が通る。代表の試合も `inputTeam` 経由）。
- 戻し方: `data/traitTiers.js` の `TIER_ADD` を全部 0。
- 確認したこと:
  - `node sim/test/run.js` 成功、`npm run test:quick`（golden 不変）、refreshPwa 済み
  - 習得ペース（`successTraitPace.js model`、種 100/101/203/205、20000回）: 3つ揃うまで 2.46年（不変）。全部 Lv3 まで 11.06年（特性の週が6割なら 12.68年。成果は毎週入る前提）
  - 画面: 一時ページをヘッドレス Chrome で描画し、今週の画面と選手タブを確認（エラーなし）。実機と、レベルアップの一言の表示は未確認

## 強さの測定（`node tools/successTraitLv.js`。同じ節・同じ種を全部 Lv1 / Lv3 で比較。種 1〜6 と 50〜56、429試合）
| 指標 | Lv1 | Lv3 | 差（標準誤差） |
|---|---|---|---|
| 勝ち点率 | 45.92% | 44.06% | -1.86 ±2.91pt |
| 主人公の採点 | 7.11 | 7.12 | +0.01 ±0.07 |
| 主人公の得点/試合 | 0.18 | 0.15 | -0.03 ±0.03 |
| チーム得点 | 2.08 | 1.90 | -0.18 ±0.11 |
| チーム失点 | 2.19 | 2.12 | -0.07 ±0.11 |

- §7 の上限（勝ち点率 +3pt）は超えない。**採点の目安 +0.1〜0.3 には届かず、この試合数では効きを検出できない**。
- 評価の推移・移籍オファーの数は未測定（1節ずつの対比較にしたため）。

- 未解決・SHO への相談: 効きが測れないほど小さい。加点を増やすかは遊んだ感触で判断（`TIER_ADD` の数字だけ）。
- 次にやる人への引き継ぎ: L2（★・金の帯・発表の演出・シーズン総括）。表示の土台は `ui/successText.js` の `traitName`・`levelText`・`levelEffect`。
