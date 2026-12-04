# 作業メモ: 2026-12-04 Claude-success 段階2 Y4-a キャンプの土台

- 状態: 完了（PR #261 を main にマージ・Vercel 成功。ブランチ ai/claude-success-stage2-camp）
- 担当範囲: `sim/success/`（camp.js 新規・state/week/consts/rng/practice）・`ui/successCamp.js`（新規）・`ui/successApp.js`・`ui/successWeek.js`・`ui/successYear.js`・`sim/test/successCamp.js`（新規）・`sim/test/successJoin.js`（新規・試験用）・既存の `sim/test/success*.js`（入団・開幕の入口を直しただけ）・docs/log。`engine/`・試合開始の経路（matchSession.js・ui/matches.js・ワーカー）は触っていない。
- ブランチ: ai/claude-success-stage2-camp
- 目的: 設計 `docs/設計/サクセス年度またぎ.md` §5 のキャンプ（Y4-a）。入団直後／オフのあとに3週、重点3択、最後に飛躍の抽選。保存は版5のまま（移行なし）。

## 決めたこと（設計 §5 のとおり。設計に無い所は ※）
- 流れ: 入団（初年度・解雇のあとも）／オフ → `camp`（3週）→ 開幕。`joinClub` は `camp` で返す。オフの「次へ」は `startCamp`（旧 `startSeason`）。
- 暦: キャンプ中の `clock.day` = 季の始め + 週×7（check.js は元から対応済み）。3週後に開幕日（季の始め+21）。
- 重点: 体づくり（身体系7能力 +50%・疲労×1.25・怪我の危険×1.5）／技術（技術系10能力 +50%）／特性（※練習の場面が特性系のときだけ習得ゲージ +3 毎週。練習の +1 に足す）。重点は最初の週の前に1回だけ決め、キャンプ中は変えない。重点が無いと進めない。
- 飛躍: 確率 = 15 +10(21歳以下) +10(遅咲き) +10(潜在−総合力 ≥ 1.0) +5(努力気質 work≥60) −10(疲労60以上か怪我中)、0〜50%。成功 = 重点の能力ごとに 伸びしろ×30% を +0.3〜+0.8 伸ばす（上限は潜在・能力の上限）。不発 = 重点の能力ごとに +0.1。※特性の重点は「最終週に選んだ練習の場面が伸ばす能力」を群にする（場面が無ければ不発で何も伸びない）。
- 乱数: `rand(seed, P.campBreak=2100, "季:hero", 0, 0, 99)`。状態を持たない。
- お知らせ（飛躍・不発）: `advanceCamp` の戻り値 `camp` で画面に出す。**保存はしない**（最終週のあとの画面を出す間だけ。保存→復元で見られなくなる）。
- キャンプ中は士気の見直し・試合が無い。最後の週の練習試合・プレースタイルは Y4-b。

## 確認したこと
- `node sim/test/successCamp.js`: 6件通過（初年度の流れ・2年目以降の流れ・重点の効き・飛躍の式・分布 2000回・保存→復元と旧版）。
- 分布（2000回、体づくり/技術半々）: 成功 820/2000（期待 793、3σ以内）。成功時の総合力 +2.38（目安 +2〜3）。不発 +0.41。
- `node sim/test/successSeason.js`・`success.js`・`successSub.js`・`successInstr.js`: 通過（入団・開幕の入口は試験用の `successJoin.js` でキャンプを飛ばす）。
- `npm run test:quick`・`node sim/test/run.js`（PASS 9 core groups）・`node sim/test/refreshPwa.js`（260 assets）: 通過。PR の Actions（test）: 成功。
- 未確認: スマホ実機・ブラウザでのキャンプ画面の見た目と操作（Chrome 通し試験は未実施。画面は `ui/successCamp.js`・Node では構文と読み込みだけ確認）。
## 未解決・SHO への相談
- 特性の重点の扱い（※の2点）: 特性系の場面を選ばないと効かない／飛躍の群は最終週の場面の能力。ほかの案があれば。
- 飛躍の平均の確率が約41%（18〜21歳が多いため）。設計 §8-5「18〜22歳で10年に平均2〜4回」の確認は Y5 の試算で。
## 次: Y4-b（最後の週の練習試合・プレースタイル変更）
