# 作業メモ: 2026-12-09 Claude-engine B106 ロングフィードの不具合

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/match.js・consts.js（版）、data/traits.js（説明文）・selfcheck.js、tools/golden.json、試験、game-sw.js、docs/指摘台帳.md、CLAUDE.md（索引）
- ブランチ: ai/Claude-engine-B106-longfeed
- 目的: 特性「ロングフィード」の LNG +3 が試合中に効いていない不具合（B106）を直す。SHO 決定: 版上げ・結果の変化は承認、強さは B90 と同程度。他の特性・保存形式・B82・B103 は触らない
- 変えたファイル: engine/match.js（applyPlayerInput の上乗せを ab0 にも）・consts.js（v62）、data/traits.js（説明文に GK の配球）・selfcheck.js、tools/test.js（traits の試験に「試合が進んでも上乗せが残る」）・golden.json、game-sw.js、CLAUDE.md（戻し方の索引）、docs/指摘台帳.md（B106 完了）

## 原因
`applyPlayerInput` が特性の上乗せ（LNG +3・GK は GKD +3・無回転FK は SET +4）を `m.ab` だけに足していた。消耗（v38。`applyCond` の FT_ON）と気質は毎 tick `m.ab0`（元の値）から `m.ab` を作り直すので、LNG の上乗せは最初の tick で消えていた。GKD・SET は作り直しの対象外なので効いていた。→ `ab0` にも足すように直した（GKD・SET は結果不変）。

## 確認したこと
- 再現: 修正前 `node tools/trait.js 160 trait:long_feed` が特性なしと完全に同じ。新しい試験も修正前は失敗（10分後の LNG の差 -0.21）・修正後は通る
- 持つ選手がいなければ従来と同じ: ENGINE_VERSION 61 のまま golden を計算 → main の golden.json と完全一致
- 効き（`trait.js 160`。チーム0 の外野手10人全員・同じ種）:

| | 勝ち点率 | 得点 | シュート | キーパス | 前進パス | 横26m超のつなぎ | パス成功 |
|---|---|---|---|---|---|---|---|
| 特性なし | 42.7% | 1.59 | 17.6 | 13.58 | 87.3 | 9.2 | 87.1% |
| ロングフィード（v62） | 45.0% | 1.72 | 19.7 | 15.67 | 93.3 | 11.4 | 85.9% |

  B90（46.5〜52.5%・得点 +0.08〜+0.16）・one_touch（46.0%・+0.15）と同程度（誤差 約±3.5pt）なので、K_TR_LF=3 は変えていない
- `npm run golden`（v62）・`npm test`（フル）全部通った・`node sim/test/run.js` 通った（rebase 後にもう一度）・`node sim/test/refreshPwa.js`
- 較正（同じ種）: 特性なし 85.7% ／ 両チーム全員ロングフィード `TRAITS=long_feed` 85.3%（悪化なし）
- 固まり `TRAITS=long_feed node tools/freeze.js 40`: 最長 2.0 秒・20秒超 0
- `npm run style`（n=24）: 外れた項目 3（v61 と同じ。style の入力に特性は無い）

- 未解決・SHO への相談: なし
- 次にやる人への引き継ぎ: 特性の上乗せを足すときは `up()`（ab と ab0 の両方）を使う
