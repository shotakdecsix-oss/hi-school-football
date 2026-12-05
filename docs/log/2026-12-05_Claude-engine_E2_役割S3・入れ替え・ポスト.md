# 作業メモ: 2026-12-05 Claude-engine E2（役割 S3・入れ替え B10・ポスト／バー B8）

- 状態: 完了（PR #289 を squash でマージ・Vercel 成功を確認）
- 担当範囲: `engine/`（match.js・ball.js・brain.js・stats.js・extreme.js・consts.js）・`tools/`（test.js・新しい測定）・`docs/`
- ブランチ: `ai/claude-engine-e2-roles-swap-post`
- 目的: 役割の選択 S3（試合中の役割の変更・退場時の役割）、B10 試合中の入れ替え入力、B8 ポスト・バーの跳ね返り。画面（G6）は別担当。

## 範囲の現状（着手時）
| 項目 | 着手時 | 今回 |
|---|---|---|
| No.22 S1・S2（`data/roles.js`・`teams[k].roles`） | 済（v41） | 触らない |
| No.22 S3（`zones` の変更に `roles`・`abs`、`zones10[持ち場].roles`） | 未 | 実装（使わなければ結果は変わらない） |
| B10 入れ替え（設計書 §5・S4） | 未 | 実装（同上） |
| B8 ポスト・バー | 未（枠に当たると場外扱い） | 測定→修正（結果が変わる） |

## 入力の形（画面・sim 担当向け）
- 役割の変更: 既存の `{ t, k, type:'zones', zones?, gone?, roles?, abs? }`。`roles`＝変更後の全体 `{ スロット(1〜10): 役割id }`（省略＝そのまま。CB・GK の枠は変えられない）。`zones` を省いて `roles` だけなら、標準の表＋役割の差分（`roleZones`）。`abs`＝`{ スロット: 能力32個 }`（新しい役割での能力。その枠の次の交代・入れ替えまで有効）。API: `setZones(m, k, zones|undefined, gone, { roles, abs })`。
- 退場時の役割（試合前の入力）: `teams[k].zones10[退場する持ち場] = { att, def, roles? }`。1人目の退場のとき、その役割になる。
- 入れ替え: `{ t, k, type:'swap', a, b, ab? }`（a・b＝持ち場 1〜10、a≠b。`ab = [新しく a に立つ選手の能力, 新しく b に立つ選手の能力]`、省略＝その選手の入力のまま）。API: `setSwap(m, k, a, b, ab)`。実行は交代と同じ「次の中断」。持ち場（役割・領域）はそのままで、立っている選手だけが入れ替わる。交代の枠・機会は使わない。記録 `[t, EV.SWAP(18), k, a, b, 実行できたか]`。実行できない（GK・退場者・離脱の怪我・倒れている）ときは 0 で何も変えない。
- 出場者の符号 `N[I.OCC+i]`: -1＝自分の持ち場の先発・0以上＝控え・**-2 以下＝入れ替えで別の持ち場の先発 j が立つ（-2-j）**。画面・sim で `OCC` を読むときは注意。

## 変えたファイル
- `engine/match.js`: `setupForm`（陣形・役割から決まる値を切り出し）・`zoneChange`（`roles`・`abs`）・`setZones` の第5引数・`applyZones`/`refreshZones`・`redRoles`（`zones10.roles`）・`swapPlayers`/`setSwap`/`swapCheck`・`occPlayer`/`rebuildAbx`/`putAbx`・出場者の符号の拡張・`m.post`/`m.bh`。
- `engine/ball.js`: 枠の当たり（`post`・`hits`）。`engine/brain.js`: `predictBall` も同じ式。`engine/consts.js`: `EV.SWAP`・`OCC` の説明・版 55。`engine/stats.js`・`engine/extreme.js`: 入れ替え後の選手の特定。
- `tools/test.js`（`e2`・`e2b`・`post` を追加、`traits` の種探しを堅く）・`tools/post.js`（新規）・`tools/golden.json`・`data/selfcheck.js`・`game-sw.js`（PWA 資産）。
- `docs/`: 台帳・設計書 §9・版の記録 v55・CLAUDE.md（索引・変更の種類）・この作業メモ。

## 確認したこと
- S3・S4（コミット1）: golden 不変（ENGINE_VERSION 54）・`npm test` フル全部通過。
- B8（v55）: `node tools/golden.js --write`・`node sim/test/refreshPwa.js`。`npm test` フル 118件中、`traits`（種 6 が 7分まで切れ目なし＝種頼み）だけ落ちたので種を探す形に直し、単体で通過を確認（ほかは全部通過）。`node sim/test/run.js` 通過。
- 目安（種 100000〜）: 標準どうし 得点 3.1・能力差3 勝ち点率 78.7%（v54 同じ種 77.7%）・高プレス対標準 43%・固まり 0・style 外れ 0→2（境目の入れ替わり。値は同水準）。
- B8 の測定: `node tools/post.js 200 1000`（結果は版の記録 v55）。

## 未解決・SHO への相談
- 画面（G6・S5）: 入れ替えの操作・役割選択・`EV.SWAP` の表示・`OCC ≤ -2` の扱い。sim は `abs`・`ab` を `bySlot`/`byRole` から作る必要あり。
- 能力差3 の勝ち点率は v54 の時点で 78%（目標 83%）。B8 のせいではない（同じ種で v54 も 77.7%）。別件。
- PK戦は枠なしのまま（PK の結果判定が `stepBall` のイベントに依存するため）。

## 次にやる人への引き継ぎ
- G6: `setZones(..., { roles, abs })`・`setSwap(m, k, a, b, ab)` を呼ぶ。入れ替え後の出場者は `m.N[I.OCC+i]` と `EV.SWAP` で分かる。
