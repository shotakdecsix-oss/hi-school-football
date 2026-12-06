# E3-c 球の回転・曲がる軌道の表示（見た目のみ・結果不変）— 作業メモ

- 状態: 完了（PR #324 を squash マージ・Vercel 成功。main 取り込みで #321〜#323 の game-sw.js 衝突を 2 回解消）
- 担当範囲: render/ballspin.js（新規）、render/view3d.js（呼び出し 数か所）、tools/（確認用）、docs/log/。engine/・sim/・data/ は触らない
- ブランチ: ai/claude-engine-E3c-ballspin
- 目的: 球の回転（横回転 ws・縦回転 wt）が見える／曲がるキックの直後に数秒だけ軌跡の尾を出す。軽い画質では尾を省く
- 決定（SHO 2026-12-06）: 案C。ω が渡されればそれを使い、無ければ軌跡から推定。今回の PR は推定で出す。frameLite への ω 追加（案B）は E4-a のあとに別の小PR（SHO が依頼）

## 受け取り口（ω が後から渡されたとき、コードを直さず正確になる）
- コマ（frame / frameLite の返り値）に `spin`: `Float32Array(2) = [ws, wt]`（rad/s）。定義は engine/ball.js と同じ（F_B+8・F_B+9 の値そのもの）。ws > 0 = 進行方向の左へ曲がる（鉛直軸）、wt > 0 = トップスピン（進行方向に直角な水平軸。< 0 = バックスピン）。
- `render/ballspin.js` の `createSpinEstimator().feed(frame)` が `frame.spin` を見る。あれば推定せずそれを使う（exact）。無ければ軌跡の3コマから逆算。

## 実装
- `render/ballspin.js`（新規）: `createSpinEstimator`（three に触れない推定。3 コマの加速度から重力・空気抵抗を引いた残り＝マグヌスを逆算して ws・wt を出す。触れた＝残りが A_MAX 超なら 0 に戻す。連続 3 回しきい値を超えて初めて「回転あり」）と `createBallSpin`（回転で球を回す・尾）。
- `render/view3d.js`: import 1 行・`createBallSpin` 1 行・球の回転の行（`bsp.step(...)` が true なら回転で回し、false なら従来の転がり）の 3 か所だけ。
- 回転の見せ方: 回転あり（|ws|≥12 または |wt|≥14）で空中のとき、球を ω の軸で回す（描画は 45rad/s で頭打ち）。回転なしは従来どおり。向きは「描画の世界でマグヌスの力が物理と同じ向き」を `tools/spincheck.js` が 27 通りで確認（エンジン→描画は y と高さの入れ替え＝鏡映なので、軸ベクトルの符号が反転する）。
- 尾: 回転ありの間、球の位置を 0.5m ごとに記録し線分（同梱の three に Line は無く LineSegments）で描く。画質 低=なし・中=1.6 秒・40 点・高=2.6 秒・70 点。時間は試合の tick で数える（一時停止・早送り・巻き戻しで崩れない）。結果・再生・保存に影響しない（frame は読むだけ）。
- 確認用: `tools/spincheck.js`（推定と本当の回転の突き合わせ）・`tools/spinfind.js`（回転のあるキックを探し、曲がる向きを確認）・`tools/spinshots.mjs`（viewer3d を撮る）。`tools/viewer3d.html` に `?curve=R|L`（全員に特性「カーブ」と利き足）を追加。

## 確認
- tools/spincheck.js 6 試合（種 100000〜）: 回転ありの空中 6283 コマで、向き一致 95%・|ws 誤差| 中央 0.9rad/s（90% で 17.5）・相対誤差 中央 −0.6%・「回転あり」と判定 88%（蹴った直後 約 0.15 秒と、触れた直後が外れる）。回転なしの空中 3.9 万コマで誤判定 0.2%（ほとんどが触れた直後の 1 コマ）。コマ間隔 2tick でも同程度（向き一致 90%）。縦回転 wt は E3-b が与えないので 0 のまま（誤判定なし。トップ／バックを与える蹴りが入ったら精度を測り直す）。
- exact の経路（frame.spin を渡す）: 本当の値と完全一致。
- tools/spinfind.js: 回転のある飛行の曲がる向き（初速の向きからのずれの符号）と ws の符号が一致 92%（右足 183/199・左足 178/187。残りは途中で触れた球）。
- 撮影（ヘッドレス Chrome・画質 高・中継の背後カメラ）: 右足の直接FK（種 100000・tick 71735。ws=+33＝左へ約 2.0m 曲がる）と左足（tick 36825。ws=−35＝右へ約 5.4m）で、球の後ろに曲がる尾が出ることを確認。画質 低は尾なし・中はエラーなし。
- `npm run test:quick` 110 件すべて通過（975 秒）。
- `node sim/test/run.js` PASS（main #322 取り込み後・refreshPwa 後）。そのあと #323・#326 を取り込んだ分（game-sw.js と国の強さ表）は refreshPwa と `node sim/test/nations.js` のみ確認（全体の run.js はマージ後に別途）。GitHub Actions は枠切れ（手元が正本）。

## 未解決・引き継ぎ
- 縦回転 wt（トップ／バック）は E3-b が与えないため、推定の精度は未測定（横回転 ws だけ測った）。wt を与える蹴りが入ったら tools/spincheck.js で測り直す（`THR_WT`・`A_MAX`）。
- frameLite の ball に ω を足す小PR（案B）が入ったら、コマに `spin: [ws, wt]`（Float32Array(2)）を付けるだけで ballspin.js は自動で exact に切り替わる。
- 球の回転の見え方（アニメの速さ・尾の太さ）は実機（スマホ）の 60fps で未確認。ヘッドレスは約5FPS で姿勢と軌道だけ。
- 戻し方: render/view3d.js の `bsp.step(...)` の行を従来の転がり 1 行に戻す（または `BS.THR_WS`・`THR_WT` を大きくして回転ありと判定させない）。
