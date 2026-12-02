# 作業メモ: 2026-12-02 Claude-engine 試合中の個人指示の変更と指示系の吹き出し

- 状態: 完了（PR #214 を main にマージ。Vercel 成功）
- 担当範囲: `engine/match.js`・`engine/brain.js`・`engine/cue.js`・`data/cues.js`・`sim/matchSession.js`（`instr` の呼び出しだけ）・`tools/`・`docs/log`
- ブランチ: `ai/claude-engine-instr`
- 依頼元: `docs/log/2026-12-02_Claude-success_エンジンへの依頼_試合中の個人指示と吹き出し.md` の ②③（SHO 決定: ①新特性・④B29 は今回やらない）
- 目的: サクセスで試合中に個人指示を替える／指示どおりに動いた場面を吹き出しで見せる。**結果は変えない（golden・`ENGINE_VERSION` 不変）**。

## 変えたこと
### ② 試合中の個人指示の変更
- 入力 `changes` に `{ t, k, type:'instr', slot, instr }`（`instr` は `players[s].instr` と同じ形。null・省略 = 指示なし）。
- `setInstr(m, k, slot, instr)`（match.js）。`setTactics` と同じ作りで、いまの tick で `m.input.changes` に足し、すぐ効かせる。不正な値（-1〜+1 の外・mark が 0〜10 の整数でない・チーム/持ち場の範囲外）は例外で、入力も状態も変えない。`createMatch` も入力の instr 変更を同じ検査にかける。
- **状態（N）は増やさない**（増やすと digest の長さが変わり golden が動くため）。`m.ins` は毎回、入力と F・N（ログの交代）から決まる:
  - 毎 tick の最初に、時刻が `m.t` の変更を入れ直す（`applyInstr`。setInstr で入れ済みでも同じ値）。
  - 復元（`restore`）では、出場者の入力（`refreshOccupants`）の上に、その持ち場の最後の交代（ログの `EV.SUB`）より後の変更だけを順に重ねる（`refreshInstr`）。
- 交代で入った選手には引き継がれない（その控えの `instr` から始まる）。同じ tick の交代は、その tick の変更を上書きする（交代は tick の後半に処理されるため）。
- `sim/matchSession.js` に `instr(slot, instr)` を追加（理由: 依頼文どおり。`setInstr` を呼び、画面・保存用の `this.input.changes` にも同じ記録を足し、プレビューを捨てる。`tactics()` と同じ最小の作り）。

### ③ 指示系の吹き出し（`enableCues` が有効なときだけ。digest・snapshot の対象外）
`INSTRC` に追加（`cue.js`）。文言は `data/cues.js`。条件は「指示が無ければ別の判断だったはずの場面」だけ:
| コード | 条件 |
|---|---|
| STAY_FWD=3（stay>0.5） | 走り込む役に選ばれた。加点（3×stay）が無ければ別の選手が選ばれていた・ボールが敵陣 |
| STAY_BACK=2（stay<-0.5） | 指示で後ろに残されて走らなかった。残る指示が無ければ走る役の筆頭だった・ボールが敵陣 |
| FREE=4（free>0.5）／KEEP=6（free<-0.5） | 領域の余白の指示が無ければ、動きの目標が領域の枠で 3m 以上違っていた（ゾーン配置のとき） |
| MARK=5（mark 指定） | 指名した相手に、持ち場から 15m 以上離れて、ボール 25m 以内で付いていった |
- 同じ選手・同じ種類の最小間隔 `CUE_INSTR_GAP`（cue.js）= 36000 tick（30分）で、1試合の回数を抑える。
- 実行の分岐は変えていない（`m.cues` が有効なときだけ、指示で残された選手の `sc` を計算して吹き出しを出す。選ぶ結果は同じ）。

## 確認したこと
- 新しい試験 `instr:`（tools/test.js）: t=0 の変更 = 最初から同じ指示と同じ digest／途中変更→snapshot/restore で同じ／記録（最初の入力 + changes）の再生で同じ／交代の前後／不正は例外で入力不変／吹き出しのオン/オフで同じ digest・5種の吹き出しが出る。
- `node tools/instrcue.js 8`（新規。8試合・1人ずつ）: 1人・1試合あたりの吹き出し: STAY_FWD 2.1〜3.3／STAY_BACK 3.8〜4.0／FREE 3.8（中盤。前線の選手は 0）／KEEP 3.4〜4.0／MARK 3.9〜4.0（目安 1〜4。間隔の上限に近い）。SHOOT は 0.5〜3.1。`node tools/instrcue.js 12 check` で digest 不一致 0（最初の版の測定で確認済み）。
- 結果（npm test・sim・freeze）は末尾。

## サクセス側へ（サクセスの担当が足すもの）
- 保存する `replay.input.changes` に `type:'instr'` が入る。**`sim/success/check.js` の changes の検査と、保存形式の版は、サクセス側が入ったあとで直す**（今回は `sim/success/` を触っていない。形式の変更が要るなら SHO に聞く）。
- 画面: 「指示」タブの変更ボタンから `session.instr(slot, {stay, shoot, free, mark})` を呼ぶ（null で解除）。例外のメッセージは検査の文言。
- 成果の判定: 吹き出しは `CUE.INSTR`（`[t, 5, チーム, 選手, コード, 補助]`）。コード 1〜6 = SHOOT・STAY_BACK・STAY_FWD・FREE・MARK・KEEP（1試合の最大回数は間隔のため約3〜4）。吹き出しは `enableCues` が有効なときだけ記録される（`MatchSession` は有効にしている前提）。FREE は前線の選手では出にくい（領域が広く、枠に当たらない）。
- 注意: 指示を替えた選手が交代すると、新しい選手は指示なしに戻る。

## 未解決・SHO への相談
- 吹き出しの回数は間隔の上限に近い（条件が緩め）。もっと絞るなら条件を厳しくする（例: 得点に近い場面だけ）。サクセスの遊び心地を見て決めたい。

## 結果（完了）
- `npm test` フル: golden 一致・全件通過（吹き出しの試験の指示の組み合わせだけ直して再実行し通過）。`node sim/test/run.js`: PASS（9グループ）。`node tools/freeze.js 40`: 20秒超の固まり 0。
- PR #214 の CI（test）成功・マージ直前に main が進んでいないことを確認。マージ後の Vercel 成功。本番反映あり（結果は変わらない）。
- 未確認: 実機（スマホ）での動作。①新特性・④B29 は未着手（SHO 決定）。
