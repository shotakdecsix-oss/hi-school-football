# 2026-11-28 【緊急】他アプリから戻ると試合画面のボタンが効かない（Claude 代行）
ブランチ ai/claude-proxy-matchbtn。engine/ 未変更。保存データ・保存形式・試合の結果は不変。

## 原因（再現済み: `sim/test/matchStatsView.html?mode=bg-dead`）
1. 進行中は計算の要求（`watch`/`advance`）が Worker へ出たまま返事待ち（`locked`＝true・`busy`＝true）。他アプリへ移ると iOS が Worker を止める／終了させ、返事が来ない。`visibilitychange` の自動停止で `running=false` になるが、「再開」は `disabled=busy&&!running` なので**押せない**。`request()` も `locked` で黙って弾く＝交代・指示など `request` を通す操作が全部無反応（「全ボタン表示オンオフ」は `request` を通らない別系統だけが動いた）。
2. 60秒で要求がタイムアウトすると `worker.terminate()` するが、**Worker を作り直さない**。以後の要求は死んだ Worker へ出て毎回 60秒待ち→エラー。実質、画面を閉じるまで復帰しない。
3. 3D: `webglcontextlost` で `st.lost=true`・エラー表示が出るだけで、`webglcontextrestored` を受けない＝描画が戻らない。

## 追加報告（SHO: ダブルタップで効きが戻る）への対応
洗い出し: document/window への入力リスナーは無し（AudioContext・Wake Lock・`{once:true}`・キャプチャ登録も無い＝最初の操作を待つ処理は存在しない）。入力のリスナーは3D の canvas（`render/view3d.js` の pointerdown/move/up/cancel・wheel）と `ui/match3d.js` の空き地タップ（pointerdown/up）だけ。
**1回目のタップを吸う原因（有力・実機未確認）**: 3D の `onDown` は `setPointerCapture` して指を `ptr`（Map）に入れ、`onUp` で消す。他アプリへ移る間に指が離れると pointerup/cancel が届かず、古い指と**古いキャプチャが残る**。iOS は指のIDを使い回すため、戻ったあとの最初のタップが canvas に吸われ（ボタンにも click が届かず）、canvas の「空き地タップ＝操作を隠す/出す」だけが動く＝報告の「全ボタン表示オンオフだけ動く」。2回目で pointerup が来て状態が消えるので効く。さらに、止まっていた 260/340ms のタイマー（選手選択・空き地タップ）が戻ってから遅れて発火し、操作を隠す切り替えを起こし得る。
- 直し: `render/view3d.js` に `resetPointers`（キャプチャ解放・`ptr` 全消去・タイマー消去）。`visibilitychange`・`pagehide`・`pageshow`・`blur`・`focus` と、**新しい1本目の指（isPrimary）が下りたとき**に実行。`lostpointercapture` で指を削除。`ui/match3d.js` の空き地タップの状態・タイマーも同じタイミングで捨てる。確認用に `view.pointerCount()`。
- 試験 `bg-touch`: 指が下りたまま hidden→visible → 古い指が 0 になる・1本目の指で古い指を捨てる・2本指は保たれる・戻った後の1回目のタップで空き地タップが効く。※ヘッドレスは合成ポインタ（実機のタッチ・iOS のID使い回しは模擬できない）。

## 直したこと（Worker・3D）
- `ui/matches.js`: 戻ったとき（`visibilitychange` visible・`pageshow`・`focus`）に Worker へ `ping`（4秒）。返事が無ければ**作り直し**（`recover`: 最後に見えていた `view.input`＝最初の入力＋changes から `start`→同じ tick まで `advance`。決定性で同じ位置・同じ状態。統計も同じ）。応答待ちの印（`locked`・`busy`）は必ず解放。停止状態で復帰し「再開」で続けられる。タイムアウト・Worker の死は `e.dead` で、`request` が自動で `recover`（以後の要求も正常）。
- `sim/matchWorker.js`: `ping`。
- `render/view3d.js`（最小）: `webglcontextrestored` で描画再開＋`onRestored`。`ui/match3d.js`: 復帰したらエラー表示を消す。
- 一時停止中・結果表示中も同じ経路（生きていれば ping は即返り、何も変わらない）。

## 試験
- `sim/test/matchRecover.js`: 作り直した試合が同じ位置・状態・統計・続きになる。
- `matchStatsView.html?mode=bg-alive|bg-dead|bg-gl`（captureHandoff `matchStatsView bg`。667・844）: 進行中に hidden→visible→「再開」で時計が進む・上に別要素が無い・交代が開く。Worker 応答なしは戻って約4秒で再開可（修正前は 30秒待っても不可）、WebGL 喪失→復元でも同様。
## 未確認
実機 iOS の PWA（バックグラウンドの挙動はヘッドレスでは模擬）。長時間（1分以上）・結果表示中は SHO に確認してほしい。
