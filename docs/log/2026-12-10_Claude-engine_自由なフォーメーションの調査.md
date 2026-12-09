# 作業メモ: 2026-12-10 Claude-engine 自由なフォーメーション（調査）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/ だけ（コード・engine/・保存形式は変えない）
- ブランチ: ai/claude-engine-free-formation-review
- 目的: 選手を自由に置く陣形の方式を調べ、推奨案と段階を SHO に出す
- 変えたファイル: docs/review/2026-12-10_自由なフォーメーションの調査.md（新規）・docs/進行表.md・このメモ
- 確認したこと: 読んだもの AGENTS.md・CLAUDE.md・data/formations.js・data/zones.js・data/roles.js・engine/zones.js・engine/match.js（setupForm・initZones・zoneChange・placeKickoff）・engine/brain.js（assignAttack・assignDefense・planTeam）・engine/decide.js（offsideLine）・tools/genzones.js・sim/cohesion.js・ui/tactics.js・Project の戦術理論とエンジンの対応。コードの実行・測定はしていない（数値の目安は CLAUDE.md の合格の目安による）。§4 の名前付けの規則は既存11陣形の位置で手で確かめた（未テスト）。
- 未解決・SHO への相談: 調査文書の §7（方式・保存形式・最低限の制約・画面・相手校）
- 次にやる人への引き継ぎ: 段1 はエンジンだけ。入力 teams[k].shape、クラスの自動分類、tools/genzones.js の純関数化、既存陣形と同じ位置なら既存の表（digest 一致）。
