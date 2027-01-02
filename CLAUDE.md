# CLAUDE.md

高校サッカー監督シミュレーション。ここには**決まり・定数の場所・テストの手順・戻し方の索引**だけを置く。版ごとの経緯と測定値は `docs/engine/版の記録.md`（v42 以降の詳細は `docs/log/`）。経緯をここに足さない。
他のAIも共同開発している。入口は `AGENTS.md`。`docs/` にある資料は `docs/` が正本（Project の同名資料は更新しない。Project の資料の一覧は `docs/README.md`）。`engine/` を変更するのはエンジン担当のチャットだけ。実装は設計書の「開発順序」の段階ごとに進める。

## ユーザー（SHO）
- 会話は日本語。トークンは節約。手作業で済むことは依頼する。
- 分担: 司令塔（Claude の設計チャット）が優先順位・割り振り・ChatGPT の成果物のレビュー。エンジン・3D は【エンジン】の Claude、機能・データ・グラフィックは ChatGPT（`AGENTS.md` §4）。本番反映は各担当が自分で進める（`AGENTS.md` §5）。
- **エンジンの品質は下げない**（SHO 2026-11-15）。結果が変わる修正は、測定・テスト・検証してから入れる（下の「テスト」を省かない）。
- PCのPowerShellは古い（5.x）。コマンドは `;` 区切り（`&&` は使えない）。VMは使えない。
- 設計の判断は選択肢を出して決めてもらう。細かいデータ構造の羅列は読まない。
- 現実のシュート・得点数から多少ずれても、見て面白く、おかしくなければよい（SHO v20）。時計は変えない（SHO v32）。

## 構成
engine/（試合エンジン・純粋JS）/ sim/（週進行など）/ data/ / ui/ / render/ / tools/。
ビルドなし・素のESモジュール。Preact+htm・Three.js は同梱予定。デプロイは GitHub → Vercel（`main` に入ると本番）。
3D: `render/view3d.js`（試合画面・動き）、`render/looks.js`（人形の形・顔・髪・背番号）、`data/faceparts.js`（2D/3D 共通の顔の特徴）。確認は `tools/looks.html`・`tools/viewer3d.html`。同梱の three には Torus・Capsule・Lathe・Quaternion が無い。人形の骨組みは 骨盤・胸・頭・腕・脚（画質の関節数 JT 0/1/2）。実データの顔・体格は `view.setLooks([{seed,h,w,no}×22])`。確認はヘッドレス Chrome（Playwright。ソフトウェア描画で約5FPS＝速さでなく姿勢を見る）。記録 docs/log/2026-11-21_Claude-engine_選手の人形の作り直し.md。

## engine/ の決まり
### 再現性と状態
- Math の sin/cos/tan/atan/atan2/exp/log/pow/hypot/random、`**`、Date、performance は禁止。`engine/core/math.js` を使う（`npm test` の lint が検査）。
- 乱数は `hash4(種, tick, 選手, 用途)`。状態を持たせない。
- 試合の状態は `F`・`N`・`log` だけ（AIの内部状態も）。`snapshot`/`restore` で完全に戻せること。`m.zn`・`m.zr`・`m.zw`・`m.ldv` などの作業用は入力と F・N から毎回決まる値にする。
- 統計（`stats.js`）・演出キュー（`cue.js`）・連携の認定（`extreme.js`）は既定オフで、digest・snapshot の対象外。結果に影響させない。
- 入力は `createMatch` で複製される。試合中の変更は入力の `changes` に記録する（`setTactics`・`setZones`〔`roles`・`abs` で役割も〕・`setSwap`〔入れ替え。E2〕・`setInjurySub`。試合の記録 = 最初の入力 + changes。復元でも同じになること）。
- ボールに触れる処理は `N[I.LAST]` を直接書かず `markTouch(m,p,t)`（`touchlog.js`）。ゴールの記録は `[t, EV.GOAL, 得点側, 得点者, アシスト(-1=なし), オウンゴール(0/1)]`。
- チェック値（`Digest`）は全ビット。実機の自己診断 `selfCheck()` の基準 `data/selfcheck.js` は `npm run golden` が書く（手で編集しない）。
- engine/ から render/・ui/・tools/・sim/ を import しない。

### 版と入力
- 結果が変わる修正は `ENGINE_VERSION` を上げ（`consts.js` のコメントに1行）、`npm run golden` で基準値を更新し、`node sim/test/refreshPwa.js` で PWA 資産を更新する。
- 保存される試合統計の項目を増やすときは、旧形式の統計を持つセーブを読み込める試験を必ず足す。
- チーム指示（`data/tactics.js`、-1〜+1、0=標準）は `tactic.js` で数値にして `m.tac[k]` から読む。指示を足すときは 0 のとき従来と同じ動き（golden 不変・`ENGINE_VERSION` は上げない）。
- 新しい入力（能力・特性・連携・表など）も同じ: **無ければ従来と同じ動き**。不正な入力は `createMatch` が例外にする。

### 実装の決まり
- **実行と AI の見込みは同じ式を使う**（過去の不具合の主因はこのずれ。受け手のファーストタッチ・連携・空中の競り合い・蹴り出しの危険）。
- 能力の差を使う試験・計測は実効値 `effVec`（`abil.js`。基準値 + 倍率×(能力−基準値)。倍率は `AB_GA`・全体 `AB_C`。基準は外野手 10・GK 専用は `GK_ANCHOR`。`setPlayerAb` で1回だけ掛ける）。`abVec` は生の値。使い道の定数は `geom.js` の `K_*`（0 の選手は従来と同じ）。
- パスの見込み（decide.js）: 受け手のファーストタッチは到着時の圧力 `PA0 + PA1×pd` で見積もる。浮き球・クリアは `lobSafe`（蹴った直後に止められる危険。見えていない相手は数えない）。浮き球は `aerialP`×ファーストタッチ×`LOB_K`×`landIn`×`lobSafe`（実行は brain.js `aerialDuel`、式は geom.js `airScore`）。
- ゾーン配置: 新しい指示は「標準の動きを領域に収め、指示の効き（標準との差）は枠のあとに足す」。枠で指示の効きを消さない。表は `data/zones.js`、入力 `teams[k].zones`・`zones10` が優先、`zones: 0` は従来式。
- GK: 味方のパスは手で捕れない／相手GKが持っている間は寄せない（v35 SHO）／エリア内のGKからは奪いに行かない／寄せられたGKは見込みの高い短いパスがあれば最も確実なもの（`GKS_*`）。
- 認知（`percept.js`）は既定オン（`percept: 0` で外す）。判断は `seeAll` の `aw` を使う。
- 切り替えの指示は、持つチームが替わった tick（`N[I.CHGT]`）からの窓の間だけ（窓は takeControl でだけ開く）。
- 体力は `F[F_STA]`（1=万全）。能力を差し替えるときは `m.vmax0`/`m.acc0` 側を変える（`vmax`/`acc` は毎tick作り直し）。
- ボールの予測（`predictBall`）: 空中は `stepBall` と同じ刻み、走れる時間は「いまから先の s×0.25 秒」だけ。
- 試合が固まる不具合の修正（v26）は戻さない。
- xt の実測表への置き換えは不採用（前進しなくなる。v27）。
- シュートの xG（`XG_CAL`）はエンジンを変えたら測り直す（`tools/xgcal.js`）。
- `rules.injury: true` の試合は、sim の試合後の怪我判定と二重にしない（記録の `EV.INJURY` を使う）。
- 入力と記録の仕様は `docs/UI要望_2026-11-19_観戦画面.md`・`docs/design/extreme-spot-api.md`。`data/traits.js` のビットの位置は固定（追加は後ろ）。

## 決定（SHO）
- 他校どうしの試合はハイブリッド（自校・上位戦・注目校は本物のエンジン、他は簡易モデルで結果だけ。保存は結果＋再現用の記録）。簡易モデルはエンジンの実測に合わせる。
- 型の狙いの表（`tools/style.js`）は SHO の表。変えるときは知らせる。
- 連携の認定: 段階3は守備2人・xG0.03・上限5回、他は3回（2026-12-01）。T の条件は「連携×能力の水準」（E1 2026-12-11。戦術理解は使わない。境目 `ABIL1〜3`・式 `tierOf`）。

## テスト
- 種の分離: 調整は 1〜99999。確認用は 100000 以上（調整に使わず、区切りの合否だけ）。
- `npm test`（フル。決定性・保存/復元・基準値・lint ほか）。`npm run test:quick`（重い統計を除く）。`ONLY=名前の一部` で絞る。
- `node sim/test/run.js`: 結果が変わる版では `npm test` のあとに必ず通す。sim の試験は特定のシードで退場・負傷が起きることに頼らない（`seedSearch.js` の `seedWhere`）。版の違う試合記録は再生しない。
- PR では GitHub Actions が quick と sim を回す（`.github/workflows/test.yml`。`main` への push と文書だけの変更は対象外。変更が `ui/`・`sim/`・HTML・PWA・文書だけなら quick は省いて sim のみ）。Chrome の通し試験は手動（Actions の `browser` → Run workflow。`tools/browserflow.mjs`・`sim/test/flow.js`）。**フルは回さないので、手元の `npm test` は省かない。**
- `node tools/freeze.js 40`: 動きを変えたら回す（20秒超の固まり 0）。
- `npm run style` の既定は n=24。判定は n=96 で行う（n=24 の外れは誤差が大きい）。
- 標準が動く修正のあと指示のテストが落ちたら、閾値を直す前に 40試合ほどで本当の効きを測る（10試合の標準誤差が約5pt の指標がある）。

### 合格の目安（結果が変わる版）
- 標準どうしの得点 80分換算 2.6〜3.4（両チーム合計）。
- 一律の能力差3の勝ち点率 目標 83%（`node tools/calib.js 100 3`。誤差約3pt。差1・3・5 は 63・83・93）。確認用の種（100000〜）では約78%になる（種の違い。判定は同じ種の前後で比べる）。
- 全部入り高プレス（line・pressZone・pressPower・onLose=+1）対 標準 ≲60%（96試合の標準誤差 約4pt）。
- 固まり 0。`npm run style` の外れた項目が悪くならない。
- 能力の効きに関わるときは `node tools/sens.js --n 480`（約14分。各群 β≥+0.04・空中は 0.02 程度・速さ ≤+0.15・合計 ≈0.8）。

### 測定の道具（`node tools/名前.js`。引数は各ファイルの冒頭）
`batch`（一括。`--zones 0` で旧式と比較）・`calib`・`sens`・`contrast`（片方±能力）・`style`・`freeze`・`gk`（配球）・`gkmove`・`ot`（ワンタッチ）・`cross`・`fk`/`fklab`・`shots`・`throughtouch`・`offdiag`・`xgcal`・`xtfit`/`xttable`・`fam`（浸透・連携）・`trait`・`lategame`・`xtrun`→`xtsum`（認定）・`genzones`（表の下書き）・`shapecmp`（自由な配置の対戦）。画面は `tools/viewer.html`・`check.html`。

## 戻し方の索引
当時の手順と注意は `docs/engine/版の記録.md` の版の項（後の版で値が変わっている。コードが正）。

| 版・機能 | 定数・手段（場所） |
|---|---|
| v19 空中・弾み | `K_A*` ほか（geom.js）・`BOUNCE_H`（ball.js） |
| v20 決断 | `CLR_*`・`GAIN_K*`・`SHOT_*`（decide.js）・`SC_*`（percept.js） |
| v21/v23 ゾーン | 入力 `zones: 0`。v23 は `ZNR`・`data/zones.js`（コミット 33b318a） |
| v22 首振り・前進 | `SC_FREE`・`SC_PF`・`MEM_T`（percept.js）・`PRG_B`（decide.js） |
| v24 GK配球 | `GKL_*`（0 で加点なし）・`GK_VIS` |
| v25/v37 ワンタッチ | `OT_*`（decide.js・geom.js）・`OT_MEAN`・`OT_ZONE`（brain.js）・`AB_C`。入力 `oneTouch: 0`。v37 は `OT_TB`=0・`OT_MEAN`=4.4 |
| v26/v36 クロス・CK | `CRX_*`・`CLR_C`・`OT_EA`（decide.js）・`GKP_C`（brain.js）・CRS/SET の `AB_GA` |
| v27 クリア | `CLR_B` |
| v28 オフサイド | decide.js の `setOffsideMask` の呼び出しを外す |
| v29 ファウル | `FOUL_F`・`FOUL_W`・`FOUL_C`=0 |
| v30 統率 | `K_LD_V/B/L/M`=0（geom.js） |
| v31 カード | `CARD_Y0/YS/YA/YC`・`CARD_DOGSO`・`CARD_DOGSO_PK`・`CARD_RS`=0 |
| v32 シュート | `SHOT_MIN`・`SHOT_A0/AW/BX`・`SHT_FREE`・`SHT_V` |
| v33/v35 GKプレス | brain.js `assignDefense` の `press` の `!gkHold &&`／`GKS_*` |
| v34 セットプレー・10人 | `CK_LOB_MIN`=8・入力 `setp`/`zones10` を省略 |
| v38 消耗 | `KD`（stamina.js）・`K_FT_*`・`SHT_V`（旧値は版の記録） |
| 浸透・連携／特性・個人指示／気質／ブロック | `K_FM_*`・`K_LK_*`／`K_IN_*`・`K_TR_*`／`K_MD`・`K_MD_INS`・`K_MD_BIG`／`K_TR_BB` を 0 |
| v39 | `CK_ZONE_N`・`CK_MARK_N`・`CK_MARK_D`・`GK_R0/R1/TC`（brain.js）・`rules.stoppage: false` |
| v40 倒れ・怪我 | `FALL_T0`・`FALL_TS`=0・`rules.injury` 省略 |
| v41 直接FK | `DFK_B` を大きな負・`DFK_VA`・`DFK_VB`=0 |
| v42〜v50（GK の飛び出し・クリアの向き・FK の距離・オフサイド・トラップ・配球・シュート再配分と質・終盤） | `engine/consts.js` の版コメントと該当日の `docs/log/` |
| v51 足を伸ばす守備 | `K_LUNGE`=0（geom.js） |
| v52 GK の蹴り出し前の確認 | `gkBlocked` を常に false（`GKC_D`=0 では足元の相手が残る）・brain.js のエリア内 GK の運ぶタッチの除外を外す（decide.js・brain.js） |
| v55 ゴールの枠（B8） | 入力 `post: 0`（`match.js` の `m.post`）。測定 `tools/post.js` |
| E2 試合中の役割・入れ替え | 使わない（`changes` に `roles`・`abs`・`swap` を入れない）と従来と同じ。`N[I.OCC]` ≤-2 は入れ替えで別の持ち場の先発（-2-j） |
| v54 スルーパスの最短点（B37） | `B37_V0`=0・`B37_PR`=0・`B37_PW` を大きな負（brain.js `predictBall`／`applyTargets` の PRESS。補間だけは残る） |
| E3-a/b/b2 ボールの回転・カーブ | `K_CURVE`=0（curve.js。特性「カーブ」を持つ選手の直接FK・CK・クロスの回転が無くなり従来と同じ）。E3-b2 の価値は `CV_SIG`=1（散らばり）・`CV_AIM`=1（FK の狙いの深さ）・`CV_GKD`=0（GK の読みの遅れ）で外れる。回転そのものは ball.js の `K_MG`=0 でマグヌス無効。特性なし・利き足なしは元から回転なし |
| E4-a 次の判断で止める・狙い付きの選択 | 結果不変（定数なし）。`setChoiceStops` の `next` を使わない／`setChoice` に `aim`・`kind` を付けない／`choiceEval` を呼ばない、で従来と同じ。仕様 `docs/design/b29-choice-api.md`「E4-a の追加」 |
| E4-b オフザボールの指示 order | 結果不変（定数なし）。`changes` に `type:'order'`・`setOrder` を使わなければ従来と同じ。加点は `REQ_B`（engine/order.js。0 で要求の加点なし）。仕様 `docs/design/b29-choice-api.md`「E4-b の追加」 |
| E3-e 天候（雨で転がりが伸びる。v58） | `K_WET_ROLL`=0（geom.js。雨でも従来と同じ）。入力 `weather` を省略/0 でも従来と同じ（`m.kr`＝転がり抵抗の係数。stepBall・AI の見込みが同じ値）。測定は環境変数 `WEATHER=1`（`tools/batch.js`・`calib.js`・`freeze.js`） |
| E3-f 風（v59） | `K_WIND`=0（geom.js。風があっても従来と同じ）。入力 `wind`（[x,y] m/s）を省略/[0,0] でも従来と同じ（`m.wd`=null）。定義は `docs/design/weather-input.md`。測定は環境変数 `WIND=x,y`（`tools/batch.js`・`calib.js`・`freeze.js`） |
| B90 特性4種（v60） | `K_TR_PM`（キラーパス）・`K_TR_FN`（仕上げ役）・`K_TR_PR`（プレス耐性）・`K_TR_SB`（こぼれ球狙い）を 0（geom.js）。持つ選手がいなければ元から従来と同じ。測定 `tools/trait.js N trait:id`（2行目が B90 の指標）・`TRAITS=id,id` で `calib.js`・`freeze.js` |
| B90 2回目 特性4種（v61） | `K_TR_LU`（つなぎ役）・`K_TR_TM`/`K_TR_TP`（ポストプレー）・`K_TR_OV`（オーバーラップ）・`K_TR_SW`（サイドチェンジ）を 0（geom.js）。測定 `tools/trait.js N trait:id`（2行目が B90 2回目の指標） |
| B106 ロングフィード（v62） | match.js `applyPlayerInput` の `up()` を `m.ab` だけに足す形に戻す（`m.ab0` に足さない＝消耗・気質の作り直しで LNG の上乗せが消える v61 の動き）。`K_TR_LF`=0 なら特性の上乗せ自体が無い |
| 自由なフォーメーション 段1（入力 shape） | 結果不変（定数なし）。入力 `teams[k].shape` を省略すると従来どおり `formation`。位置→クラス・名前・近い陣形・表は `data/shape.js`（表は genzones `--eq --v21 --rows 10`→6行の手順。元の4陣形の手書きの表と一致）。測定 `tools/shapecmp.js`・`SHAPE=`（`calib`・`freeze`。配置は `tools/shapeset.js`） |
| 配置の役割（B2′） | 結果不変（定数なし）。shape のチームに `roles`・`zones10` の roles・試合中の `roles`/`abs` を入れなければ従来と同じ。役割はクラスだけを変える（`data/roles.js` の `shapeSlots`・`resolveShapeRoles`・`shapeFormWithRoles`。持ち場・表は位置のまま）。測定 `tools/role.js N shapepairs`・`ROLES=`（`shapecmp`〔A 側〕・`calib`・`freeze`） |
| v63 WRK の体力 | `K_WRK_ST`=0（geom.js。WRK が上乗せした速さも体力の減りに数える v62 の動き＝WRK を上げるほど負ける）。上乗せの倍率は brain.js が毎tick `m.wrkX` に置く作業用。測定 `tools/wrkdiag.js`。同じ版で order「戻る」の味方が持つときの漏れを直した（brain.js HOME の `!att &&`） |
| v64 体どうしの当たり（案B） | `K_BC_S`・`K_BC_B`・`K_BC_A`・`K_BC_V`=0（geom.js。当たりの処理を呼ばない）・`K_BC_AI`=0・`AB_C` を 1.16 に戻すと v63 と同じ（`N[I.STUM]` は 0 のまま）。式は geom.js `bodyScore`、実行は brain.js `bodyContacts`。キュー `CUE.CONTACT`・統計 `bc`/`bcW`（既定オフ）。XG_CAL は v64 で作り直し |
| v65 試合のレベル感 段B | 水準連動は `K_LV_V/T/E/Q/G`=0（geom.js。G>10 の最高速度・タッチ・散らばり・足切り・GK の届く範囲）。標準の難しさは `K_TB`=0・`K_PE`=1（geom.js）・`SHOT_QB` .09・`SHOT_MIN` .015・`SHT_SG` 1（decide.js）、足切りの見込みを `xg0` に戻す。測定 `tools/lvstats.mjs`・`levelB.mjs`・`attackflow.mjs`。XG_CAL は v65 で作り直し |
| v67 自陣深くの持ち出し | `OWNB.K`=0（decide.js。v66 と同じ）。測定 `tools/ownbox.mjs` |
| v69 裏へ走る | `K_RUN_DEEP`=0（助走つきの走りを外す）・`K_SUP_F`=11（降りる FW の上限なし）・`K_TRIG`=0（走り出しの条件なし。2=視野だけ）（geom.js）。「残る」の打ち消し修正（brain.js）は定数なし。測定 `tools/runstay.mjs 500 run\|stay` |
| v70 B282 動き出し＝走り出しの判断 | `K_OFF_JD`=0（geom.js。OFF 10 の選手は元から v69 と同じ）。brain.js `assignAttack` の走り始め。測定 `tools/sens.js --only off --d 6 --n 6400` |
| v71 自陣のパスの慎重さ | `RISK_K`・`RISK_C`=0（decide.js。v70 と同じ）。裏へのパス（最終ラインの先）は減点しない。記録 docs/log/2026-12-31_Claude-engine_v71_自陣のパスミス.md |
| v72 自陣深くは安全第一 | `DEEP.ON`=0 でパス・クリアの部分、`OH_V0`=2.5・`OH_V1`=1・`OH_ANG`=0.5 で運ぶタッチの部分が外れる（decide.js）。得点の調整は `SHT_SG`=.72・`SHOT_QB`=.10・`SHOT_MIN`=.022・`GAIN_KC`/`GAIN_KP`=.5/.75・`K_LV_G`=.08 に戻し、XG_CAL を作り直す。指示での強さは tactic.js `deepK`。測定 `tools/ownpass.mjs`（自陣深くの集計。環境変数 `DEEP`）・`tools/teamtac.mjs`（収録戦術 対 標準）。記録 docs/log/2027-01-02_Claude-engine_v72_自陣深くは安全第一.md |
| B51 試合後の決定機 | `CHANCE_XG`（sim/matchReview.js）。0.20 で旧来（得点だけ）に戻る。エンジンを変えて xG の分布が動いたら `tools/chances.js` で測り直す |
| v73 コーナーの蹴り先 | `CK_ZB`・`CK_OUT`・`CK_VIS`・`CK_ET`=0（decide.js）・`CK_HOLD`=0（brain.js ckHold）・`CORNER_SPOTS` の4人目を [14,-3]。測定 `tools/ck.js`（`APP=1` でアプリの能力） |

その他の定数: 型は `data/styles.js`、組み立て `build` は `tactic.js` の `atkParams`（`bsK`・`lureK`）と brain.js の `BS_*`、試合規定は `data/rules.js`、陣形は `data/formations.js`。型を変えたら `npm run style` で外れた項目を見る。
