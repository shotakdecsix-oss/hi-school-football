# 作業メモ: 2026-11-28 Claude-engine ロン毛の後ろ髪・後半と延長の攻める向きの確認

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: render/looks.js・data/faceparts.js・tools/・（ズレがあれば）render/attackdir.js・ui/ の試合画面。engine/ は触らない
- ブランチ: ai/claude-engine-3dfix2
- 目的: SHO の決定: ロン毛の後ろ髪が正面からあごの下に見えるのを直す。攻める向きの表示を後半・延長の画面で確認する

## 変えたファイル
- render/looks.js（hairParts の髪型8＝ロン毛）: 後ろの大きなかたまりをやめ、後頭部はあごの高さまで・左右の束を肩へ・背中の中央に胴より内側の髪。2D（data/faceparts.js）はあごの下に髪が無いので変えていない
- tools/haircheck.js: `chin3d`（あごの下で胴に隠れない髪・顔の前に出る髪を三角形の中の点で数える）を追加
- tools/test.js: `hair:` に全9髪型で chin3d が 0 の確認を追加
- 攻める向きの表示は、ズレが無かったので変更なし

## 確認
- `hair:`・`attack:`・`gkdive:`、`npm run test:quick`（lint・決定性を含む）、`node sim/test/run.js`、`node sim/test/refreshPwa.js`
- ロン毛の前後比較（左右の順は画像内。9髪型×正面・斜め・横・後ろ）: img/2026-11-28_hair-long.png 。旧版はあごの下の点 19 → 新版 0
- 攻める向き（延長まで行く試合を公式の大会規定で再生。ヘッドレス Chrome・ローカルのみ・終了済み）: 前半=右・後半=左・延長前半=右・延長後半=左で、矢印・タッチラインの矢印・色の付いたゴール（相手GKがいる側）が一致
  - 横画面 3D/2D: img/2026-11-28_attack-halves.png（上から前半・後半・延長前半・延長後半）
  - 縦画面 3D: img/2026-11-28_attack-halves-portrait.png（左から同順。上=全景・下=ゴール裏）。本番の試合画面は縦だと「横にしてください」の表示になる（ui/game.css）ので、撮影用に一時的に表示させた

## 未解決
- 校庭の会場でゴール裏カメラにすると、手前の木がゴール前を隠すことがある（今回の範囲外。未修正）

## 引き継ぎ
- なし
