# 作業メモ: 2027-01-01 Claude-success 線を引いてプレー: 止まる回数を後半に残す

- 状態: 完了（PR・未マージ）
- 担当範囲: sim/success/match.js、sim/test/successChoice.js、game-sw.js（engine/ は不変）
- ブランチ: ai/claude-draw-halves（ai/claude-draw-fix6 の上）
- 決定: SHO 2027-01-01 案A。回数の総数は増やさず、後半に攻撃・守備を最低1回ずつ残す。後半に該当場面が無ければ出ない。途中出場は残り時間に合わせる
- 変更: 前半は「上限 − 1」まで（`halfCap`）。前後半の替わり目で止める設定を入れ直す。画面の n/上限 は全体の回数のまま
- 補足: 前半の途中出場で上限が1回の場合、その1回は後半になる
- 確認: successChoice（前半の上限、後半に出る、「見る」「結果だけ」の結果が不変）・successPlayFix・pwa・syntax
- 未確認: 実機・本番
