# 作業メモ: 2026-11-19 Claude-engine セットプレー設定と10人配置（v34）

- 状態: 測定完了・npm test 実行後にコミット。
- 担当範囲: engine/（match.js・decide.js・brain.js・zones.js・consts.js）・tools/（test.js・golden.json）・data/selfcheck.js・CLAUDE.md・README.md・docs/UI要望_2026-11-19_観戦画面.md
- 目的: SHO の指摘（コーナーのショートが多い・CK/FKのやり方とキッカーを設定したい・退場時の10人配置）。
- 変えたこと: 入力 teams[k].setp（キッカー・やり方）、コーナーの浮き球は16m以上、退場者の領域を近い味方2人が引き継ぐ（入力 zones10 で指定可）。ENGINE_VERSION 34。
- 確認したこと: コーナーの15m未満 41→4%。標準どうし 得点 3.42。一律差3 86.0%。高プレス 対 標準 約65%。固まり 0。
- 未解決・SHO への相談: 設定UI（戦術画面・ゾーン編集の「○番が退場したとき」）は未実装。`docs/UI要望_2026-11-19_観戦画面.md` の追記が入力の仕様。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v34の記録_セットプレー設定と10人配置.md`。
