# 引き継ぎ: エンジン担当（Claude）→ ChatGPT（2026-11-21）

SHO の依頼で、エンジン担当が `sim/`・`ui/` に最小限の変更を入れた（下の「1」）。これを前提に、ブラッシュアップしてほしい点（「3」）と、エンジンの入力でまだ画面につながっていないもの（「4」）をまとめる。

## 1. エンジン担当が `sim/`・`ui/` に入れた変更（見た目だけ・結果に影響しない）
| 内容 | ファイル |
|---|---|
| 吹き出し（演出キュー）の配線 | `sim/matchSession.js`（`enableCues`・`view()` が `cues` を返す）、`ui/matches.js`・`ui/match3d.js`（`cues` を 3D へ） |
| 3Dの切替 UI | `ui/match3d.js`: ツールバーに「名前:全員/自校/なし」「吹き出し:すべて/少なめ/なし」（localStorage `load3d/save3d` の `names`・`bub`） |
| ユニフォームの色 | `data/kits.js`（新規）、`sim/friendly.js`・`sim/competitions.js`（`session.colors`・`awayKit`。練習相手の学校に `kit` を保存）、`ui/app.js`（`replayColors`）、`ui/club.js`（「部」→「ユニフォーム」タブ: 色・パンツ・ソックス・柄・定番プリセット） |
| 描画 | `render/bubbles.js`・`render/nametags.js`（新規）、`render/view3d.js`・`render/looks.js`・`render/view2d.js`（`setKits`・`setNames`・`setBubbleLevel`・柄） |
| 試験 | `sim/test/friendly.js` の末尾（ユニフォーム）、`tools/test.js` の `cue:`・`block:` |

保存データへの影響: `school.kit = {main, alt}` は既存の項目。任意の項目（`mainShorts` `mainSocks` `altShorts` `altSocks` `mainPat` `altPat` `mainSub` `altSub`）を足しただけで、無効な値は `schoolKit` が捨てる。**保存形式の版は変えていない**。

## 2. 先に直してほしいもの
- `sim/test/competitions.js:113`（「固定入力で延長・PK戦になる」が `2 !== 5`）が失敗している。今回の変更を外しても同じ（エンジン v35〜v37 の動きの変化で、固定入力の結果が変わったと思われる）。固定入力（シード・対戦）を探し直すか、期待値を実測に合わせる。`sim/test/run.js` はここで止まるので、後ろのテストが走らない。
- `sim/test/browser.js` はブラウザ専用（node で実行すると失敗する。正常）。

## 3. ブラッシュアップしてほしい点（ChatGPT の担当範囲）
1. **観戦画面のツールバー**【済】: 「⚙ 表示設定」シート（名前・吹き出し・画質）にまとめた。残り: 設定を `ui/preferences.js` の `usePreference` へ寄せる（いまは `load3d/save3d`）。
2. **ユニフォーム画面（`ui/club.js` の `KitSettings`）**【CSS移行済み】: 残り: スマホで色の丸が押しやすい大きさか・色の自由選択の見た目（実機未確認）。
3. **試合記録の再生の色**【済】: 記録（`own.colors`）に保存。古い記録は従来どおり（いまの自校の色）。
4. **他校の色**: いまは校IDから自動（`schoolKit`）。学校の生成時に `kit` を入れれば、そちらが優先される（地域・校名に合った色にしたい場合）。実在校の色は使わない方針に注意。
5. **選手名の表示**: 名札は名字のみ。長い名前・同姓の区別・「ボール保持者だけ」の表示は未対応。練習相手の名前は仮（「相手 N番」）。
6. **吹き出し**: 3Dのみ（2Dは出ない）。早送りでは古い演出（約3秒より前）を捨てるので、×1〜×2 で見るのが前提。量の初期値（いま「すべて」）は、観戦して決める。
7. **画面の確認が足りない**: 部のタブ・試合画面のツールバーは、エンジン担当は実機（スマホ）で見ていない。ヘッドレス Chrome の3D描画と node の試験だけ。

## 4. エンジンの入力で、まだ画面・sim につながっていないもの
入力の形と効きは `CLAUDE.md` の該当項目、確認は `tools/` の測定ツール。すべて「入力が無ければ従来と同じ動き」。
| 入力 | 状態 | つなぐ先 |
|---|---|---|
| `teams[k].setp`（CK・FK・PK のキッカーとやり方） | 未接続 | `docs/UI要望_2026-11-19_観戦画面.md` の追記が仕様 |
| `teams[k].zones10`（退場時の10人配置） | 未接続 | 同上（ゾーン編集の部品 `render/zoneedit.js` を使える） |
| 選手の `traits`・`instr` | 接続済み | 特性は `person.play.traits`（`data/traits.js` の id、0〜4）を `sim/friendly.js` の `prepareFriendly` が入力へ。個人指示は `setup.instr={選手id:{stay,shoot,free,mark}}`（基本設定 `tactic.instr` に保存・試合準備で当日変更。試合準備の「個人指示」タブ、`ui/personalInstr.js`）。**特性の付与（生成・成長・発現）は未設計＝いまは誰も持たない**（ChatGPT／sim 側）。|
| 選手の `fam`（戦術浸透）・`teams[k].link`（連携） | 未接続 | 値の育て方（同学年は速い・練習と試合で伸びる・時間で下がる）は sim 側の設計 |
| `input.importance`（試合の重さ 0〜1） | 接続済み | `sim/competitions.js` の `matchImportance`（大会・ラウンドで決まる）。練習試合は未設定（エンジンは 0 扱い） |
| 吹き出しの `enableCues` | 接続済み | `MatchSession` が常にオン（オフにしたい場合は `sim/matchSession.js` の1行） |

## 5. 守ってほしいこと
- `engine/` は変更しない（要望は作業メモに書く）。`render/` の既存ファイルを大きく変える場合も、先に SHO に知らせる。
- 画像・素材・アセットを足したら `node sim/test/refreshPwa.js`（PWA の資産一覧とハッシュを更新）。今回 `data/kits.js`・`render/nametags.js`・`render/bubbles.js` を足してあり、実行済み。
- 実在校・実在選手のデータ、個人情報、デプロイ先の URL は docs・コミットに書かない（`AGENTS.md`）。
