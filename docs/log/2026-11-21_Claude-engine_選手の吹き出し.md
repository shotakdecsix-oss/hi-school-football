# 選手の吹き出し（演出キュー）2026-11-21 Claude-engine

SHO「試合表示の中で、選手のプレー選択・特性・武器の発揮を、選手からの吹き出しで演出したい」。場面は 特性・武器／プレー選択／気質・個人指示／ゴール・ファインプレー の全部。データはエンジンが記録する。

## しくみ
- `engine/cue.js`（新規）: **演出キュー**。試合の状態ではない（digest・snapshot の対象外）・既定オフ。`enableCues(m)` で記録開始、`drainCues(m)` で溜まった分を取り出す。形は `[t, 種類(CUE.*), チーム, 選手, コード, 補助]`。試合の結果には影響しない（試験 `cue:` で digest 一致を確認。golden・ENGINE_VERSION 37 のまま）。
- 記録する場面: プレー選択（`decide.js` の実行直前 `cuePlay`: シュート・スルーパス・クロス・ロングボール・クリア・ワンタッチ・前へのパス・ドリブル）／特性の発揮（run_behind・long_shot・one_touch・cut_in・hold_ball・long_feed・free_kick・pk_master・long_throw・body_block）／気質（applyMood: clutch・late_hero・big_stage・big_stage_weak・inspire）／個人指示 shoot／結果（ゴール・セーブ・ブロック・タックルで奪う）。同じ選手は 2 秒・同じ種類は 6 秒（目安）あけて出す。
- `data/cues.js`（新規）: 文言と優先度。`bubbleOf(キュー)` → `{text, style, pri}`。2D/3D 共通。
- `render/bubbles.js`（新規）・`render/view3d.js`: 3D の吹き出し（頭の上・カメラの向き・同時 3 つまで・優先度の低いものから消える・1.7 秒）。API: `view.addCues(drainCues(m)の結果)`・`view.clearCues()`。確認は `tools/viewer3d.html?traits=1`（特性・指示を全員に配る）。

## ChatGPT へ（ui/ の配線）
- 試合を作ったあと `enableCues(m)`（engine/cue.js）。毎コマ `view.addCues(drainCues(m))` を `setEvents` と一緒に呼ぶ。Worker で動かす場合は、`drainCues` の結果を frame と一緒に転送する。
- 設定で吹き出しの「なし・少なめ・すべて」を選べるようにするなら、`bubbleOf` の `pri`（1 プレー・2 決定的なプレー・3 気質・4 特性・5 結果・6 ゴール）で絞る（例: 少なめ = pri≥4）。
- 2D 表示（render/view2d.js）にも出すなら、同じ `bubbleOf` を使う。


## 追記: 本番画面への配線（Claude が実施）
- `sim/matchSession.js`: `enableCues`／`view()` が `cues` を返す。`ui/match3d.js`・`ui/matches.js`: `cues` を `view.addCues` へ渡す。
- 表示は3Dモードのみ。早送りでは古い（約3秒超）キューは捨てる＝低速（×1〜2）で見やすい。
- `sim/test/competitions.js:113`（固定入力で延長・PK戦）は、この配線の前から失敗（stash で確認）。ChatGPT 側で確認が必要。
