# 作業メモ: 2026-12-10 Claude（高校UI） スタメンの連携の見込み表示

- 状態: 完了（#476）
- 担当範囲（触るフォルダ・ファイル）: sim/extremeOutlook.js（新規）・sim/test/・ui/tactics.js（LineupEditor）・ui/lineupCohesion.js・新規 ui/extremeOutlook.js・ui/coach.css。engine/ は触らない（定数・関数は読むだけ）
- ブランチ: ai/claude-lineup-extreme-outlook
- 目的: 戦術のスタメンと試合前のスタメンで、連携の見込み（C の可否・T の高中低）を出す（SHO 2026-12-10）
- 変えたファイル: `sim/extremeOutlook.js`（新規。lineupOutlook＝2画面共通の計算。エンジンの teamTier・combosAmong・XT_TIERS をそのまま使い、試合の入力と同じ cohesionInput・playerTraits から作る）・`ui/extremeOutlook.js`（新規。C の組のアイコン・T の3目盛り・？の説明・図の組の線）・`ui/tactics.js`（LineupEditor に組み込み。戦術・試合前の両方が同じ部品）・`ui/coach.css`（追記）・`sim/test/extremeOutlook.js`（新規）・`sim/test/run.js`（1行）・`tools/xoshots.mjs`（撮影と字数）・`game-sw.js`（refreshPwa）・画像 `docs/log/img_2026-12-10_lineup-outlook/`。engine/・保存形式・試合中の表示は触っていない
- 確認したこと: `node sim/test/extremeOutlook.js`（組がそろう・そろわない・1人が両方は不可・控えは数えない・段階1〜3の境目ちょうどと1%不足・11人未満は T なし・解禁前は「まだ」・未導入セーブ・prepareFriendly の入力で作った試合の teamTier／combosAmong と一致・入れ替えで変わる）／`npm run test:quick` 128件 ok／`node sim/test/run.js`: 1回目は PWA 資産の一覧に新しい2ファイルが無く pwaClosure で落ちた → `node sim/test/refreshPwa.js` で追加し、pwaClosure・refreshPwa を単独で再実行して通過（それより前の339件は ok）／`node tools/xoshots.mjs`: 844×390・667×375、戦術と試合前の両方・全11陣形で切れ・重なり・はみ出し 0。見える字数（絵文字を除く）は戦術 229〜230（844）・221〜222（667）、試合前 247〜248（844）・239〜240（667）。main は戦術 258／215、試合前 241／233（足したのは「C」「+2」「T」「中」「？」の数文字。戦術 844 は見込みの行で図が下がり、むしろ減った）。実機は未確認
- 未解決・SHO への相談: 字数を絵文字も1字2で数える従来の数え方だと、main の時点で戦術のスタメンは 315字（844）あり、250字を超えている（選手カードの名前・型・理解・疲労が大半）。可の組が多いときアイコンは3組まで＋「+n」。同じ特性の人が複数いると、組の線は全部の組み合わせに引く
- 次にやる人への引き継ぎ:
