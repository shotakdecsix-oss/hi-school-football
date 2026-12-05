# 作業メモ: 2026-12-06 Claude-success キャンプ画面のスクロール修正

- 状態: 完了
- 担当範囲: `ui/success.css`、この作業メモと画像
- ブランチ: `ai/claude-success-camp-scroll`
- 目的: iPhone 横画面（844×390）で、サクセスのキャンプ画面の右の列が下にスクロールできず「今週を練習する」に届かない不具合の修正。

## 原因（画面で確認）
1. キャンプの右の列は `<section>` ではなく `<div>`（練習メニュー＋スタイルの2枚を包む）。`.sx-two > section` にしか `overflow:auto` が無く、右の列にスクロールの仕組みが無かった。
2. `.sx-two` の行の高さが決まらず、高い右の列に引っぱられて左の section まで画面より高くなり（左 579px、画面の枠 345px）、`overflow:hidden` の親で切れていた。
3. 試合前・週の練習・試合後・オフなど、ほかの `.sx-two` は子が全部 `<section>` で、もともと列ごとにスクロールできていた（キャンプの試合前で確認）。

## 修正
- `.sx-two` に `grid-template-rows: minmax(0, 1fr)`（行の高さを枠に合わせる）。
- `.sx-two > section` を `.sx-two > section, .sx-two > div` にして `overscroll-behavior: contain`・`-webkit-overflow-scrolling: touch` を足す。

## 確認（Chrome ヘッドレス、844×390、タッチ、スケール3）
- 画像: `img_2026-12-06_camp_scroll/`（before_camp / before_camp_bottom = 修正前。after_camp / after_camp_bottom = 修正後。after_campPre_bottom = 試合前の下端）。
- 修正前: 右の列の高さ 581px に対し表示 581px のまま（scrollTop が動かない）。指示系の1行目で切れていた。
- 修正後: 右の列 scrollHeight 581 / 表示 329、下端まで動き、「軽め／通常／強め」「今週を練習する」と「プレースタイル」のカードが見える。左の列は全部収まり「特性 0/3：なし」まで見える。
- 確認した画面: キャンプ、キャンプのまとめ（`.sx-body` 単体で問題なし）、キャンプ最終週の試合前（修正前から両列スクロール可、修正後も同じ）。
- 試験（#298 取り込み後）: `npm run test:quick` 全部通過／`node sim/test/refreshPwa.js` で PWA 資産を更新（game-sw.js）してから `node sim/test/run.js` 全部通過（SIM_EXIT=0）。GitHub Actions は無料枠切れ（1/1 まで）で失敗するため、手元の試験が正本。

## 未確認・未解決
- 週の練習・試合後・シーズン総括・オフの画面は、ヘッドレス環境で試合の計算が終わらず撮れていない（撮れたのはキャンプ〜試合前まで）。構造は同じ（子が全部 `<section>`）で、行の高さの指定を足しただけなので悪化しない見込みだが、画像では未確認。
- 実機の iPhone（Safari）でのスクロールの確認が必要（ヘッドレス Chrome とは慣性スクロール・アドレスバーの出入りが違う）。

## 次にやる人への引き継ぎ
- 実機で、キャンプの右の列を指で下までスクロールできるか、週の練習・試合後・オフの画面が切れていないかを確認する。
