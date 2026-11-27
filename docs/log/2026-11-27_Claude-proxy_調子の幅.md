# 2026-11-27 Claude(機能代行) 調子の補正幅を 80〜120% に（ブランチ ai/claude-proxy-condition）
## 現状（変更前）
- 調子 `play.cond.form` は整数 -3〜+3 の7段階（中立0）。毎日の練習処理（sim/training.js processTrainingDay）で、目標 hash%7-3 へ (form*2+目標)/3 の割合で近づく。「調子を上げる」行動（playerMood）は +2（上限3）。
- 補正: `conditionFactor`（training.js）が (1+form×0.01)＝97〜103% を能力に掛ける。掛ける所は sim/friendly.js `engineAbilities`（prepareFriendly・prepareOfficial 共通）→ 0〜20 に丸めてエンジン入力へ。
- 自動選出 `selectionScore`（friendly.js）は 1+form×0.03（±9%）で、試合での効きとは別。
- 表示: 名前の横の矢印（5種）と「➡️100%」（旧は 100+form）。設定の見方の説明に「±3%」の記述は無かった。
## 変更
- sim/condition.js（新規）: FORM_RANGE=0.2（旧 0.03 相当に戻すときはここだけ）。1段階 =0.2/3≒6.67% → 80・87・93・100・107・113・120%。遷移の仕組みは不変。
- ラベルの％は同じ式（formPercent）。見方の説明に「能力が80〜120%で試合に出ます」を1文追加。
- 自動選出の調子の重みは旧のまま（FORM_SELECT=3%/段階）。試合の効き（約半分の重み）。調子-3の主力が外れないことをテスト。
## エンジン入力の範囲（読むだけ・変更なし）
engineAbilities が min(20,max(0,…)) で丸める（sim側）。エンジン（createMatch/setPlayerAb）は能力の範囲を検証せず例外なし。×1.2 で 20 を超える分は丸めで頭打ち（能力17以上の選手の調子+3は上乗せが削られる）。×0.8 で 1 未満は 0 以上なので問題なし。
## 他校・簡易モデル
他校の試合・世界の強さ（powerOf・coach.js ownStrength・roleScore）は調子を使っていない。よって世界の波乱の割合・worldAbility は変わらない（調子が効くのは自校のエンジン試合のみ）。
## テスト
sim/test/formRange.js（新規）＋ run.js ＋ test:quick。
