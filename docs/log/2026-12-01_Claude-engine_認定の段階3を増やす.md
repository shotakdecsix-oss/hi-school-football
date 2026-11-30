# 作業メモ: 2026-12-01 Claude-engine 認定の段階3を増やす

- 状態: 完了（SHOが B 案を選択 2026-12-01。解禁指定も合わせて入れた）
- 担当範囲（触るフォルダ・ファイル）: engine/extreme.js・extremeScout.js、tools/xtsum.js・xtsweep.js・test.js、docs/、CLAUDE.md、game-sw.js。ui/・sim/ は触らない。
- ブランチ: ai/claude-engine-extreme-cap
- 目的: 段階3の認定回数を増やす（上限5回・平均2.5〜3回）。解禁時期の opt を仕様にする。
- 変えたファイル: engine/extreme.js（段階3の基準と上限・opt unlockT）、engine/extremeScout.js（写しに unlockT を引き継ぐ）、tools/test.js・xtsum.js・xtsweep.js（新規）、docs/design/extreme-spot-api.md・extreme-combination.md（追補11・12）、CLAUDE.md、game-sw.js、このメモ。ui/・sim/ は未変更。
- 確認したこと:
  - npm test 全通過、node sim/test/run.js 通過、node tools/freeze.js 40 は 20秒超 0 試合。
  - 認定の有無・unlockT の指定で試合結果が同じ（xt: の試験）。ENGINE_VERSION・golden は不変。
  - 本番反映: PR #173（e88bd9a）、Vercel の本番デプロイ READY を確認。
  - 段階3（能力差0）: 認定 2.30±0.18/試合、4〜5回の試合 30%。能力差−2 は 1.46（追補12）。
- 未解決・SHO への相談: 目安の平均2.5〜3回には少し届かない（2.30）。実機の画面では未確認。
- 次にやる人への引き継ぎ（sim/ui 担当）: enableExtreme を呼ぶ所（開始・作り直し・復元・再生）で同じ unlockT を渡す。T と T+C は2年目10月から。場面の n は最大5。
