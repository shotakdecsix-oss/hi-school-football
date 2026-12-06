# E3 設計メモ（2026-12-05。読むだけ。engine/ は未編集）

## 状態
- main（a516ca2）に B29-E 無し（PR・open PR とも該当なし）。マージされるまで engine/ は編集しない（match.js・decide.js・brain.js の衝突回避）。
- 待ちの間にできること: 読む・本メモ・測定道具の下書き（tools/ は engine/ 外）。

## 現状（読んだ範囲）
- `engine/ball.js` の `stepBall(F,o,h,dead,post,hits)`: 状態は F[o..o+5]＝x,y,z,vx,vy,vz のみ。回転なし。空気抵抗 `C_AIR`=0.0135、`K_ROLL`=0.5、`E_BOUNCE`=0.6、`BOUNCE_H`=0.75、SUB=4。
- 呼び出し元: match.js:827（実行）、brain.js:63（predictBall。`m.post` を渡す）、decide.js:44・366（見込み）、pk.js:152。**シグネチャを変えると全部に波及**。
- geom.js: `lobPlan`/`lobRange`（浮き球の初速を二分法。空気抵抗つき、打ち出し角固定 35.5°）と `groundPass` が AI の見込みの式。実行側と同じ式にする鉄則の対象。
- sim/players.js:166 に `body.foot`（left/right）・`body.weak`（2〜8）が既にある。engine への入力は未接続。

## E3-a 設計案（B29-E 後に着手）
1. 回転 ω（横 wz=カーブ・縦 wy=トップ/バック）を F に足す（ボール枠を 6→8 など。F_B の並びと snapshot/restore・Digest・selfcheck の対象）。**ω=0 で従来と同一軌道**（golden 不変を先に確認）。
2. マグヌス加速度 a = K_MG × (ω × v)。定数 `K_MG`、回転の減衰 `K_SPIN_DECAY`、地面・バウンドでの回転の扱い（転がりは回転→前進速度に落とす等）は最小限から。
3. `stepBall` に回転を渡す方法: 末尾 F の続き（o+6,o+7）に置けば呼び出し側の引数を増やさずに済む。予測側（brain.js:63・decide.js）は同じ F レイアウトの作業用ボールを使うので、回転もコピーすれば同じ式になる。
4. 入力: 選手ごとの `foot`（-1左/0両/+1右。無ければ従来）・`weak`（逆足精度。無ければ従来）。不正値は createMatch が例外。sim/players.js の `body.foot/weak` → 試合入力の変換は sim 側の入口だけ。
5. 合格: ω=0 で golden 不変（ENGINE_VERSION を上げず確認）→ 回転を使う段階 b で版を上げる。a 単体は結果が変わらない見込み（入力を使わない限り）。

## 測定計画（tools/ に追加）
- a: 回転つきの球の軌道の単体試験（曲がりの量: 20m/s・回転 N rps で 25m 先に横 X m）。ω=0 一致試験。
- b: `tools/fk.js` の得点率（現実 約5〜8%）・`cross.js` の精度・`shots.js` の枠内率。
- d: 雨での球足（転がりの減衰）・風での浮き球の流れ量。

## SHO に確認したいこと
- なし（現時点）。B29-E の担当チャット/ブランチ（`ai/Claude-engine-B37-B29-調査` が関係？）のマージ見込みを知りたい。

## 決定の追加（SHO 2026-12-06）
- カーブは「蹴れる／蹴れない」を特性にする（能力値にしない）。特性 `curve`（「カーブ」）を data/traits.js の後ろに追加。特性なしの選手は意図したカーブをかけない（回転なし）。利き足の足でカーブ・逆足は weak の差。特性の付与（割合・対象）は sim の別の依頼。
- E3-a（#303）= 回転・利き足入力（結果不変）、E3-b（#315）= 特性＋直接FK・CK・クロスのカーブ（ENGINE_VERSION 56）。実績は docs/log/2026-12-06_Claude-engine_E3-a/E3-b。
