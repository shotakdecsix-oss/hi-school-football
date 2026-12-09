# 作業メモ: 2026-12-10 Claude-data クラブ名簿の一本化

- 状態: マージ待ち（試験通過後に完了）
- 担当範囲: data/destinations.js・data/proClubs.js・data/clubColors.js・（新）data/clubNames.js、sim/careers.js・sim/success/league.js の参照、sim/test/、game-sw.js（refreshPwa）。engine/・保存形式は触らない
- ブランチ: ai/claude-club-roster-unify
- 目的: 高校・サクセス・Jリーグの3モードで、同じクラブ・同じ所属リーグの段・同じ表記にする（正本は proClubs.js = 2026/27 公式編成）
- 競合確認: 開いている PR なし・進行表に「着手」行なし（2026-12-10 時点）

## 調査（コード変更前）
### 1. 何に使われているか
| | destinations.js | proClubs.js |
|---|---|---|
| 高校モード | `sim/careers.js` の `destinationOf`。段 lv（1=J3・2=J2・3=J1）→ プール J3/J2/J1 の添字を `randomInt(seed, id, 入段年度)` で決める。**保存しない・毎回導出**（卒業生の記録は段だけ持つ） | 使わない |
| サクセス | `sim/success/league.js` の `POOLS`。`createWorld`・`createLeague`・オファー（`offers.js`）・卒業生開始（`alumni.js`: 進路先が POOLS に無いと例外）。強さ＝`THRESH[段]+中心+hash(seed, クラブ名)`（名前で決まる） | 使わない |
| Jリーグ | 旧表（表の無い古いセーブ）の `divisionsOf` が `[J1,J2,J3]` を返す | 正本。`PRO_DIVISIONS`（`sim/pro/state.js` の部の表・`ui/proSetup.js` のクラブ選択）。色は `proKit` |
| 他 | 大学・社会人・海外のプールは高校モードだけ | |

保存されるクラブ名:
- 高校: なし（導出）。
- サクセス: `world`・`league.clubs`・`club.name`・`hero.origin.club`・`history`・`offerLog`・`transfers`。`check.js` の検査は「world 3段×20・名前60件重複なし・league が world と一致」だけで、**現在の名簿との照合は無い**（古い名前が残っていても読める）。
- Jリーグ: `table`（'2026-27'。無ければ旧表）・`league.clubs`・`club.name`。

### 2. 一本化で何が変わるか
- 差は **各段で3クラブずつ入れ替え＋14クラブの段のずれ＋2クラブの表記**。60クラブ・各段20は両方とも同じなので、**クラブ数の過不足は出ない**（check.js の 20×3 のまま。埋める必要なし）。
- 入る: FC大阪・高知ユナイテッドSC・藤枝MYFC。出る: いわてグルージャ盛岡・Y.S.C.C.横浜・アスルクラロ沼津。
- 高校モードの進路先: 段ごとの割合（J1/J2/J3 になる人数）は変わらない。**同じ人でも名前は変わりうる**（プールの中身と並びが変わるため）。導出なので保存に影響なし。
- サクセス: 新しく始めるリーグの構成が公式編成になる（14クラブの段が動く。クラブの強さは名前の hash＋段の基準なので、同じ名前でも段が違えば強さの基準が変わる）。
- Jリーグ: **表は変わらない**。ただし旧表がサクセスの表への依存だったので、依存を切って旧表を固定で持つ必要がある（そのまま J1〜J3 を差し替えると、旧セーブの所属が壊れる）。
- 色: `clubColors.js` に FC大阪はあるが 高知・藤枝は無い（表に無いと仮の色）。大宮・レイラックは旧名キーのみ（`proKit` だけが別名を引く）。

### 3. 古いセーブ
- 高校: 導出なので壊れない。ただし進路先の名前が新しい表で引き直される（見た目の差だけ）。
- サクセス: 保存済みの world の名前で続く。いわて・YSCC・沼津・旧表記は**そのまま**表示され、色は旧名キーを残して引ける。新しい表で検証する箇所が無い。
- Jリーグ: table 無し＝旧表（固定コピー）で続く。table='2026-27'＝今の表。
- 方針: 旧名は**書き換えず**そのまま表示（履歴の整合のため）。対応表は「色などの引き当て」「名簿の照合」で使う。

## 実装方針（案・調査から決めた）
- `data/proClubs.js` を正本にし、`destinations.js` の J1/J2/J3 は `PRO_DIVISIONS` から作る。旧表は `proClubs.js` に `LEGACY_DIVISIONS` として固定。
- 旧名・旧表記の対応表は `data/clubNames.js`（依存なしの小さい表。`clubColors.js` と `proClubs.js` の両方から使うため、循環を避けて別ファイル）。
- 名簿が一致する試験を追加。古いセーブの試験を追加。

## 実装（決定）
- 正本は `data/proClubs.js` の `PRO_DIVISIONS`。`destinations.js` の `J1/J2/J3` はそこから作る（高校の進路先・サクセスの `POOLS` が自動で一致）。
- 旧表は `LEGACY_DIVISIONS`（固定）。表の無い古いJリーグのセーブは `divisionsOf` でこれを使う。
- `data/clubNames.js`（新）: `CLUB_RENAMES`（大宮・レイラック）・`RETIRED_CLUBS`（いわて・YSCC・沼津）・`canonicalClub`。`clubKit` は旧表記・新表記のどちらでも色を引く。`proKit` は `clubKit` と同じ。
- 色: 高知ユナイテッドSC・藤枝MYFC を追加（**未確認の仮色**。B39 の置き換え対象）。旧名キーは残す。
- 保存形式・engine/・版は変えていない。サクセス VERSION 7・hsf-pro 版1・SCHEMA 23 のまま。
- クラブ数: 各段20のまま（過不足なし）。埋める判断は不要だった。

## 変えたファイル
data/proClubs.js・destinations.js・clubColors.js・clubNames.js（新）／sim/test/clubRoster.js（新）・pro.js・successClubColors.js・run.js／game-sw.js（refreshPwa）／docs

## 確認したこと
- `node sim/test/clubRoster.js`: 5件通過（名簿一致・高校の進路先・対応表と旧表・古いサクセス・古いJリーグ）。
- `node sim/test/run.js`（単独・全体）: exit 0（PASS 9 core groups。clubRoster 5件含む）。`node sim/test/successClubColors.js`: OK（旧名キーを残す形に試験を直した）。
- `node sim/test/pro.js`: 23件OK。`npm run test:quick`: FAIL 0・exit 0。
- `node sim/test/refreshPwa.js`: OK（ASSETS に clubNames.js を追加。397 件）。
- ヘッドレス Chrome（Playwright・実 Chrome）: game/success/pro/index が開いて例外なし（game.html に 404 の資源が1件。今回の変更とは無関係と思われるが未特定）。ブラウザ内で サクセスの world・Jリーグの各部が正本と一致、関連モジュールの読み込みOK。クリックでの通し操作（卒業生開始・クラブ選択の画面）は **未実施**（画面は node の試験で状態を確認）。
- 実機は未確認。

## 未解決・SHO への相談
- `COMMUNITY` に「FC大阪」が残っていて、Jリーグ J3 の FC大阪と同名（社会人の段と J3 の段で出る）。置き換え先の社会人クラブ名は決めていない。推奨: 社会人の一覧から外して別の実在クラブに差し替える（高校モードの進路先の表示だけ変わる）。
- 高知ユナイテッドSC・藤枝MYFC の色は仮。公式の色が分かれば差し替え。
- 高校モードの進路先は、同じ卒業生でもクラブ名が変わりうる（導出のため）。保存には影響なし。

