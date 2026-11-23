# 作業メモ: 2026-11-23 Claude-engine 負傷交代の手動確定API・退場時の継承表・文書

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/match.js・engine/zones.js・tools/test.js・CLAUDE.md・AGENTS.md・docs/README.md・docs/進行表.md・README.md・game-sw.js（PWA資産）
- ブランチ: ai/claude-engine-injury-manual
- 目的: 司令塔の依頼（2026-11-23）(1) 負傷交代を手動で決める API (2) 退場時の自動継承表の取得 (3) 担当表に【サクセス】(4) 進行表 (5) README の現在地
- 変えたファイル: engine/match.js（setInjurySub・injurySubCheck・injuryTick の手動選択）・engine/zones.js（tenZonesTab）・tools/test.js（injsub:・tenzones:）・CLAUDE.md・AGENTS.md・docs/README.md（【サクセス】追加）・docs/進行表.md・README.md（現在地）・game-sw.js（PWA資産）
- 確認したこと: test:quick 76件 全通過（406秒）／test:effects 15件 全通過（1263秒）／sim/test/run.js 全通過。golden 不変（ENGINE_VERSION 40 のまま。N を増やしておらず、injsub が無ければ v40 と同じ動き）。継承表の近似誤差は 110通り・1320領域で中心 最大5.0m・範囲の縁 最大13.6m
- 未解決・SHO への相談: なし
- 次にやる人への引き継ぎ: 画面側（【機能】）は setInjurySub / injurySubCheck / tenZonesTab を使う。使い方は CLAUDE.md の「負傷交代の手動確定と、退場時の継承表の取得（v41 の API）」
