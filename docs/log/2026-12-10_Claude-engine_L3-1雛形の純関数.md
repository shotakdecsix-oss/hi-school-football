# 作業メモ: 2026-12-10 Claude-engine 層3 L3-1 配置の役割の雛形の純関数

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/zones.js・data/roles.js・tools/test.js・tools/shapeset.js・tools/role.js・game-sw.js（PWA 資産）
- ブランチ: ai/claude-l3-1-shape-role-zones
- 目的: 配置（shape）の選手の役割に合わせて表の行をずらす純関数を用意する（docs/design/zones-layer3.md §3・§5）。結果不変（golden・ENGINE_VERSION 62 据え置き）
- 変えたファイル:
  - engine/zones.js: `shiftZonesRow(T, slot, dd, lf)`（1人ぶんの6局面をずらした新しい表を返す。T は変えない）・`shapeRoleZones(shape, T, roles)`（T 省略＝shapeZones。標準と違う役割の行だけずらす。変更が無ければ T をそのまま返す。検査は resolveShapeRoles）を公開。`roleZones` は同じ中身（shiftRow）を使う形に。
  - data/roles.js: `kindShift(kind, std, role)` を公開（roleShift の中身）。`resolveShapeRoles` の戻りに `shift` を追加（エンジンの持ち場・表には使わない＝B2′のまま）。
  - tools/test.js: 試験「L3-1」（roleZones が前と同じ＝全陣形・全枠・全役割の指紋／標準なら T のまま／SB→WB は前・CM→DM は後ろ・他の行は不変・土台を書き換えない／不正は例外）。
  - tools/shapeset.js・tools/role.js: 環境変数 `ROLEZ=1` で役割に合わせて表もずらす（画面の「役割らしく」の模擬）。role.js に「攻撃中の枠 x」（自チーム保持中の平均奥行）を追加。
- 確認したこと:
  - `npm test`（フル）全部通った。`node sim/test/run.js` 全部通った（最初は PWA 資産の古さで止まった → `node sim/test/refreshPwa.js` で更新）。
  - 測定（種 100000〜、ROLEZ=1。front＝サイド WG・中央 CF、back＝サイド SB・中央 DM。shapecmp は役割＋表あり 対 同じ配置の役割なし）:

| 配置 | 全員 | freeze 40（20秒超） | shapecmp n=96 勝ち点率 | 合計得点80分 |
|---|---|---|---|---|
| 2back | front | 0 | 35.1% | 3.46 |
| 2back | back | 0 | **26.7%** | 1.41 |
| 2-3-2-2-1 | front | 0 | 39.2% | 3.65 |
| 2-3-2-2-1 | back | 0 | 58.3% | 2.23 |
| 3-3-1-3 | front | 0 | 46.2% | 2.51 |
| 3-3-1-3 | back | 0 | 46.9% | 1.63 |
| back1 | front | 0 | **14.9%** | 7.20 |
| back1 | back | 0 | 61.8% | 3.15 |
| front6 | front | 0 | 41.3% | 5.42 |
| front6 | back | 0 | **75.0%** | 2.91 |
| sweeper | front | 0 | 49.0% | 1.97 |
| sweeper | back | 0 | 44.4% | 0.78 |

  - 外れた3つの対照（役割だけ・表なし＝今の B2′）: 2back back 45.1%・back1 front 50.0%・front6 back 54.2%（すべて範囲内）。外れは表をずらした効き（後ろ1人の back1 を全員前へ → 守備が崩れる／前線6人の front6 を全員後ろへ → 均整がとれて強くなる）。
  - tools/role.js 96試合 `shape:4-4-2:1=WB`: ROLEZ=1 で攻撃中の枠 x -10.3（対照 -14.7。**+4.4m 前**）・平均 -10.8/-13.7。表なしは -14.9/-14.8（動かない）。勝ち点率は 37.8%（表なし 47.9%。約2σ）。
- 未解決・SHO への相談:
  - 「全員を役割らしく」を極端な配置に当てると勝ち点率が大きく動く（15〜75%）。エンジンが自動で使うものではない（結果不変）が、画面で一括ボタンを出すなら注意書きか、一括は付けず1人ずつにするかを決めたい。
  - 4-4-2 の SB→WB を表ごと前へ出すと勝ち点率が下がる傾向（37.8% 対 47.9%。96試合で約2σ）。役割の雛形の強さ（ROLE_DELTA）の見直しが要るかは要判断。
- 次にやる人への引き継ぎ: 画面（層3 L3-2 以降）は `shapeRoleZones(shape, 今の表, roles)` で雛形を作り、入力 zones に入れる。試合中に役割を変えるときも必ず今の表を渡す（設計 §5 の注意）。
