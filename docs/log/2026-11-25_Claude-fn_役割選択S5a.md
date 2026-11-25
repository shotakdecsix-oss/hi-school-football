# 作業メモ: 2026-11-25 Claude（機能代行） 役割の選択 S5a・スタメンの選手一覧の削除

- 状態: 完了（依頼2＝PR #92 反映済み・依頼1＝PR B）
- ブランチ: `ai/claude-fn-役割選択S5a`（依頼2＝PR A、依頼1＝PR B に分ける）
- 守ること: `engine/`・`data/roles.js` は触らない。セーブの構造・版は変えない。残量が 8% 前後になったら止めて状態を書く（SHO 回答: 開始時 10〜20%）。

## 依頼2: 選手一覧の削除（調査）
- 削除対象: `ui/tactics.js` の `LineupEditor` の `.lineup-roster-list`（aria-label「先発選手一覧」。先発11人を `枠の位置 + PlayerLabel(背番号・名前・選手評・特性/武器・調子)` で縦に並べたボタン列。CSS は `ui/game.css`）。
- 一覧にあって、ピッチ上のカード（PlayerPin）に無かった情報: **ポジション表記（RB・CM など）**。そのほか名前（フル）・選手評（フル名）・調子の％は一覧にあったがカードには略称・矢印で足りている（名字・略称・特性/武器・調子の矢印・★・疲労の棒は元々カードにある）。
- 操作: 一覧のボタンは `tap(i)`（選ぶ／入れ替えの1人目・2人目）。ピッチのカードも同じ `tap(i)` を持っているので**操作は失われない**（カードを押す）。入れ替えモードの選択表示のため、カードに `aria-pressed` を足す。
- 足すもの: カードの角にポジションの札（`.pin-pos`）。サイズは 9px 前後で、カードの幅（66〜70px）内に収める。

## 依頼2: 結果
- `.lineup-roster-list` を削除。カードの左上にポジション札、カードに `aria-pressed`（入れ替えモードの選択表示）、注記を「枠のカードをタップ」に。
- 試験: `handoffScreens.html` の lineup-label・candidate-label・lineup-swap をカード基準に更新（一覧が無いこと・11枚・ポジション札・文字 8.5px 以上・カードの中身がはみ出さない・重ならない）。667×375・844×390・932×430・1280×800 で通過（844・932 の case は `captureHandoff.js` に追加）。

## 依頼1: 役割の選択（PR B）
- 保存: `club.tactics[].roles`（{スロット: 役割}、標準は保存しない）。`sim/friendly.js` に `normRoles`（`data/roles.js` の `resolveRoles` で検証）。`baseSetup` が読み（陣形と合わない保存値は捨てる＝旧セーブ・取りこぼし）、`saveBaseSetup` が書く、`validateSetup` が `setup.roles` を検証、`prepareFriendly` が `teams[0].roles` に渡す（`prepareOfficial` は prepareFriendly 経由）。相手校は標準のまま。`validMatchInput` も roles を検査。セーブの構造・版は変更なし（`roles` は元からある空の欄）。
- UI（`ui/tactics.js`。戦術画面と試合準備のスタメンタブは同じ `LineupEditor`）: 枠をタップした候補パネルのヘッダーに「役割」の選択（選べる範囲は `roleOptions`、標準に「（標準）」。CB・GK は出さない＝固定）。カード右上に役割の札 `.pin-role`（変更中は黄色）。陣形を変えたら `roles: undefined`（ゾーンの表と同じ）。当日（b）の変更は setup 内だけで、保存（a）しなければベースは変わらない。
- 横向きの押し間違い: 札は表示だけ（押せない）。選択は既存の `<select>`（大きさは候補パネルのほかの選択と同じ）。
- 試験: `sim/test/roles.js`（検証・保存/読込・当日だけ・相手は標準・旧記録・不正な roles の拒否・役割ありの試合が最後まで動き再生が一致）＋ `handoffScreens` の role-pick（667×375・844×390・932×430）と lineup-label に役割札の検査。`node sim/test/run.js` 通過（PWA 資産を更新後）。
- 未実装（S5b・後回し）: ずれの警告・適性の表示・自動選出・退場時の役割選択・試合中の変更。
