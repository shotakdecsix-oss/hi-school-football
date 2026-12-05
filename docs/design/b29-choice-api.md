# 決定的場面の選択（B29 案A）: サクセス側への仕様

2026-12-05 エンジン担当。主人公にボールが来た決定的場面で試合を止め、シュート・パス・ドリブルを選ばせるためのエンジンの入口。
**選択の入力が無い試合は結果が1ビットも変わらない**（ENGINE_VERSION 55 のまま・golden 不変）。止めても「おまかせ」で続ければ、止めない試合と同じ結果。

## 使うもの（すべて engine/match.js）
| 関数 | 役目 |
|---|---|
| `setChoiceStops(m, opt)` | 止める設定。試合を作ったあと（途中からでもよい）に呼ぶ。`null` で止めない |
| `run(m, until, stop)` | 止まったら**場面の情報**（下の hold）を返す。log の出来事（配列）と区別するには `Array.isArray(r)` |
| `choiceHold(m)` | いま止まっている場面（止まっていなければ `null`） |
| `setChoice(m, choice)` | 止まっている場面の選択を記録する。`'shot'`・`'pass'`・`'dribble'`・`'auto'`（おまかせ） |
| `stepMatch(m)` / `run(...)` | 止まったあと、次に呼ぶとその判断から続く |

## opt（setChoiceStops）
| 項目 | 内容 | 省略 |
|---|---|---|
| `k`, `slot` | 主人公のチーム（0/1）と持ち場番号（1〜10。GK は対象外） | 必須 |
| `max` | 1試合で止まる上限。出場時間で調整するのはサクセス側（例: 80分出場で3、途中出場は比例で減らす） | 3 |
| `dist` | 相手ゴール（中央）までの距離の上限 (m) | 30 |
| `xg` | シュートの xG がこれ以上なら決定的 | 0.06 |
| `passP`・`fwd` | 成功率 passP 以上で、fwd m 以上前に出せるパスがあれば決定的 | 0.55・5 |
| `gap` | 前の選択から次に止まるまでの最短 tick（20 tick = 1秒） | 100 |

- 止まるのは: 主人公がプレー中（再開のキックではない）にボールを持ち、判断する直前（運ぶ途中の再判断・拾った直後）。受ける瞬間のワンタッチ判断では止めない（止めて受けたあと、次の判断で止まる）。
- 回数と間は `changes` の選択の記録（おまかせを含む）から数える。**交代で主人公の持ち場が変わったら、`setChoiceStops` を呼び直す**。
- 設定は入力・記録に入らない（再生に要らない）。ハイライト・スキップでは `setChoiceStops(m, null)` で止めずに進めてよい（その間の場面は数えない）。

## hold（止まった場面の情報。画面に出せる数字）
```
{ t, k, slot, i, x, y, dist, n, max, auto,
  cands: { shot: { xg } | null,
           pass: { p, to, x, y, lob, cross, through } | null,
           dribble: { x, y, dist } | null } }
```
- `t`: 止まった tick。`x,y`: 主人公の位置（ピッチの座標 m）。`dist`: 相手ゴールまで。`n`: この試合で何回目か（上限 `max`）。
- `auto`: エンジン自身が選ぶ種類（`'shot'|'pass'|'dribble'|'other'`。other はクリアなど）。画面で「おまかせ」の中身として見せてもよい。
- `cands.shot.xg`: エンジンのシュートの見込み（試合記録の xG と同じ較正）。
- `cands.pass`: 種類の中で最良のパス。`p` 成功の見込み・`to` 受け手の持ち場番号・`x,y` 狙い先・浮き球／クロス／スペースへか。最良が後ろへのパスのこともある。
- `cands.dribble`: 最良の運ぶ先と距離。
- `null` の種類は選べない（`setChoice` が例外）。

## 選択の記録と再生
- `setChoice` は `m.input.changes` に `{ t, k, type: 'choice', slot, choice }` を足す（`setInstr` と同じ。試合の記録 = 最初の入力 + changes）。
- 選んだ種類の最良を、既存の蹴り・運ぶの式で実行する（能力・調子・疲労・圧力の誤差のまま。うまくいくとは限らない）。
- 止まったあと `setChoice` を呼ばずに進めると、`'auto'` を自動で記録する（回数・間の数え方をそろえるため）。結果は変わらない。
- 再生: `createMatch({ ...最初の入力, changes })` で同じ結果（止める設定は要らない。付けても選び済みの場面では止まらない）。
- 乱数は (種, tick, 選手, 用途) で決まるので、選択で他の選手の乱数は乱れない。エンジン自身と同じ種類を選べば、選ばない試合と同じ結果。

## 保存（snapshot）
- **止まっている間は `snapshot` が例外**（tick の途中のため）。`setChoice` のあと1つ進めてから保存するか、止まる前の snapshot を使う（復元して進めると、同じ場面でまた止まる）。
- `restore` は止まっていた場面を捨てる。選択は `changes` から毎回決まるので、snapshot に新しい項目は無い（保存形式は変わらない）。
- 統計（stats）・演出キュー（cue）・認定（extreme）は、止めても二重に数えない（tick の残りを続けるだけ）。

## 例
```js
const m = createMatch(input);
setChoiceStops(m, { k: 0, slot: hero, max: 3 });
for (;;) {
  const r = run(m, m.t + 20);           // 1秒ずつ描画
  if (r && !Array.isArray(r)) {          // 決定的場面
    const pick = await ui.askChoice(r);  // 'shot' | 'pass' | 'dribble' | 'auto'
    setChoice(m, pick);
  }
  if (m.N[I.PHASE] === PHASE.END) break;
}
// 保存: replay.input.changes に type:'choice' が入る（サクセスの保存の検査は B29-S で確認）
```
