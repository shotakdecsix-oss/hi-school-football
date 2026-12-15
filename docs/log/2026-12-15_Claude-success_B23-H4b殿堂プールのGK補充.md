# 作業メモ: 2026-12-15 Claude-success B23 H-4b 殿堂プールの GK 補充

- 状態: 完了（PR #608）
- 担当範囲: sim/national/pool.js・ui/nationalPlayers.js・nationalScreens.js・nationalApp.js、sim/test/hallLink.js・nationalMode.js、tools/hallLinkShots.py、game-sw.js
- ブランチ: ai/claude-success-b23-hall-gk
- 目的（SHO 決定 2026-12-15 B）: 殿堂プールで GK が足りない分だけ歴代カードの GK で補う。補った選手は出どころの印で分かる。保存形式は変えない
- 決めたこと:
  - 補う数 = max(GK が1人になるまで, 23人になるまで)。総合の高い順・同じ人は1枚まで。殿堂が空のときは補わず「殿堂に選手がいません」
  - 補ったカードの ID は pool.cardIds に入る（形は同じ。昔の「サクセスだけ」のセーブは cardIds が空で、そのまま読める）。poolProblem は success で cardIds が GK のカードだけなら許す
  - 印: 殿堂のみのプールの歴代カードは「補」（詳細は「歴代のGKで補った（○年W杯）」）
- 確認したこと: sim/test/hallLink.js 7件・nationalMode・nationalCycle 通過。実ブラウザ 844×390・667×375（docs/log/2026-12-15_B23-H4画面確認_GK補充/。GK なしの殿堂25人→GK1人補って26人招集）
- 全試験: npm run test:quick 134件 全部通った。node sim/test/run.js 全体 通過（454件）。GitHub Actions は課金の都合で起動せず
- 未確認: 実機の IndexedDB。補った GK を含む名簿での長い周期（試験は1試合まで）
