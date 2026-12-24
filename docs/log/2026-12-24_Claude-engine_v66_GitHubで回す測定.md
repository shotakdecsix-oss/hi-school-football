# v66（PR #773）: GitHub Actions で回す測定の一覧（2026-12-24）

## ref
- 直したあと: `ai/claude-engine-volume` の先頭（engine は eb97ab63 から変わっていない）
- v65（比べる元）: `7e8b1253`（engine は v65・`tools/shotvol.mjs` あり）
- v66 の直し前: `cb82bc78`

shotvol・levelB は `LVB_ROOT=<refの作業コピー>` で別の ref のエンジンを測れる。ほかはその ref を checkout して回す。

## 未完了（回してほしい）
| # | コマンド | ref | 目安・見るもの | 時間の目安（2コア） |
|---|---|---|---|---|
| 1 | `npm test` | 先頭 | 全部通る | 約60分 |
| 2 | `node sim/test/run.js`（1 のあと） | 先頭 | exit 0 | 約30分 |
| 3 | `node tools/sens.js --n 480 --seed 1 --only vision` と `--seed 2001` | v65・直し前・先頭 | 判断・視野の β（目安 +.04 以上。下がった原因の切り分け） | 1本 約10分×6 |
| 4 | `node tools/sens.js --n 480 --seed 1 --only read` と `--seed 2001`（キー名は `tools/sens.js` の GROUPS を確認） | v65・先頭 | 守備の読みの β | 同上×4 |

## 済み（先頭のエンジンで実施。回し直すときの引数）
| コマンド | 目安 | 結果（生データ docs/log/data/v66_B132/） |
|---|---|---|
| `node tools/shotvol.mjs 100 1 10:10,11:9,15:15,13:9,15:9` | 標準の得点 2.6〜3.4・能力15の総シュート 約13・11〜16.5m が残る | sv_fix.txt（v65 は sv_base*.txt） |
| `node tools/shotvol.mjs 100 100001 10:10,15:15,13:9`（確認用の種） | 同上 | conf_fix.txt（v65 は conf_base.txt） |
| `node tools/calib.js 100 3` | 勝ち点率 83%（誤差約3pt） | calib_fix.txt 80.0% |
| `node tools/levelB.mjs press 96 1` | ≲60% | press_fix.txt 56.3% |
| `node tools/freeze.js 40` | 20秒超 0 | freeze_fix.txt |
| `node tools/style.js --n 96` | 外れが v65（2）より増えない | style_fix.txt 外れ1 |
| `node tools/sens.js --n 480 --seed 1` と `--seed 2001` | 各群 β≥+.04・空中≥.02・速さ≤.15・Σβ≈.8 | sens1_fix.txt・sens2_fix.txt |
| `node tools/levelB.mjs gap 100 1 8`（14 も） | v65: 85.3%・86.7% | gap8_fix.txt・gap14_fix.txt |
| `node tools/chances.js 100 1 out.json` → `--table out.json` | 決定機の本数が v65 と同程度 | chances_fix.txt・chances_v65.txt |
