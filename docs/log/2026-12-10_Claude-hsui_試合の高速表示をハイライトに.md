# 作業メモ: 2026-12-10 Claude 試合の高速表示をハイライトに・×2・終了まで旗

- 状態: 完了（PR #460）
- 担当範囲（触るフォルダ・ファイル）: `ui/matches.js`・`ui/matches.css`・`ui/lineIcon.js`・`ui/coachHelp.js`・`sim/matchSession.js`（先読みの追加だけ）・`sim/matchPlayback.js`・新規 `sim/matchHighlights.js`・試験。`engine/`・保存形式・試合結果は触らない
- ブランチ: ai/claude-hsui-highlight
- 目的: ×30以上をハイライト1段に置き換え（見せ場の10秒前〜5秒後を ×2 で再生、間は飛ばす）。×2 を足し初期を ×2 に。⏭ を旗＋「終了」に。
- 作業前の確認: main 76a955b に B114（#441）あり。開いている PR は #453（GPT。ui/matches.js の試合前画面1行）・#454（プロ）。SHO が「進める」と回答（試合中の帯とは別の場所）。進行表に「着手」の行は無かった。
- 変えたファイル: `sim/matchHighlights.js`（新規。見せ場の判定・区間のまとめ。決定機は matchReview.js の `isChance`（CHANCE_XG）を使い回し）・`sim/matchSession.js`（`highlight()` を追加。先読みは別の試合 `this.hs`。指示・交代などで先読みを捨てる）・`sim/matchPlayback.js`（`highlight` 引数）・`sim/matchReview.js`（`isChance` を export）・`ui/matches.js`（順送り ×1→×2→×5→×10→ハイライト・初期 ×2・旗＋「終了」・「→ 次の見せ場」と進み具合）・`ui/matches.css`・`ui/lineIcon.js`（`finish`＝チェッカーの旗・`highlight`）・`ui/coachHelp.js`（観戦の説明）・`sim/test/matchHighlights.js`（新規。run.js に登録）・`game-sw.js`（refreshPwa）
- 確認したこと: `node sim/test/matchHighlights.js` 通過（判定の決定性・ハイライト/×1/×2/×5/×10 で記録とスコアが同じ）／`npm run test:quick` 全部通った／`node sim/test/run.js` 通った（約26分）／`node sim/test/refreshPwa.js` OK（main を取り込んだあとも）。**ヘッドレス Chrome の撮影は自動判定で拒否され、未取得。実機は未確認。**
- 待ち時間の目安（PC の Node、1試合）: 全部計算 約2.4〜2.6秒。ハイライトは先読みと飛びで合計約4.7〜5秒、1回あたり最大0.3〜0.7秒（この単位で「→ 次の見せ場」に進み具合を出す）。スマホは遅いので数倍かかる見込み（未測定）。
- 設計メモ: ×2 の再生は 1コマ2tick。見せ場の間は先読みの試合が見せ場を探し、表示中の試合は advance で飛ぶだけ（結果は変わらない）。見せ場が無い試合は最後まで進む（HALF の停止指定は従来どおり効く）。
- 未解決・SHO への相談: 帯の幅（667×375 で校名の「…」が増えないか）と見える字数は未確認。SHO の確認手順は報告に書いた。
- 次にやる人への引き継ぎ: —
