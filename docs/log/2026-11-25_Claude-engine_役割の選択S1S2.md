# 作業メモ: 2026-11-25 Claude-engine 役割の選択 S1・S2

- 状態: 完了
- 担当範囲: `data/roles.js`（新規）・`engine/zones.js`・`engine/match.js`・`tools/role.js`（新規）・`tools/test.js`・`docs/設計/役割の選択.md`・`docs/指摘台帳.md`
- ブランチ: `ai/claude-engine-role-s1s2`
- 目的: 役割の選択（設計書 `docs/設計/役割の選択.md`）の S1（役割の表・領域の差分・警告）と S2（エンジン入力 `teams[k].roles`）。使わなければ従来と同じ（golden 不変・`ENGINE_VERSION` 41 のまま）。

## 変えたファイル
- `data/roles.js`（新規）: 11役割・クラスの写し（`ROLE_CLS`）・陣形ごとの標準の役割（`STD_ROLES`）・選べる範囲（`slotKind`/`roleOptions`）・差分表（`ROLE_DELTA`）・`roleShift`・`resolveRoles`（検証）・`formWithRoles`・`roleAptitude`（適性の式 案A）・`roleZoneFit`（ずれの警告）。
- `engine/zones.js`: `roleZones(name, custom, roles)`（標準の表＋差分→升。`fitCells` で近い1〜3升へ）。
- `engine/match.js`: `createMatch` が `T.roles` を検証し、陣形を `formWithRoles` で作る（クラス・持ち場・rest・nb・kick）。領域の表は、自分の表（`T.zones`）が無ければ `roleZones` の表。
- `tools/role.js`（新規）: `list`（全陣形・全スロット・全役割の領域の中心のずれ＋標準の一致検査）・`digest`（省略／空／全標準でチェック値一致）・`N "4-4-2:5=WG"`（対 標準の測定）・`N pairs`（SHO の8組を両方向）。
- `tools/test.js`: `role:` を追加。

## 確認したこと
- 標準の役割: クラスは全陣形で元の陣形と一致（3バックの WB は W のまま）。`roleZones`・`formWithRoles` は標準の指定で null／元の配列そのもの（`node tools/role.js list` の検査）。
- チェック値: 省略・空・全部標準の指定で一致（11陣形×2シード＝22試合。`node tools/role.js digest 2`。試験 `role:` は4陣形）。
- 領域の中心のずれ（理想＝標準の中心＋差分と、升に当てはめた結果。334通り・領域 2004 個）: 奥行 最大 5.0m（平均 2.2m）・横 最大 5.4m（平均 0.6m）。
- 保存→復元・同じ入力の再現: `role:` で確認。
- 8組の対 標準（`node tools/role.js 60 pairs`。4-4-2 など該当の陣形どうし・能力はすべて10・チーム0 だけ指定・シード 9000〜9059。誤差は勝ち点率で約 4.5pt・得点差で約 ±0.2）:

| 組と向き | 指定 | 勝ち点率 | 得点差 | 枠の平均位置 x（チーム0／対照 m） |
|---|---|---|---|---|
| SB→WB | 4-4-2:1=WB | 53.9% | +0.43 | -10.9 ／ -14.4 |
| WB→SB | 3-5-2:4=SB | 42.8% | 0.00 | -3.1 ／ 1.8 |
| DM→CM | 4-3-3:6=CM | 38.3% | -0.23 | -1.8 ／ -6.0 |
| CM→DM | 4-4-2:6=DM | 45.6% | +0.03 | -9.8 ／ -2.9 |
| CM→AM | 4-1-4-1:7=AM | 49.4% | +0.22 | 7.9 ／ 3.3 |
| AM→CM | 4-3-1-2:8=CM | 52.8% | +0.37 | 4.4 ／ 8.8 |
| WB→SMF | 3-5-2:4=SMF | 48.9% | +0.05 | 1.0 ／ 1.5 |
| SMF→WB | 4-4-2:5=WB | 38.9% | -0.17 | 5.7 ／ 4.9 |
| SMF→WG | 4-4-2:5=WG | 37.8% | -0.30 | 8.7 ／ 5.8 |
| WG→SMF | 4-3-3:8=SMF | 42.8% | -0.15 | 13.2 ／ 15.7 |
| WG→SS | 4-3-3:8=SS | 45.0% | -0.27 | 15.9 ／ 15.7（|y| 9.6 ／ 14.1） |
| SS→WG | 3-4-2-1:8=WG | 50.0% | +0.08 | 15.5 ／ 14.0（|y| 10.3 ／ 8.2） |
| SS→CF | 4-4-1-1:9=CF | 47.2% | -0.22 | 14.7 ／ 13.6 |
| CF→SS | 4-4-2:9=SS | 42.2% | +0.02 | 16.3 ／ 16.6 |
| SS→AM | 4-4-1-1:9=AM | 46.7% | -0.02 | 13.4 ／ 13.7 |
| AM→SS | 4-2-3-1:8=SS | 40.0% | -0.05 | 10.4 ／ 9.9 |

  → 極端に偏る組は無い（16通りとも勝ち点率 38〜54%・得点差 -0.30〜+0.43。最大でも 2σ 前後）。位置は役割の向きに動く（DM→CM +4.2m・CM→AM +4.6m・AM→CM -4.4m・SMF→WG +2.9m・SB→WB +3.5m・WG→SS は横 |y| 14.1→9.6）。差が小さい組（WB↔SMF・SS↔CF・SS↔AM。差分が 4〜6m）は、勝敗も位置もほぼ変わらない。勝ち点率が 40% 前後の組（SMF→WG・DM→CM・SMF→WB・AM→SS）は、同じ向きの逆（WG→SMF・CM→DM など）と合わせて見ると、一方向に偏ってはいない（誤差の範囲）。
- フルの `npm test`（quick 81件・effects 15件。golden・selfcheck・lint を含む）全通過。`node sim/test/run.js` 全通過（PWA 資産 164 本を `node sim/test/refreshPwa.js` で更新）。

## 気づき・SHO への相談
- 差分の数値（設計書 §3.4）は案のまま。測定では、クラスの動き（WB は SB のクラス・SMF/WG は W・SS は A）の違いより、領域の動かし方（奥行 4〜10m）のほうが位置に効いている。SS を CF や AM に近づけたいなど、調整したいときは `ROLE_DELTA`（`data/roles.js`）を直し、`tools/role.js list` で確かめる。
- 「CF→DM」のように、グループ内なら離れた役割（奥行 -27m）も選べる（設計どおり）。大きく動かすときは画面の警告（`roleZoneFit`）が頼り。

## 次にやる人への引き継ぎ
- S5（sim・画面。ChatGPT）: `roleAptitude`（適性）・`roleOptions`（選べる範囲）・`STD_ROLES`・`roleZoneFit`（警告）・`roleZones`（役割を変えたときのゾーンの初期値。`teams[k].zones` にそのまま渡せる書式）を使う。エンジンへは `teams[k].roles = { '5': 'WG' }`（スロット 1〜10）。陣形を変えたら roles は捨てる。
- S3（エンジン）: 試合中・退場時の変更（`{type:'zones', roles, abs}`・`zones10.roles`）。
