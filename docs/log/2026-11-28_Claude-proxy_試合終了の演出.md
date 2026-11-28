# 2026-11-28 試合終了直後の勝利／引き分け／敗退の演出（Claude 代行）
ブランチ ai/claude-proxy-resultanim。engine/ 未変更・保存形式不変。

- `ui/resultOverlay.js`: `resultInfo`（準備画面で `session.resultInfo`＝大会名・KO・優勝戦か・3年生の名字〔スタメンから最大3人〕・自校ユニ色。保存しない一時情報）、`resultCue`（勝ち・引き分け・敗退／敗戦、PK決着の勝敗）、`ResultOverlay`（紙吹雪＝ユニ色＋白＋金。2.8秒〔引き分けは2秒〕・タップで閉じる）。
- 優勝戦の勝ちは特別版（大きい「優勝！」＋行き先「優勝・全国大会出場」など。`importantMatchCue` の reward を流用）。敗退（KO）は暗い静かな画面＋「大会はここまで」＋3年生がいれば「◯◯にとって、この大会での最後の試合になりました」。リーグの負けは「敗戦」だけ。
- 出る条件: 公式戦（練習試合は `resultInfo` を作らない＝`ui/matches.js` の `practice?null:`。出したければここを変える）・記録の再生や保存済みの試合では出ない・1試合1回・設定「公式戦の終了直後に勝利・敗退の演出を出す」（localStorage `hsf:ui:resultAnim`・既定オン）。reduce-motion では紙吹雪が止まった静止版。
- 未対応（判断）: リーグの昇格・優勝の特別版は、試合の時点で順位が確定したか判定する材料が session に無いので入れていない（必要なら大会終了の報告 compEnd 側で）。
- 試験: `sim/test/resultCue.js`（勝ち・負け・引き分け・PK・優勝・敗退・3年生・練習は出さない・出さない条件のガード）、`matchStatsView.html?mode=result-*`（captureHandoff `matchStatsView result`: 5種×3サイズ＋終了→表示→タップで閉じる＋設定オフで出ない）。画像 docs/log/img/2026-11-28_result-{win,final,draw,lose}-{667,844,932}.png。
