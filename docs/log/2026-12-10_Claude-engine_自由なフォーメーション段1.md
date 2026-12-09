# 作業メモ: 2026-12-10 Claude-engine 自由なフォーメーション 段1

- 状態: 完了
- 担当範囲: engine/match.js・data/shape.js（新規）・tools/shapeset.js・tools/shapecmp.js（新規）・tools/calib.js・tools/freeze.js（環境変数 SHAPE）・tools/test.js・game-sw.js・CLAUDE.md
- ブランチ: ai/claude-engine-free-formation-1
- 目的: 入力 teams[k].shape（ベースポジション）から、クラスと6局面のゾーン表を自動で作る。無ければ従来と同じ（golden 不変・ENGINE_VERSION 62 のまま）。
- 作ったもの:
  - data/shape.js: checkShape（範囲・5m・奥行0.30以下に1人・GK固定）・shapeRows/shapeName（名前）・shapeClasses（G〜F）・nearestFormation（最短の対応）・exactFormation・shapeForm・genZones・shapeZones・formationShape。
  - 表の作り方: genzones の `--eq --v21 --rows 10` → 5×6 へ変換（render/zoneedit.js の cellsTo6）。**元の4陣形（4-4-2・4-3-3・4-2-3-1・3-5-2）の手書きの表と完全に一致**（v21/v23 の作り方）。最初に試した 6行で直接当てはめる版は 4-3-3 で 38.9% と弱かったので不採用。
  - engine: shape があれば setupForm・initZones・試合中の setZones（表を省いたとき）が shape を使う。既存陣形と同じ位置ならその陣形のクラスと手書きの表。roles・zones10 の roles・試合中の roles/abs と shape の併用は例外。
  - 層2への備え: shape と zones の併用は成り立つ（表は zones、位置とクラスは shape）。試験あり。
- 確認したこと:
  - 試験 `shape:`（11陣形の名前・クラス・近い陣形・表・digest 一致、極端な配置の名前、不正入力の例外、保存→復元、shape＋zones）。`npm test`（フル）全部通った。`node sim/test/run.js` PASS（refreshPwa 後）。
  - 測定は報告（PR の本文）を参照。
- 未解決・SHO への相談: 3バック系が 4-4-2 に強い傾向（自動の 3-4-3 対 手書き 4-4-2 で 63%。既存の性質の可能性）。追加の7陣形の表（genzones 既定の下書き）より自動の表が 4〜9pt 弱い。
- 次にやる人への引き継ぎ: 段2 は画面（タップで配置）・保存（保存形式の変更は SHO の承認）・名前の表示。sim の浸透率・適性は nearestFormation の名前で引く想定。
