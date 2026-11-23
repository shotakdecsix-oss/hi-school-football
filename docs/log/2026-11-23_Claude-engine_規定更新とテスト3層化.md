# 作業メモ: 2026-11-23 Claude-engine 規定の更新とテストの3層化

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: AGENTS.md・docs/README.md・docs/進行表.md（新規）・CLAUDE.md の分担の行・README.md のコマンド2行・tools/test.js・package.json
- ブランチ: ai/claude-engine-rules-testtiers
- 目的: 司令塔の新設と本番反映の自律化を規定に反映する。npm test を quick／effects の3層に分ける（エンジンの挙動は変えない。ENGINE_VERSION・golden 据え置き）
- 変えたファイル: 上の範囲。AGENTS.md は §4（担当表を6担当に）・§5（手続を本番反映まで自律に。例外・連絡・新チャット移行・usage limit 時の代行を追記）。「エンジン担当以外は main に直接 push しない」「Claude への相談は SHO が頼んだときだけ」は廃止
- 確認したこと:
  - `npm test`（フル）相当: 計測つきの全件実行（86件）が通り、続けて `npm run test:quick`（71件）と `npm run test:effects`（15件）をそれぞれ実行して通った（quick+effects=86件）。閾値・試合数・検査内容は変えていない
  - 実測（このコンテナ。SHO の PC はこの約半分の見込み・未確認）: test:quick 71件 約209秒（SHO の PC で約1.5〜2分の見込み）／ test:effects 15件 約1270秒 ／ フル 約1480秒
  - 当初の依頼の重い4件（攻撃の指示 223秒・切り替え 174秒・後ろからつなぐ 88秒・守備の指示 50秒）だけだと quick が約920秒のままで目標に届かないため、同じ種類の統計テスト11件も effects に入れた
- quick から外した検査（effects 15件。名前の先頭で照合。`tools/test.js` の `HEAVY`）: tactics: 攻撃の指示（幅・テンポ・攻め方・リスク）／transition: 切り替え（失った直後・奪った直後）／tactics: 後ろからつなぐ陣形・擬似カウンター／tactics: 守備の指示が陣形に効く／tactics: 組み立て（build）／percept: 認知ありは…パスが減る／offside／foul／card（2件）／setp／block／cross: 試合全体／onetouch: 試合全体／gk: 配球。残った quick は 決定性・保存復元・golden・lint・ゾーン表・特性・怪我以外の機能の検査・固まり検査（freeze）など
- 使い方: `npm run test:quick`（`node tools/test.js --quick`）、`npm run test:effects`（`--effects`）。`TIMING=1` で検査ごとの秒数、最後に層ごとの件数・秒数が出る。Windows の PowerShell でも動く（環境変数でなく引数）
- 未解決・SHO への相談: 並列化（任意）は未着手。quick に入れる・外すの線引きは SHO の PC の実測で見直してよい（HEAVY の配列を直す）
- 次にやる人への引き継ぎ: v40 は別ブランチ ai/claude-engine-playmemo（push 済み・main 未反映。ChatGPT の検証待ち）。v40 を main に入れるときは、この変更（tools/test.js の層分け）との衝突に注意（v40 側の tools/test.js にも新しい検査 `down:`・`injury:`・`xg:` がある。injury・xg は quick に残る）
