# 作業メモ: 2026-12-12 Claude（サクセス担当）B23 戦術設定と周期画面の文字

- 状態: 作業中（戦術設定の方針を SHO に確認中）
- 担当範囲: `ui/national*`、`sim/national/`、その試験、生成物
- ブランチ: `ai/claude-b23-tactics`
- 目的: SHO 実機指摘（2026-12-12）。周期画面の主なボタンに文字を付ける／代表モードに戦術設定を足す
- 変えないもの: engine/、data/nations.js、NT.*・NT_GAP_K・QUAL_GAP_K、sim/success/、高校 SCHEMA・サクセス VERSION、B65 の指紋
- 調査: 戦術の入力は `sim/success/matchInput.js` の inputTeam（STYLES の tac）と `selectLineup`（formation 指定可）。画面の `TacticControls`（ui/tactics.js）は Jリーグモード（ui/proScreens.js Tactics）で使い回し済み。個人指示・ゾーン配置・自由な配置は高校の state 前提
- 確認したこと: 未実施（実装前）
- 未解決・SHO への相談: 出す設定の範囲、設定の時期、保存の任意項目、簡易の扱い
