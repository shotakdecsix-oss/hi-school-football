# 作業メモ: 2026-12-23 Claude 選手の顔 B案の組み込み

- 状態: 完了（マージは SHO の承認待ち）
- 担当範囲（触るフォルダ・ファイル）: ui/portrait.js、data/faceart2d.js（新規）、ui/entrance.js・retirementArt.js・trainingScene.js、tools/haircheck.js・test.js（2D の髪の確認）、game-sw.js
- ブランチ: ai/claude-face-b（B235 の設計 docs 2コミットの上に作ってあるので、PR に含まれる）
- 目的: 2D の顔を docs/design/gemini/17 の案B「陰影しっかり」にする（SHO 決定）
- 変えたファイル: 上記。data/faceparts.js・engine/・保存形式・render/looks.js は変えていない（番号の割り当て・乱数は同じ）
- 描き方: 30px 以下は簡易描画（グラデーション・艶・毛流れ・二重などを省く）。SVG の id は通し番号。後ろ髪は服より奥（Portrait 以外は、あご下の真ん中を切り抜いて重ねる）
- 案の HTML から直した点: 髪の毛流れの道に余分な `}` が39か所あった。ツンツン髪2種は頭の地肌が出ていたので束の根元を上げた
- 確認したこと:
  - 全部品×表情5段・髪型18×顔の形5（475件）と 24／52／大きい表示: 道のエラー・NaN・id の重複 0（Chromium）。画像は img_2026-12-23_face/
  - 画面: 本体の選手一覧と戦術、引退の日・入部発表・マネージャー・練習の絵（部品単体に見本データ）
  - `node sim/test/syntax.js`、sim の trainingScene・hsReveal・success・successAlumni・talkView・playerDetail・cutIn・shirtNumbers・succession・japanWcCards・pro・playtestPolish・barCss・productionPolish・retirementScene、`node tools/haircheck.js`
  - `npm run test:quick` は実行環境の停止で途中打ち切り（完走していない。PR #752 は data/ を含むので全体 CI が回る）
- 未解決・SHO への相談: スマホ実機は未確認。3D の顔は今のまま（2D と髪形・色味に差がある）
- 次にやる人への引き継ぎ: 形と色は data/faceart2d.js。3D は data/faceparts.js の道を使い続ける
