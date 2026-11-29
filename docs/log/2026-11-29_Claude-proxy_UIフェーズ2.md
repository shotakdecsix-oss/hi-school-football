# UIフェーズ2（2026-11-29 / 機能（代行）Claude）

ブランチ ai/claude-proxy-uiphase2。engine/・render/ は触っていない。保存形式は変更なし（画面の一時状態のみ）。
最新 main（性格・年度目標を含む）の上で作業。

## 前後の比較

| # | 項目 | 前 | 後 | 画像 |
|---|---|---|---|---|
| 1 | 個人指示（`ui/personalInstr.js`） | 全員を縦に並べた一覧。内容の高さ 7785px（画面 268px）。最後の控えまで約29画面ぶんスクロール | スタメン／控え／メンバー外のタブ＋選手チップ→カード1枚。内容 340px。下の選手まで 2 タップ（タブ→チップ）。設定済みは ● | uiphase2-instr-{before,after}-{667,844}.png |
| 2 | 観戦バー（`ui/matches.js`・`matches.css`） | 長い校名2つで読める文字 1/16・1/14（23/20px）。低頻度の操作が常時並ぶ | 12/16・12/14（各 164px。844 では 16/16・14/14）。速度・指示・実況・スタッツ・終了までは ☰ の奥。交代までは前後とも 1 タップ | uiphase2-bar-{before,after}-{667,844}.png（+ -menu-667） |
| 3 | 今週の変化（`ui/seasonReview.js`） | 成長の報告は集計の下。1人の伸びを読むにはスクロール | 週・月の報告の先頭に「今週の変化」（期間＋伸びた選手の `項目 a→b` を最大3件）。初期表示で読める | uiphase2-growth-{before,after}-{667,844}.png |
| 4 | 全枠を空にする（`ui/tactics.js`） | 取り消せない | 「元に戻す」1操作で直前の選択へ | uiphase2-undo-after-{667,844}.png |
| 5 | 選手詳細の右端タブ（`ui/players.js`） | 長い名前（381px）で 気持ち・人物 が画面外 | 名前を省略表示（222px）。気持ちは見える・人物はスクロール＋「›」の手がかり。ラベルは変更なし | uiphase2-tabs-{before,after}-{667,844}.png |
| 6 | （任意）対戦表の自分の行／練習相手へ直行 | 未着手（予算のため見送り） | — | — |

## 設計メモ
- 観戦バーの ☰ メニュー（`.bar-menu`）は閉じているとき `display:none` だが DOM には残す。既存の試験が「⏭終了まで」「📊スタッツ」「速度の select」をプログラムから押しているため。3D担当が触る `ui/match3d.js` には触れていない。
- 縦向きは横画面を土台にして回転の案内（縦専用の配置は作らない。SHOの決定）。

## 試験
- 触ったものの試験ページを追加: `personalInstrView` `growthWeekView` `lineupUndoView` `matchBarView` `playerTabsView`（sim/test）。`captureHandoff.js` に画像の撮影ケースを追加。
- 既存の観戦まわり（blankTap・clockDisplay・matchStatsView）は PASS。
- `subLayout` は実時間の撮影で「待機時間超過」の FAIL が3件出るが、**変更前の main でも同じ3件**（撮影ハーネス側の既知の挙動。この変更が原因ではない）。
- `npm run test:quick`・`node sim/test/run.js` の結果は PR に記載。

## 未確認
- 実機の親指の届き・個人指示の選びやすさ・観戦バーの読みやすさ（SHOに確認してほしい）。
- 旧セーブ: 新しい保存項目はなく、画面の状態はメモリ内のみ。
- 週間残量: SHO申告 60%（17:59 時点）。その後の質問に回答なし。
