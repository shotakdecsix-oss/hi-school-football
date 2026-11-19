# 作業メモ: 2026-11-19 Claude-engine GKの安全第一（v33）

- 状態: 測定・テスト完了（npm test は結果を確認のうえコミット）。
- 担当範囲: engine/（brain.js・decide.js・consts.js）・data/selfcheck.js・tools/golden.json・CLAUDE.md・README.md
- 目的: SHO の指摘（GKに寄せないと緊張感がない。奪われると即失点なので、GKは寄せられても安全第一の素早いプレーに）。
- 変えたこと: 相手GKが持っているとき1人だけプレス（brain.js `gkHold`）。寄せられたGK（圧力 ≥0.35）は、成功見込み ≥0.85 の短いパスがあれば最も確実なものを選ぶ（decide.js `GKS_*`）。初速 SHT_V −4。ENGINE_VERSION 33。
- 確認したこと: 標準どうし 得点 3.58・シュート 49.9。一律差3 84.7%。固まり 0。高プレス 対 標準 96試合 約70.5%。
- 未解決・SHO への相談: 高プレス 対 標準が目標（≲60%）を超えた。許容するか、プレスなしに戻すか。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v33の記録_GKの安全第一.md`。次はセットプレー設定（CK・FKのやり方・キッカー）と退場時の10人配置。
