# 作業メモ: 2026-12-13 Claude（データ） B23 歴代カードにプレー特性を入れる（測定まで）

- 状態: 完了（SHO 承認 2026-12-13。#585）
- 担当範囲: data/japanWc*.js、tools/natTrait.js、sim/test/japanWcCards.js、game-sw.js
- ブランチ: ai/claude-data-b23-play-traits
- 目的: SHO 決定の59枚の特性をカードに入れ、代表戦への効きを測る。本番反映は SHO の承認後。
- 変えたファイル: data/japanWcPlayTraits.js（新）、data/japanWcCard.js、data/japanWc2010.js、ui/traitReadout.js・ui/nationalPlayers.js（代表の特性タブを250字以内に）、tools/natTrait.js（新）、sim/test/japanWcCards.js、game-sw.js
- 結果: 表の59枚＋既存の overlap だけの2枚（長友2010・内田2010）＝61枚が特性持ち。最大3個。
- 確認したこと: #581 取り込み後に test:quick・sim/test/run.js とも成功。refreshPwa 済み。B65 指紋は 5f5981005855acb9 のまま（親善の相手・組み合わせ・簡易の得点だけの指紋で、カードの特性を含まない）。npm test（フル）は未実行。実機は未確認。特性タブは844×390で226〜239字（3枚で確認）。
- 測定（node tools/natTrait.js 100、#581 後の能力値、8大会の合算 800試合、前→後）: 得点 1.44→1.46（+0.02±0.06）、失点 1.33→1.35（+0.02±0.06）、勝率 39.3→41.9%（+2.6±2.4）、勝ち点率 47.8→50.1%（+2.3±2.1）。おまかせの名簿は勝ち点率 57.3→65.7%（+8.3±6.5）。大会ごと（n=100）は 1998 +10.0±5.7、2018 -9.0±5.4、ほか +0〜+7。
- 特性1つずつ（ONE=1、外野10人に付ける人工の盤面、n=100、#581 の影響なし）: 勝ち点率の差が2標準誤差を超えるのは late_hero +7.0±2.6 だけ。long_shot -11.7±6.3。finisher は得点 -0.42±0.17。19条件を比べているので偶然の範囲もある。pk_master はこの盤面では差 0（PK が出ない）。
- SHO 承認後の修正（2026-12-13）: 案のメモに合わせて駒野2010・内田2010・長友2010の overlap を外した（data/japanWc2010.js）。特性持ちは59枚（駒野は curve が残る）。人数: captain 8・long_feed 8・big_stage 7・curve 7・playmaker 6・long_shot 5・overlap 5・free_kick 3・pk_master 3・one_touch 3・clutch 3・late_hero 3・inspire 3・target_man 3・link_up 2・finisher 2・run_behind 1・second_ball 1・cut_in 1。
  - 外したあと test:quick・sim/test/run.js（代表の試験を含む）成功、refreshPwa --check 済み。測定は回し直していない（差は2010年の名簿の overlap 3枚だけで影響が小さいため。上の数値は外す前の値）。
- 別の依頼にする（今回は入れない）: (1) 代表戦に試合の重さ（importance）を渡して big_stage を効かせる、(2) 戦術未設定の代表戦で利き足を入れて curve の回転を効かせる。
- 未確認: npm test（フル）、実機。
