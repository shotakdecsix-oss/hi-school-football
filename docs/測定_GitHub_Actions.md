# 長い測定を GitHub Actions で回す

手元では回さず、ブランチ `measure/○○` に指示ファイルを置いて push する。結果はブランチ `measure-results/<name>` に commit される。仕組みは `.github/workflows/measure.yml`・`tools/measure/`。

## 回し方
1. 測りたいコードから `git checkout -b measure/○○`（**`measure.yml` が入ったコミットから分ける**）。
2. `.measure/request.json` を書いて commit・push。

```json
{
  "name": "v66-check",
  "runs": [
    { "id": "d3",   "tool": "tools/calib.js", "args": ["960", "3", "1", "100000"], "shards": 4 },
    { "id": "base", "tool": "tools/calib.js", "args": ["960", "3", "1", "100000"], "shards": 4, "ref": "main" },
    { "id": "style", "tool": "tools/style.js", "args": ["--n", "96"], "shards": 4 },
    { "id": "rain", "tool": "tools/batch.js", "args": ["--n", "400", "--seed", "100000"], "env": { "WEATHER": "1" }, "shards": 4 }
  ]
}
```

| 項目 | 意味（既定） |
|---|---|
| `name` | 結果ブランチの名前。英数字と `. _ -` |
| `tool`・`args` | 手元で打つコマンドと同じ。件数・種の範囲も引数で指定する |
| `ref` | 測る対象（ブランチ名か40桁SHA。省略＝push したコミット） |
| `env` | 道具の環境変数（`WEATHER`・`WIND`・`TRAITS`・`SHAPE`・`ROLES` など） |
| `shards` | 分割数（1）。全体で 256 ジョブまで、同時に 12 |
| `attemptMinutes` | 1回の上限（30）。超えると打ち切って1回だけやり直す |
| `runs`・`id` | 複数まとめて回すとき。1つだけなら `runs` を省いて直接書いてよい |
| `force` | `true` で、済みの分割も回し直す |

- 分割できる道具: `calib`・`batch`・`style`・`sens`・`freeze`・`trait`・`contrast`・`shapecmp`。通し番号で分けるので、種の集合も合算の式も一括実行と同じ。
- それ以外の `tools/○○.js` は `shards: 1`（画面に出した文字がそのまま結果。ファイルに書くだけの道具は結果が残らない）。分割なしは1ジョブ150分×2回が上限。
- 対象の `ref` の道具に分割対応が無い（この仕組みより前の版）ときは、`shards: 1` にする。

## 分割数の目安
1ジョブ 20〜30分以内にする。runner は 4 コア。下は 2026-12-24 の実測（小件数。`calib` 200試合が 4分18秒）からの換算。

| 道具 | 1試合（1コア） | 1ジョブ約20分の量 |
|---|---|---|
| calib・trait・contrast・shapecmp・sens（4コア） | 約5〜6秒 | 800試合 |
| style（4コア） | 約7秒 | `--n 96`（672試合）は 2 分割 |
| batch・freeze（1コア） | 約3〜4秒 | 300試合 |

準備と合算で、ほかに 1分ほど。

## 結果の読み方
```
git fetch origin measure-results/<name>
git show FETCH_HEAD:summary.md     # 人が読む用（道具の出力そのまま）
git show FETCH_HEAD:summary.json   # complete・各 run の missing・errors・output
```
- `runs/<実行番号>/` に過去の分も残る。`raw/` は分割ごとの生の結果。
- 欠けた分割があると `summary.md` に番号と失敗の末尾が出て、Actions は赤になる。数字は揃った分だけ。
- 合算では `batch` の「所要」の行は出ず、`style` の見出しの秒数は 0 になる（数字は同じ）。

## 再実行
- **欠けた分だけ**: 同じ指示ファイルのまま push し直す（`git commit --allow-empty -m rerun; git push`）。道具・引数・`env`・分割数と、`engine/`・`data/`・`sim/`・`tools/`・`package.json` が同じ分割は、結果ブランチから引き継いで飛ばす。
- Actions の画面からなら「Re-run failed jobs」でもよい。
- 1つも push せずに終わった場合（`plan` の失敗）は、Actions のログに理由が出る。

## 止まりうる要因
- GitHub Actions 自体の障害・runner の停止: その分割が欠ける → 再実行。
- 1回の上限超え: やり直しても超える → `shards` を増やす。
- 同じ `name` を同時に2本回すと、`summary.md` は実行番号の大きい方が残る（両方とも `runs/` にある）。
- 測定の枝も結果の枝も Vercel にはデプロイしない（`vercel.json` の `git.deploymentEnabled`）。用が済んだ枝は消してよい。
