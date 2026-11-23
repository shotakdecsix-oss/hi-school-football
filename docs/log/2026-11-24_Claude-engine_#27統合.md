# 2026-11-24 【エンジン】#27（3D観戦の動作同期・接地・キック接触）の統合

## 結論
PR #27（ai/chatgpt-match-motion）を、先に入った #56（GKの飛びつきの描画）と両立させて main へ統合した。engine/ は無変更（golden 不変・ENGINE_VERSION 40）。

## 衝突の解き方（render/view3d.js・sim/test/run.js・game-sw.js）
- import 行: 両方残す（downAt/applyDownPose・gkdive.js・motionClock/advancePose・createFootwork）。
- 向き `p.h` の更新: #27 の `adt`（ゲーム時間の刻み）で更新。ただし飛びつき中（`p.pose.plan`）は #56 どおり向きを固定。
- 描画の順: 倒れ（`downAt`）なら `p.pose/kick/touch` を消して倒れ姿勢（`applyDownPose`）を最後に当てる。`feet.update`（足の IK）は倒れ中・飛びつき中は呼ばない（#27 側も `p.pose`・`p.touch>0` で戻る）。
- 飛びつきの姿勢時間は #27 の `advancePose(q, ゲーム秒, 実秒)` で進める。
- ボールの位置: #56 の `gkHeld`（セーブ後、見た目の手へ）を先に判定し、なければ #27 の接地・キック接触の位置。
- sim/test/run.js: 両方の import 一覧と `matchMotion.js` を残す。game-sw.js は `node sim/test/refreshPwa.js` で再生成（157 assets）。

## 確認
- ヘッドレス Chrome（seed 1）: GKの飛びつき（セーブ・失点・正面。tools と同じ3場面）は #56 のまま。倒れ（ファウル後 約2.6秒倒れたまま）・走り・キック・10倍速（20秒回して JS エラーなし）。
- `node sim/test/run.js` 全通過（描画時刻・接地・キック接触 0.000000m を含む）。
- フル `npm test` の結果は PR に記載。

## 未確認
- ソフトウェア描画（約5FPS）のため、足の IK と飛びつきの細かい見た目（足の接地の滑り）は実機のスマホで目視が要る。
- 10倍速は間引き表示のため、飛びつきは出ない（従来どおり）。
