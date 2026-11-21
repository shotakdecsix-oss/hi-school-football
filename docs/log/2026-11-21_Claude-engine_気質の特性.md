# 気質の特性（逆境・終盤・大舞台・鼓舞）

エンジン入力の追加。特性が無ければ従来と同じ動き（golden 不変・ENGINE_VERSION は上げていない）。

## 入力（ChatGPT / sim 側）
- `teams[k].players[s].traits`・`bench[b].traits` に、次の id を入れられる（`data/traits.js` の `TRAITS`。kind は 'mind'。最大4個は従来どおり）:
  - `clutch` 逆境に強い（負けているとき上がる）／`late_hero` 終了間際の男（後半の終盤に上がる）／`big_stage` 大舞台に強い／`big_stage_weak` 大舞台に弱い（短所）／`inspire` 鼓舞する（近くの味方が上がる。負けているときは特に）。
- 大舞台の 2つは 試合の入力 `input.importance`（0〜1。0.5 以下は効かない・1 で最大）を使う。省略は 0。重要な試合（決勝・ライバル戦など）に sim が値を渡す。
- 効きは、技術・判断の能力（パス・止める・ドリブル・シュート・守備など12個）の実効値の上乗せ。足の速さ・体力は変えない。1人だけなら小さい（全員に付けた極端な設定で、大舞台の強/弱が 勝ち点率 約61/28%）。

## 画面側のお願い
- 特性の選択・表示の UI に 5つを足す（`TRAITS` の name・desc をそのまま使える）。
- 確認: `node tools/trait.js 60 "imp:1+trait:big_stage"`（`imp:` で重さ）、試験 `mind:`。
