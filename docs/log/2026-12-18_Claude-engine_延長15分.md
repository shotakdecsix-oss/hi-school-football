# 作業メモ: 2026-12-18 Claude 天皇杯と日本代表の決勝Tの延長を15分×2に

- 状態: 完了
- 担当範囲: data/rules.js、sim/success/consts.js、sim/worldMatch.js（engine/ は触らない）
- ブランチ: ai/claude-engine-et15
- 目的: SHO 決定（2026-12-18）。天皇杯・日本代表の決勝トーナメントは、90分で同点なら延長15分×2→PK。県予選は現状のまま（全県が神奈川の構成を共用）。脳振盪交代・飲水・2026/27規則の4点は見送り
- 変えたこと: `RULES.koEt15`（45分・延長15分・PK・5人3回）を追加して保存の検査が通るようにした。天皇杯（CUPS.emperor.rules）の et を10→15。代表の決勝T（ui/nationalPlay.js・sim/success/ntCup.js）は CUPS.emperor.rules を参照しているので同時に15分になる。WORLD_MATCH_RULES は koEt15 と同じ値の参照にした（値は同じ）
- 保存形式: SCHEMA・版は不変。旧の延長10分（NATIONAL_RULES[2] と同じ値）の記録も、従来どおり検査を通る
- 結果が変わるもの: 延長に入る天皇杯・代表の決勝Tの試合だけ（延長に入るまでは同じ）。ENGINE_VERSION は不変
- 確認したこと: 下に記入
- 確認: `npm run test:quick` 134件通過。sim の個別試験を実行して通過: successCup・pro・successNtCup・nationalCycle・successNt・successNtMatch・uiFix3・v39Handoff・weather・compEnd・univPro。validRules は新（延長15分）・旧（延長10分＝NATIONAL_RULES[2]）の両方が true
- 未確認: `node sim/test/run.js`（全体）は30分の上限で止まり、結果が出ていない（上の個別試験は通過）。engine/ は不変のため `npm test`（フル）は未実行。画面は未確認
- 見送り（SHO 2026-12-18）: 脳振盪交代・飲水／クーリングブレイク・2026/27規則の4点。県予選は現状のまま（神奈川の構成を全県で共用）
