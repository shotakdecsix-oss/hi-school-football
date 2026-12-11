# 作業メモ: 2026-12-11 Claude-success B79-A5a 続きもの サクセスの保存とつなぎ込み

- 状態: 完了（#532）
- 担当範囲: sim/success/（新規 arc.js・interview・state・season・practice・check・save・store・consts・rng）・sim/slotStore.js（読める旧版の任意オプション）・sim/test/（新規 successArc.js・版の数字）・tools/successYears.js（--arc）・docs/
- ブランチ: ai/claude-B79-A5a
- 目的: hero.arc の保存（VERSION 8・版7は読める）・面談への接続・3話目のゲージ加算・ひらめきの置き換えと測定。スイッチ ARC.enabled は false のまま。画面は A5b。

## 結果
- 保存 hero.arc・VERSION 8（版7は読める・読み込みで書き換えない）・面談への接続・3話目のゲージ +30・中断。実装 sim/success/arc.js。
- ひらめき: on のとき 1800→1600。確認用の種で総ゲージ −1.2%・習得までの季 −1〜−3%・10年の伸び同じ（±5%以内）。off は main と一致。
- 確認: npm run test:quick・node sim/test/run.js・refreshPwa・sim/test/successArc.js（8件）ほか success 系。
## 未解決・SHO に確認
- 続きもの由来は総ゲージの約3%（「置き換え20%」の割合にはならない。確率を20%下げると総量は −2% で合格内）。
- 成功ゲージの行き先（練習の場面→意識→ライバルの特性→ゲージ最大）は仮置き。
- 版7の保存枠への上書き保存は許可（自動保存がふさがらないように）。
- 監督との続きものは「同じ組は1回まで」のため1キャリア1回（監督が替わっても b='manager' で同じ組）。
