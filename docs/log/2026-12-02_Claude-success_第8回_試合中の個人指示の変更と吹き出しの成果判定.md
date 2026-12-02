# 作業メモ: 2026-12-02 Claude-success 第8回 試合中の個人指示の変更と吹き出しの成果判定

- 状態: 中断（judge.js の変更が範囲外で止められた。SHO の判断待ち。PR は未マージ）
- 担当範囲: ui/successLive.js ほか ui/success*、sim/success/check.js、sim/test/、docs/、PWA資産。**＋ sim/friendly.js の validMatchInput に type:'instr' を1か所足す（SHO 承認）**
- ブランチ: ai/claude-success-round8
- 目的: 試合中に個人指示を変えるボタン／指示系の吹き出しを成果として数える／保存の検査が instr を受け入れる（版は上げない）
- 前提: PR #214・#209 は main にマージ済みを確認
- 見つけたこと: 試合中に instr を足すと、次の交代（MatchSession の作り直し）で「試合入力が不正です」になる（validMatchInput が instr を拒否）。実測で確認 → SHO が friendly.js への追加を承認
- 決定（SHO）: B29＝A、B24＝B（段階2）。B22 は今回なし。保存の版・save.js・store.js・consts.js は触らない
- 変えたファイル: ui/successLive.js（個人指示を変えるボタン・交代時の注意）、ui/successMatch.js（配線・結果の差し替え）、ui/successWorker.js（type:'instr'）、sim/friendly.js（validMatchInput に instr を1か所）、sim/test/successInstr.js（新規）・run.js（登録）、game-sw.js（PWA）、docs
- しくみ: 指示を替えると worker が観戦中の試合に入れ、同じ変更を最初の入力に足して最後まで計算し直す（成果・得点・保存する記録を、替えたあとの試合にするため。観戦の続きと同じ試合になることを試験で確認）。保存の検査（check.js）は変更なしで受け入れる（試合入力の検査が instr を通すため。版は上げない）
- 確認したこと: `node sim/test/run.js` 全件通過（PWA 資産は更新後に再確認）／`npm run test:quick` 通過／新試験 successInstr（変更→保存→復元・再生で同じ／不正値の拒否／吹き出しの有効化）通過
- 吹き出しの回数（12試合・主人公1人・指示ごと・1試合あたり）: 前に残る 0.9／後ろに残る 1.6／撃つ 1.4／自由に動く 0.8／持ち場を守る(KEEP) 3.6／マンマーク 3.8
- 未解決・SHO への相談:
  1. 【止まった】吹き出しの成果判定（item 3）は sim/success/judge.js の変更が要るが、変えてよいファイルに無く自動判定で止められた。許可してよいか。
  2. 判定の注意: 吹き出し KEEP=6 は「free<-0.5（持ち場を守る）」で、サクセスの場面 instr_keep（つなぐ意識＝shoot:-1）に対応する吹き出しは無い。instr_keep は記録での判定のまま残すのが安全（推奨）
  3. instr_mark は第7回で記録判定から外した場面。吹き出し（3.8回/試合）で数えるなら再び成果になる。数えるか
