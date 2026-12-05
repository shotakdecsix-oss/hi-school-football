# 作業メモ: 2026-12-04 Claude-success 段階2 Y4-b キャンプの仕上げ

- 状態: 完了（PR #264 を main にマージ・Vercel 成功）
- 担当範囲: `sim/success/`（camp・style〔新規〕・rating・state・week・season・check・consts）・`ui/successCamp.js`・`ui/successApp.js`・`ui/successMatch.js`（練習試合の見出しだけ）・`sim/test/successCamp.js`・`successJoin.js`・game-sw.js。`engine/`・試合開始の経路（matchSession.js・ui/matches.js・ワーカー）・高校の保存は未変更。
- ブランチ: ai/claude-success-stage2-camp-b
- 目的: 設計 §5 の残り（最終週の練習試合・プレースタイル）。保存は版5のまま。

## 決めたこと（設計 §3・§5。※は設計に無く私が決めた所）
- 練習試合: 最終週（重点あり・主人公が怪我でない）に1本。サブ組の90分戦と同じ形式（主人公先発・別クラブのサブ組=強さ−4・エンジン）。`prepareCampMatch`／`advanceCamp(state, played)`（省くと内部で実行）。出場・疲労・怪我・試合経験は本戦と同じ `finishWeek`。
- 評価（その季の初期値）: 採点 8以上 +3・7以上 +2・6以上 +1・それ以外 0。上限は立場の初期値+10・下がらない（※式は私の案）。
- 練習試合の記録は**保存しない**（飛躍と同じ。結果は戻り値で画面に出すだけ）。サブ組・本戦の記録とは別で、check は camp に任意の `style` 印を許すだけ。
- プレースタイル: `hero.style`（保持・標準・直接）。初期値は能力の傾向（保持=PAS・TRP・VIS・DEC、直接=SPD・ACC・LNG・OFF の平均差。母集団の偏り −15 を引いて ±10。300人で 標準165・保持66・直接69）。
- 効き: ①評価の初期値 一致+5・不一致−5・**標準は 0**（※旧セーブは style が標準なので従来と同じ）。入団時・年度更新・スタイル変更で加減 ②得意スタイルが重い場面（STYLE_WEIGHT>1）の練習は成長×1.1 ③変えた直後3節は評価の増えが半分（正の項目だけ・切り上げ。下がる分はそのまま。`hero.adapt` を毎節 −1。無いセーブは 0 扱い）。
- スタイル変更: キャンプの1週を使う（`startStyleWeek`）。その週は練習の場面なし（意識・習得ゲージは進まない）。最終週に使っても練習試合は行う。
- 保存: 版5のまま。追加項目は `hero.adapt`（任意）と `camp.style`（任意）。
- 試験: 既存の `success*.js` は、入団・オフのあとのキャンプを `successJoin.js` で飛ばし、評価を立場の初期値に戻す（スタイル相性は successCamp.js で試す）。

## 確認したこと
- `node sim/test/successCamp.js`: 11件通過（練習試合・評価の式・実エンジン1本・スタイル3つの効き・adapt・旧セーブ・保存→復元）。
- `node sim/test/run.js`（PASS 9 core groups。#263 取り込み後に再実行）・`npm run test:quick`・`node sim/test/refreshPwa.js`（263 assets）・PR の Actions（test）: 通過。
- 未確認: スマホ実機・ブラウザでのキャンプ画面（スタイル変更・練習試合の導線）の操作。練習試合は `ui/successMatch.js` の見出しと `successApp.js` の導線のみ変更し、試合開始の経路（matchSession.js・ui/matches.js・ワーカー）は触っていない。
## 未解決・SHO への相談
- 練習試合の評価の式（採点 8/7/6 以上で +3/+2/+1）とスタイルの標準=効きなしは私の案。
- 練習試合・飛躍の結果は保存しない（再読み込みで結果画面は出ない）。
## 次: Y5（試算ツール・較正）
