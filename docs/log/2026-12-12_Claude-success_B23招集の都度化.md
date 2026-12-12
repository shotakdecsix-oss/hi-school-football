# B23 招集を都度選ぶ形に＋タイトルの「日本代表」カードを開ける（【サクセス担当】Sonnet）

- 状態: 作業中（段階1 完了・段階2 設計提示 → SHO 承認待ち）
- 担当範囲: `ui/titleModes.js`・`ui/topEntry.js`・`ui/app.js`（カードを開ける）、`sim/test/topEntry.js`、`game-sw.js`（生成）、のち `sim/national/`・`ui/national*`。engine/・高校 SCHEMA・サクセス VERSION・既存セーブは変えない。
- ブランチ: 段階1 `ai/claude-b23-title-card`

## SHO の決定（2026-12-12）
- 招集は試合・大会の都度、プールから選出。最初に名簿を1回確定して使い回す形をやめる。
- タイトルの「日本代表」カードを開ける。予選形式は別担当が設計（この作業では作らない）。
- 歴代カードは大会ごとに1枚・招集は1人1枚まで・名前は当面実名。D-6 は後回し。

## 段階1: タイトルのカード
- 「準備中」を外し、ほかのモードと同じ「はじめから／続きから／読み込む」。`national.html?go=new|continue|load`。
- 「続きから」の有無・版違いの理由は `continuable` に national を足した（hsf-national を読むだけ）。
- 戻る導線は national.html の既存（タイトルのボタン・開始画面の「戻る」）。
- 確認: ヘッドレス Chrome で 844×390・667×375 のタイトル（最初に見える文字 85字・横スクロールなし・4枚とも収まる）、カード→national.html→戻るでタイトル。画像 `docs/log/2026-12-12_B23-title-card/`。

## 未確認
- 実機（SHO）。
