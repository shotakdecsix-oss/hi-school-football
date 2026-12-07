# B65 N-5: 代表の判定・試合・大会の sim/national/ への切り出し（サクセス Claude・2026-12-07）

結果は1ビットも変えていない（保存は版7のまま・engine/ は触っていない）。

## やったこと
- `sim/national/` を新設: `consts.js`（代表の数値）・`rng.js`（`NP`）・`score.js`（簡易の得点）・`call.js`（招集式・対戦国・親善試合）・`cup.js`（大会の組み合わせと結果）。コードは元のまま移し、`P` → `NP` の置き換えだけ。
- `sim/success/consts.js`・`league.js`・`ntCall.js`・`ntCup.js` は再 export（呼び出し側・試験・tools の import は変更なし）。
- 規則: hero・クラブ・セーブを読むものは success に残す／読まないものは national。national は success を import しない。
- 境界の一覧は設計書 B65 §7-1。
- 例外: 名簿づくり・`prepareMatch` の代表版は success の部品に依存するので移していない（設計書 §7-1 末尾）。

## 確認
- 固定入力の出力（`sim/test/nationalGolden.mjs`: 大会の出場国・組・決勝トーナメント〔全部埋め／途中〕・ntGames・ntOpponents・招集率/抽選・ntStart/ntLine・simpleScore・nationGap・ntMin/ntStrength、約114万字）の sha256 が、移す前と移した後で一致（`bd8f3589…5ef5`）。
- 新試験 `sim/test/successNational.js`（run.js に登録）: 上の sha256・`NP` と `P` の番号の一致・national が success を import しないこと。
- `node sim/test/run.js` 全通過、`npm run test:quick` 通過、refreshPwa 済み。
- 60キャリア簡易測定（`tools/successYears.js --careers 60 --workers 2`）は下の結果を参照（A代表到達 36.7%・0.66回/季が前回値）。

## 戻し方
`sim/success/` の4ファイルを移す前（e1add4b）の内容に戻し、`sim/national/` を削除する。
