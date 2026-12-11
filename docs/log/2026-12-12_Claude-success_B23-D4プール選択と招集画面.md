# 作業メモ: 2026-12-12 Claude-success B23 D-4 プール選択・招集画面

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: `national.html`・`ui/national*.js|css`（新規）、`sim/national/squad.js`（新規）・`save.js`（squad の任意項目）、`sim/test/nationalMode.js`・`pwa.js`・`refreshPwa.js`・`run.js`、`game-sw.js`（生成＋ページ一覧に national.html）、進行表。engine/・高校 SCHEMA・サクセス VERSION・既存セーブは変えない。
- ブランチ: `ai/claude-b23-d4`

## SHO の決定（2026-12-12）
- 招集した名簿は hsf-national **版1のまま**の任意項目 `squad`（選手 ID の並び）で保存。無いセーブも読める。
- 名簿は **23〜26人・GK 2人以上・同じ人は1枚まで**。
- （D-3 から）プールは始めたあと変えない／サクセスだけは 23人以上＋GK で開始。

## 実装
- `sim/national/squad.js`: `squadProblem`（確定できない理由）・`pickBlock`（選んだ時点で同じ人の別カード・27人目を選べなくする）・`CALL_MIN/MAX`。
- `save.js`: `setSquad`・`assertNational` が squad を検査。
- 画面: `national.html?go=new|continue|load`。開始（プール3種の絵ボタン・監督名・開始/続きから/読み込む）→招集（ポジション別タブ・行を押して選ぶ・人数メーター・確定）。選べないプールは鍵の絵＋ poolProblem の理由。セーブ画面は手動3＋自動2。
- **タイトルの「日本代表」カードは「準備中」のまま**（D-5 で遊べてから開ける。いまは直接 URL で開く）。
- サクセスの選手の入口は `successPlayers()`（空）。D-6 で殿堂から渡す。

## 確認したこと
`node sim/test/nationalMode.js` 8件（招集の条件・同じ人の制限・squad の保存往復・旧形式の読み込みを追加）。`npm run test:quick` 全通過。`node sim/test/run.js` 全通過。`refreshPwa.js` 更新・`--check` OK（467 assets）・`sim/test/pwa.js` で national.html の配信確認。main は着手時（8bab534）から進んでいない。

## 未確認・未解決
- **画面は一度も表示して確認できていない**（実機・ヘッドレス Chrome とも未確認。構文確認のみ）。SHO の実機確認が要る。
- 名簿の「おまかせ」は作っていない（189枚から手で選ぶ）。
