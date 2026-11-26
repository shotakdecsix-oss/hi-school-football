# 作業メモ: 2026-11-26 Claude（機能代行） 出場不可選手の席だけ入れ替え

- 状態: 完了／ブランチ `ai/claude-proxy-lineup-repair`
- SHO: 出場停止・負傷者がいるとベーススタメンを捨てて自動選出に見える → 出場不可の席だけ入れ替え、控えも玉突き。
- 原因: `baseSetup(state, eligible)` が、保存済み18人のうち1人でも出場不可だと全体を `automaticLineup` に差し替えていた。
- 直し: `sim/friendly.js` に `repairLineup`。保存済みの並びを残し、先発の欠員は控え→ベンチ外の順に `slotAptitude(formation, slot, roles, p)` が最も高い人で埋める（GK席はGK向きだけ。控えにいなければベンチ外から）。控えの欠員はベンチ外から補い、GK不在なら優先してGKを入れる。埋められなければ従来の `automaticLineup`（11人未満は従来どおり例外）。`eligible` を渡した呼び出しだけが対象（`baseSetup(state)` は従来と同じ）。保存（`state.club.lineup`）は書き換えない。役割・個人指示・陣形は保存どおり。
- 通知（「○○→△△」の1行）は省略（baseSetup の戻りに足す先が無く、保存形式に触れないため）。
- 試験: `sim/test/lineupRepair.js`（全員可で従来一致・先発1人・先発2人＋控え1人・GK・保存不変・極端ケース）。
