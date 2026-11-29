# 記録再生のずれ（2026-11-29）
- 原因: sim。公式戦の入力 `importance`（試合の重要度）が `matchRecord` に保存されず、`replayInput` で欠けた。気質の特性（大舞台・逆境など）が重要度で効くため、重要度が 0.5 を超える試合（10月3日=0.5超）だけ digest がずれた（スコアは同じことがある）。エンジンは決定的（入力が同じなら一致）。
- 再現: `node tools/replaycheck.js 12`（修正前 6/12 NG、修正後 全一致。`TAC=1` で戦術変更・交代つき）。入力の差は importance だけだった。
- 修正: `matchRecord` が `input.importance` を任意項目で保存、`replayInput` が戻す（必須項目・型の変更なし）。回帰試験は sim/test/competitions.js。engine/ は無変更（ENGINE_VERSION・golden 不変）。
- 影響: 修正前に保存した公式戦（importance>0.5）は再生が保存時とずれる。check 値は書き換えない。画面の「保存された試合結果」止まりは、エンジン版が違う記録の保護（既存）の可能性が高い（9月19日が v49 より前の版なら）。理由の表示は UI（ChatGPT）。
- 旧記録の救済案: 大会と節から `matchImportance` で復元して再生する（UI/sim 側）。
