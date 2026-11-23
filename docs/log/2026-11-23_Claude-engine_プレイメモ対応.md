# 作業メモ: 2026-11-23 Claude（エンジン担当）プレイメモ対応

- 状態: 完了（SHO の確認待ち）
- 担当範囲: engine/・tools/test.js・data/rules.js（stoppage 1項目）・sim/test の時間前提3か所・sim/fixtures/pk-v39.json・CLAUDE.md
- ブランチ: ai/claude-engine-playmemo
- 目的: `docs/エンジン要望_2026-11-23_プレイメモ.md`（ブランチ ai/claude-highschool-playmemo）の5項目。
- 変えたファイル: engine/brain.js・ball.js・consts.js・decide.js・match.js、data/rules.js、data/selfcheck.js・tools/golden.json（`npm run golden`）、game-sw.js（`node sim/test/refreshPwa.js`）、tools/test.js、sim/test/{friendly,coach,competitions,dashboardTraining}.js、sim/fixtures/pk-v39.json、CLAUDE.md。ENGINE_VERSION 39。（v40 で pk-v39.json は pk-v40.json に作り直し）
- 確認したこと:
  - `npm test` 全通過（86 検査。新規 `stoppage:`・`ckdef:`・`miss:`・`zchg:`）。`node sim/test/run.js` と、sim/test の friendly・competitions・dashboardTraining・coach・substitutions・traits ほか個別も通過。
  - 標準どうし（リーグ戦90分・シード 1〜80）: 得点 3.0・シュート 40・枠内 19・セーブ率 0.72・コーナー 8.5・試合の長さ 約94.5分（追加 前半 約2.5分・後半 約2.2分）・外れたシュート（EV.MISS）約11/試合。v38（シード 1〜40）は得点 2.67・セーブ率 0.73。
  - コーナーの守備: 蹴る直前にゴール前 11m×横9m にいる守備の外野手 1.9→6.1 人。コーナー1本あたり 10秒以内のシュート 0.30→0.18・得点 0.022→0.006（40試合・347本。得点は件数が少なく目安）。
- 未解決・SHO への相談:
  - GKの「とろさ」は、動き出しの遅れ（9.5→7 tick）と動く範囲（1.8→2.0秒先）だけ直した。反応だけ速めると得点が約 -0.5 になるので初速 `SHT_V` を -2.5→-0.5 に上げて戻した（GKは速く動くが、撃つ球も少し速い）。実際の見え方は SHO が観戦して判断（多い・少ないは `GK_R0/GK_R1/GK_TC`・`SHT_V`）。
  - コーナーの得点が減った（0.022→0.006/本）。SHO「攻撃人数を増やそう」→ 攻撃を4→6人（`CORNER_SPOTS`）にしたが得点は0.005のまま（守備が全員戻るため）。続けて守備のマークを4人まで（`CK_MARK_N`）・エリア縁のゾーンを2人まで（`CK_ZONE_N`）・マーク距離 1.2→2.2m にして、シュート 約0.21（v38 0.30・v39初版 0.18）・得点 約0.006（120試合・約1100本）。現実（約0.03）には届かない。守備の人数を減らすほど得点は戻る（残りの調整は `CK_ZONE_N`・`CK_MARK_N`）。
  - `transition:` の「すぐ奪い返す」試験は閾値 0.05 が真の差（+0.06）と同じ大きさでぶれたので、80試合・閾値 0.04 に。
  - アディショナルタイムの長さの素（ゴール35秒・交代15秒・退場40秒・警告15秒・基本20秒＋0〜30秒）は Claude の見積り。長い・短いと感じたら `STOP_*`（match.js）。
  - ブロックの記録（EV）は未実装（枠外 `EV.MISS` だけ）。
- 次にやる人への引き継ぎ（ChatGPT = 画面・sim）:
  1. **アディショナルタイム**: 既定でオン（`rules.stoppage`。false で従来）。試合は規定の時間より長くなる（90分→約94〜95分）。`frame().pend`（今の区間の規定の終わりの tick）・`frame().added`（追加時間・分。0=まだ決まっていない）・ログ `[t, EV.ADDED(16), 区間(1〜4), 分]` で「45+2」表示ができる。「終わったか」は `EV.FULL` で見る（`advance(108000)` のような固定の tick は終わらない）。sim の試験の固定長3か所は直した。
  2. **退場時の配置画面**: 退場（`EV.CARD` の種類 2・3）が出たら配置編集を開き、決まった表を `setZones(m, k, {att, def}, 退場した持ち場番号)`（入力の形は `{t, k, type:'zones', zones, gone}`）で渡す。MatchSession 経由で呼べる口は sim 側で足す。渡さなければ自動の引き継ぎ（v34）。
  3. **枠外の表示**: `[t, EV.MISS(15), 撃ったチーム, 撃った選手(不明 -1)]`。ゴールは `EV.GOAL`・セーブは `EV.SAVE`。外へ出たボールは広告板（ゴールラインの外 5m・タッチラインの外 3m）まで転がる（描画側でボールの y/x がピッチ外になる。ネットや板の表示を確認）。
  4. 個人指示「前に残る」（`instr.stay>0`）の選手は、相手コーナーの守備でゴール前に戻らない（要望の「前残り指示」）。
