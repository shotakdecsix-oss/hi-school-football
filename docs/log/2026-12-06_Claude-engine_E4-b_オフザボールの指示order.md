# E4-b: B64 オフザボールの指示 order（2026-12-06・【エンジン】Claude）

状態: 完了（PR は本文参照）。結果不変（ENGINE_VERSION 57 のまま・golden 不変）。仕様は `docs/design/b29-choice-api.md`「E4-b の追加」。

## 入れたもの
- `changes` の `{ t, k, type:'order', slot, act, x?, y?, j?, dur }` と入口 `setOrder(m, k, slot, act, { x, y, j, dur })`（engine/match.js）。検査は engine/order.js の `orderCheck`（createMatch・setOrder）。
- 行動: `run`（x,y へ）・`behind`（j=0左/1中/2右 の最終ラインの先）・`request`（下がって受ける・要求。パスの価値に +REQ_B）／`press`・`mark`（j=相手の持ち場）・`back`。
- brain.js: `applyOrders`（役割の割り当ての上に重ねる）。order が効く／終わるときは役割の割り当てを作り直す（key に `orderMask`）。
- decide.js: パスの候補の点に `reqBonus`（consider の w に足す。実行・おまかせ・choiceEval が同じ値）。
- 状態は持たない（有効かどうかは changes と m.t から毎回決まる）。

## 試験・確認
- tools/test.js に `order:` 7件（走り込む＋dur の終了・裏へ・要求〔見込み＝実行の加点・頻度〕・寄せる/マーク/戻る・合わない持ち方では効かない・保存→復元→再生・不正入力）。
- `npm test`（フル）全部通った・`node sim/test/run.js` PASS（`refreshPwa.js` で game-sw.js を更新）・`node tools/freeze.js 40` 固まり 0。order を 334 回入れた 1 試合も固まらない（最長停止 0 秒）。
- 要求の加点 REQ_B: 0.05 だと要求した選手へのパスが 57%（通常 11%）で他の判断が消えるので 0.02（32%）。

## 未確認・SHO に確認したいこと
- x,y を絶対座標にしたこと・dur 既定 80・戻る 6m（設計文書の §6）。
- GitHub Actions は枠切れ。手元の試験が正本。
