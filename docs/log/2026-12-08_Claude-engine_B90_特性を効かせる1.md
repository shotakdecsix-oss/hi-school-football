# 作業メモ: 2026-12-08 Claude-engine B90 効果なし特性を効かせる（1回目）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/（decide.js・brain.js・cue.js・geom.js・match.js・consts.js）・data/traits.js・data/cues.js・data/selfcheck.js（golden）・ui/playerLabel.js（説明文だけ）・tools/（trait.js・calib.js・freeze.js の測定の追加、test.js の試験、golden.json）・sim/test/newTraits.js（効く4件に合わせた）・PWA 資産（refreshPwa）・docs/。保存形式・sim/ 本体は触らない
- ブランチ: ai/Claude-engine-B90-特性1
- 目的: SHO の決定（2026-12-08）。8種のうち今回の4種に名前どおりの効きを付ける。captain は記録・表示用のまま。B87（カーブの古い説明）も直す

## 効き（ENGINE_VERSION 60。定数は geom.js。0 で従来と同じ）
| 特性 | 効き | 実行と AI の見込み |
|---|---|---|
| playmaker キラーパス | 裏・前方へのパスに加点 `K_TR_PM`=0.009 ×成功見込み×前進（6m〜20m）×裏への度合い（スルーパスは満点・足元はラインの6m手前から）。クロス・CK・スロー・GK は対象外 | 選択の加点なので、実行・peek・choiceEval が同じ点数 |
| finisher 仕上げ役 | ゴールまで 11m 以内で SHT の精度 +`K_TR_FN`=2（20m で 0。`finNear`）。初速は変えない。流れの中だけ（FK・PK は対象外） | シュートの散らばり（通常・狙い付き aimPlan）・撃つ見込み（shtF）・記録の xG・choiceEval（`cq.sh[4]`）・パスや運ぶ先の価値（zoneCap の fn）が同じ値 |
| press_resist プレス耐性 | ファーストタッチの圧力 ×(1−`K_TR_PR`)、`K_TR_PR`=0.12 | onTouch と decide のパスの見込み（足元・浮き球）が同じ `prK` |
| second_ball こぼれ球狙い | こぼれ球（誰も持たず、パスでもなく、撃ったチームが最後に触ったシュートでもない球）への反応の遅れ −`K_TR_SB`=0.08 秒 | AI の見込み側にこぼれ球の反応を使う箇所は無い（decide の反応はパスの場面だけ）。predictBall だけ |

吹き出し（cueT。data/cues.js に一言）: キラーパス＝裏・前方へのパスを出した時／仕上げ役＝16m 以内で撃った時／プレス耐性＝圧力 0.4 以上で収めた時／こぼれ球狙い＝こぼれ球に先に触った時。

## 確認したこと
- 持つ選手がいなければ従来と同じ: ENGINE_VERSION を一時的に 59 に戻して golden を計算 → main の tools/golden.json と完全一致
- `npm run golden`（v60 で更新）・`npm test`（フル）全部通った（39分）・`node sim/test/run.js` 全部通った（rebase 後に増えた prefN6・prefParity も個別に通過）・新しい試験 `b90`（4種それぞれ試合が変わる・吹き出しが出る・保存復元が一致）
- 効き（`node tools/trait.js 160 trait:…`。チーム0 の外野手10人全員が持つ・同じ種。基準は特性なし）:

| | 勝ち点率 | 得点 | 名前の指標 |
|---|---|---|---|
| 基準（なし） | 42.7% | 1.59 | 前進パス 87.3・トラップ失敗 30.3・16m内決定率 12.3%・こぼれ球回収 135.5 |
| キラーパス | 46.5% | 1.75 | 前進パス 96.6（+11%）・パス成功 87.1→85.6% |
| 仕上げ役 | 52.5% | 1.74 | 16m内決定率 12.7%・16m内シュート 11.3→12.1 |
| プレス耐性 | 50.0% | 1.67 | トラップ失敗 25.1（−17%）・パス 642→711 |
| こぼれ球狙い | 47.3% | 1.67 | こぼれ球回収 139.3 対 130.6（自 +3%・相手 −4%） |
| 参考: 既存 one_touch | 46.0% | 1.74 | ワンタッチ 81.5→103.4 |

  勝ち点率の誤差は約 ±3.5pt。得点の増え（+0.08〜+0.16）は既存の one_touch（+0.15）と同じ程度。途中で試した強い値（プレス耐性 0.3: 勝ち点率 56.7%・パス +24%、仕上げ役 3、キラーパス 0.012: 得点 +0.29）は既存より強いので下げた
- 較正（両チーム全員に4種。`TRAITS=… node tools/calib.js 100 3`）: 83.7%（目標 83%）
- 固まり（`TRAITS=… node tools/freeze.js 40`）: 最長 0.8 秒・20秒超 0
- `npm run style`（n=24）: 外れた項目 3（保持率・直接どうしの得点・直接の勝ち点率）。style の入力に特性は無いので v59 と同じ動き（golden の一致で確認）
- `node sim/test/refreshPwa.js`（main の game-sw.js を取ってから実行）

## 変えたファイル
engine/geom.js・decide.js・brain.js・cue.js・match.js・consts.js、data/traits.js・cues.js・selfcheck.js、ui/playerLabel.js、tools/trait.js・calib.js・freeze.js・test.js・golden.json、sim/test/newTraits.js、game-sw.js、CLAUDE.md（戻し方の索引）、docs/指摘台帳.md（B87 完了・B90 一部）

## 未解決・SHO への相談
- **long_feed（ロングフィード）の LNG +3 が試合中に効いていない疑い**（今回の範囲外で見つけた）: `applyPlayerInput` が `m.ab` に足すが、消耗の計算（match.js の FT_ON）が毎 tick `m.ab0` から作り直すので消える。`trait.js 160 trait:long_feed` が特性なしと完全に同じ結果。GK の GKD・無回転FK の SET は消耗の対象外なので効いている。直すと long_feed を持つ選手のいる試合の結果が変わる（版上げ）
- GitHub Actions は枠切れ（PR の自動試験は動かない。手元の npm test フル・sim を通した）

## 次にやる人への引き継ぎ
- 2回目: link_up・target_man・overlap・switch_play。ui/playerLabel.js の `NO_EFFECT` から外す・sim/test/newTraits.js の `ACTIVE` に足す・data/traits.js の説明を書き直す
- 測定は `tools/trait.js`（2行目の B90 の指標は必要なら足す）と `TRAITS=` の calib・freeze
