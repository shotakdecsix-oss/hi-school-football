# B23 D-5 親善の窓と大会を戦う流れ（【サクセス担当】Sonnet）

## SHO の決定
- 保存: hsf-national 版1の任意項目 `run`（進行中の試合結果）と `history`（終えた周期の成績）を足す（版は上げない。無いセーブも読める）。
- 周期: 年1〜3 に W杯予選、年2 にアジアカップ、年4 に W杯。親善の窓は年3回×2試合（B65 のまま）。予選も親善もどちらも組み込む。

## 作ったもの
- `sim/national/cycle.js`: 進行表 TIMELINE（14段: 年1〜3は最初の窓が予選・年2末にアジアカップ・年4末にW杯）、`beginCycle`/`applyGame`/`simGame`/`simStep`/`simCycle`/`startNextCycle`、予選の組と順位表。
- 予選（**暫定案・SHO要確認**）: アジアの3か国（強さの帯ごとに抽選）と日本の総当たり2回戦＝日本6試合（年1〜3の最初の窓×2試合）。上位2位でW杯出場。出られないと W杯なし（記録は -1）。他国どうしは `simpleScore`。
- 大会は B65 の `ntCupBracket`（日本の結果の記録から再現）。簡易は `simpleScore`＋名簿の強さ（`squadStrength`）。
- `ui/nationalPlay.js`: 遊べる試合の準備（`prepareNationalMatch`＋既存の試合画面 `MatchView`）。ノックアウトは延長・PK規定。
- `ui/nationalCycle.js`: 周期の画面（進行表・次の相手・試合／1試合・段・周期の簡易・予選表・大会・成績）。
- `save.js`: run・history の検査（上限・形）と、`phase` が start 以外なら名簿が要る検査。
- 試験 `sim/test/nationalCycle.js`（9件）。B65 の指紋（親善の相手・大会の組み合わせ・簡易の得点）を main の値に固定。

## 測定（簡易・歴代名簿 約130）
強さ130で予選通過 18/30、138で25/30、146で28/30（30シード）。
