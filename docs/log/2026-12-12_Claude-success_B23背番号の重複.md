# 作業メモ: 2026-12-12 Claude（サクセス担当）B23 代表の名簿の背番号の重複

- 状態: 完了
- 担当範囲: `sim/national/`、`ui/national*`、その試験、生成物
- ブランチ: `ai/claude-b23-shirtno`
- 目的: 招集した名簿の中で背番号が重ならないようにする（SHO 指摘）
- 現状: 歴代カードの番号（大会時）がそのまま使われる。おまかせ招集26人で 1・4・5・7・9・10・14・15・22 が重複
- 変えないもの: engine/、data/nations.js、sim/success/、高校・サクセスの保存、B65 の結果
- 決定（SHO）: 重なる分だけ自動で変更／同じ番号は能力が高い方が残す
- 変えたファイル: `sim/national/shirt.js`（新規）、`ui/nationalPlay.js`（試合・戦術画面の名簿）、`ui/nationalScreens.js`（招集画面の表示）、`sim/test/nationalCycle.js`、PWA 生成物
- 実装: 保存しない（名簿から毎回決まる）。空き番号は GK が 1・12・23 を先、フィールドは 1 を使わない。招集を変えると番号が動くことがある
- 確認したこと: npm run test:quick、node sim/test/run.js、nationalCycle 23件（B65 の指紋不変）、successNational、refreshPwa --check、ヘッドレス Chrome の画面撮影でエラーなし
- 未確認: 実機
