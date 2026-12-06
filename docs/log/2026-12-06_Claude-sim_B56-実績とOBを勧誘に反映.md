# 作業メモ: 2026-12-06 Claude(sim) B56 実績・OB を勧誘に反映

- 状態: 完了（PR のマージ・Vercel 確認は PR に記載）
- 担当範囲: `sim/legacy.js`（新規）、`sim/recruiting.js`（admissionChance）、`sim/standing.js`（候補の質）、`ui/recruiting.js`、`sim/test/legacy.js`・`run.js`。`engine/`・保存形式（版23）・`sim/playerMood.js` は触らない
- ブランチ: ai/claude-b56-legacy
- 目的: 案1（SHO 2026-12-06）。archive.seasons／records／alumni から毎回計算し、勧誘の入部見込みに最大 +15pt、候補の質は上位層を少し増やす。新しい保存項目なし
- 変えたファイル: sim/legacy.js（新規）・sim/recruiting.js（admissionChance に加点）・sim/standing.js（intakeOf の pool に少し加点）・ui/recruiting.js（理由1行）・sim/test/legacy.js（新規）・sim/test/run.js・game-sw.js（refreshPwa）
- 式: 実績点＝各年度の成績（seasonScore と同じ尺度。リーグ0.7・カップ0.3）の指数移動平均（重み0.5）。OB点＝卒業生が到達した最高の段階の重み（大学・社会人0.25、J3 1、J2 1.5、J1 3、海外中堅4・トップ5・世界6、代表+3）の合計。加点＝実績7×点/100 ＋ OB 8×点/(点+12)、上限15pt。候補の質＝格に最大+6（加点に比例）。就職・進学は数えない。声かけ済みの旧方式（legacyOffers）は変えない
- 確認したこと: node sim/test/legacy.js 合格（空／実績だけ／OB だけ／両方・上限／新規ゲームで従来と同じ／保存→読み込みで同じ）。npm run test:quick 合格。node sim/test/run.js は refreshPwa 後に再実行（結果は PR）。engine/ 未変更。SCHEMA_VERSION 23 のまま。Actions は枠切れのため手元が正本
- 未解決・SHO への相談: 加点の重み（上限15pt・ACH_MAX 7・OB_MAX 8・候補の質 +6）は設計の目安から決めた初期値。遊んでみて強すぎ・弱すぎなら legacy.js の定数だけで調整できる
- 次にやる人への引き継ぎ:
