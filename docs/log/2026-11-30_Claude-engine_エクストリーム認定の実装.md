# 作業メモ: 2026-11-30 Claude-engine エクストリーム認定の実装

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/（extreme.js・extremeScout.js・match.js）、data/（combos.js・traits.js）、tools/（test.js・xtrun.js・xtsum.js）、game-sw.js（資産一覧の更新）、docs/、CLAUDE.md
- ブランチ: ai/claude-engine-extreme-spot
- 目的: 結果から認定する方式を engine に入れる（試合の動きと結果は変えない）。新特性と組の表、段階の基準の測定、12秒の先読み、GPT向け仕様。
- 変えたファイル: 上の担当範囲のとおり。sim/・ui/ は変えていない。
- 確認したこと:
  - `npm test`: 全部通った（108件。golden 不変）。うち追加した試験は `xt:` 3件・`xt-scout:`・`xt-change:`。
  - `node sim/test/run.js`: 通過（マージ前と、main の #169 を取り込んだ後の2回）。
  - `node tools/freeze.js 40`: 20秒超の試合 0。
  - 発生数の測定: 800試合（5段階×能力差0・−2×80）。表は設計メモの追補10。
  - 本番反映: PR #171 をマージし、Vercel の本番が READY。
  - ブラウザでの表示は未確認（画面の配線がない）。
- 未解決・SHO への相談:
  - 新特性の取得の仕組みがないので、C は long_feed×run_behind 以外では出ない（GPT側）。
  - 特性一覧の画面に、効きのない新特性9件が並ぶ（GPT側で隠すか「準備中」表示）。
  - 画面への表示と sim の配線は未実装（`docs/design/extreme-spot-api.md`）。
  - 先読みの探索方式（俯瞰＋先読み）の試作 `tools/xcore.js`（本番外のブランチ）に、攻撃方向が逆のチームで座標を直していない不具合が2件ある。追補7・8の数値は参考値。
- 次にやる人への引き継ぎ: GPT は `docs/design/extreme-spot-api.md` の「sim で必要なこと」「画面で直すもの」。
