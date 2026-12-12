# 作業メモ: 2026-12-12 Claude-success B23 D-3 骨組み・独立 DB・選手プール

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: `sim/national/`（cards.js・pool.js・save.js・store.js を新規）、`sim/test/nationalMode.js`、`sim/test/run.js`（1行）、生成済み PWA、進行表、このメモ。engine/・高校 SCHEMA・サクセス VERSION・既存モードのセーブは変えない。
- ブランチ: `ai/claude-b23-d3`
- 目的: B23 の保存（新しい独立 DB）・開始時のプールの作り方3種・歴代カード ID の解決。

## SHO の承認（2026-12-12）
- 保存: 独立 DB `hsf-national` 版1。枠は hsf-pro と同じ（自動2＋手動3、版違いは読まない・書き換えない・消さない）。
- 歴代カードは **ID だけ保存**し、読み込み時に `data/japanWc*.js` から解決（データ訂正が既存セーブに届く）。
- サクセスだけを選んだとき人数不足（23人未満）・GK なしは**開始できない**。歴代だけ・両方は常に可能。
- 始めたあとにプールの種類は**変えない**（変えるなら新規開始）。

## 保存の中身（版1）
`format`・`version`・`seed`・`pool`{`mode`・`cardIds`（歴代の ID）・`success`（サクセス選手の写し。D-6 用の置き場）}・`manager`{`name`}・`cycle`{`no`・`step`}・`phase`・`history`。`cycle`・`phase`・`history` は D-5 が使う（版1のうちは任意項目を足すだけ）。

## 実装
- `cards.js`: 189枚の解決（`cardToPlayer`・`resolveCards`）、`personKey`・`duplicatePersons`（招集は1人1枚まで。強制は D-4/D-5）。選手はサクセスの選手と同じ形（能力は 0〜20 → 10〜200 に直す）。名前は空白があれば姓名に分け、無ければ `[名前, '']`。
- `pool.js`: `buildPool(mode, 選手)`・`poolProblem`・`poolPlayers`・`copySuccessPlayer`（`sx:` 接頭辞で歴代の ID と区別。記録の要約 `record` は中身を見ない＝形は D-6）。
- `save.js`・`store.js`: `newNational`・`pack`/`unpack`・`createNationalStore`。他の保存先の名前・サクセス/プロの実装を参照しない（試験が検査）。

## 確認したこと
試験 `sim/test/nationalMode.js`（7件）: 189枚の解決・3種のプール・不足/不正の拒否・新規→保存→読込の往復・壊れたセーブの拒否・高校/サクセスのセーブが前後で一致。ほかの結果は下に追記。

## 未解決・SHO への相談
- サクセス選手の実データは未取り込み（D-6）。`record` の形は D-6 で決める。
- 画面・招集操作は D-4。
- `npm run test:quick` 134件全通過。`node sim/test/run.js` 全通過（nationalMode 7件を含む）。`node sim/test/refreshPwa.js` 更新・`--check` OK（461 assets）。main は着手時から進んでおらず（53b63c6）、取り込み直しなし。
