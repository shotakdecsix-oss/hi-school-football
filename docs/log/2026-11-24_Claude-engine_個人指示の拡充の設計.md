# 作業メモ: 2026-11-24 Claude-engine 個人指示の拡充の設計

- 状態: 完了（設計書を PR。実装は SHO の決定待ち）
- 担当範囲: `docs/設計/個人指示の拡充.md`（新規）・`docs/指摘台帳.md`。**コードは変えない**
- ブランチ: `ai/claude-engine-instr-design`
- 目的: 司令塔の依頼「個人指示の拡充（設計書づくり）」。SHO の指摘 5。候補: パス（短く・縦に・ロング・ワンタッチ）・ドリブル・クロス・プレス・守備・攻め残り・セットプレー。さらにエンジンのつまみからの提案を別枠で。
- 確認したこと: 読み取り調査のみ（`engine/match.js` の `applyPlayerInput`・`engine/brain.js`・`engine/decide.js`・`engine/tactic.js`・`data/tactics.js`・`data/traits.js`・`sim/friendly.js`・`ui/personalInstr.js`・`tools/trait.js`）。効かせる式・定数の位置は設計書の表。実装・測定はしていない（係数は仮）
- 未解決・SHO への相談: 設計書の末尾 §9
- 次にやる人への引き継ぎ: 設計書 §6 の順。S1（`m.ins` の幅を広げる下準備。結果は変わらない）は SHO の決定を待たずに始められるが、決定後でよい
