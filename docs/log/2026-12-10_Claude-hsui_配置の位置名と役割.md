# 配置の位置名と役割（表示の不整合の修正＋役割の調査）

- 担当: 【高校UI担当】Claude（Sonnet）（…b342b2）
- 状態: 完了（修正 #483・調査 #482）
- 範囲: 1 修正（ui/・sim/ の表示用の関数。結果は変えない）、2 調査（docs だけ。docs/review/2026-12-10_配置と役割の調査.md）

## 経過
- 2026-12-10 着手

## 原因（確かめた結果）
- カード左上の位置名は sim/friendly.js の slotPositions(formation, shape)。配置があると「近い陣形」（nearestFormation）の枠の名前をスロットの対応で並べていた。近い陣形の枠と配置の列が合わないと、同じ列の2人が CB と CM などに分かれる（例: 3-2-3-2 で守備的中盤の2人が CM・CM、その前の中央が DM）
- 同じ slotPositions が、試合での能力（engineAbilities の位置の適性）・位置の経験・自動選出・浸透率の表示にも使われている
- カード下の「展開DM」「アンカーDM」などは役割ではなく選手のタイプ（能力と本職の位置から。playerTypeShort）。配置があるあいだ役割（pin-role）は出ない（roleOf が null）

## SHO の判断
- 適性も一緒に変える（表示だけでなく、能力・経験・自動選出も配置の位置で数える）（2026-12-10）

## したこと（修正）
- slotPositions(formation, shape) は、エンジンと同じ shapeForm（data/shape.js。既存の陣形と同じ位置ならその陣形のクラス、違えば shapeClasses）のクラスと横の位置から名前を決める。data/shape.js は変えていない。配置が無いときは従来と同じ
- 試合中の画面（交代・体力・スタッツの位置名）にも配置を渡した（matchFitness・substitutions・matchStats）
- 結果: 配置を使う試合で、選手の位置の適性（能力）・位置の経験が配置の位置で決まる。engine/ は不変（ENGINE_VERSION・golden そのまま）。配置の無い試合は不変
- 撮影 tools/posnameshots.mjs（配置 3-2-3-2 あり・なし、戦術と試合前）。画像 img_2026-12-10_配置の位置名/

## 未確認
- 実機は未確認
