# 作業メモ: 2026-12-02 Claude-success 第8回 試合中の個人指示の変更と吹き出しの成果判定

- 状態: 作業中
- 担当範囲: ui/successLive.js ほか ui/success*、sim/success/check.js、sim/test/、docs/、PWA資産。**＋ sim/friendly.js の validMatchInput に type:'instr' を1か所足す（SHO 承認）**
- ブランチ: ai/claude-success-round8
- 目的: 試合中に個人指示を変えるボタン／指示系の吹き出しを成果として数える／保存の検査が instr を受け入れる（版は上げない）
- 前提: PR #214・#209 は main にマージ済みを確認
- 見つけたこと: 試合中に instr を足すと、次の交代（MatchSession の作り直し）で「試合入力が不正です」になる（validMatchInput が instr を拒否）。実測で確認 → SHO が friendly.js への追加を承認
- 決定（SHO）: B29＝A、B24＝B（段階2）。B22 は今回なし。保存の版・save.js・store.js・consts.js は触らない
- 変えたファイル: （追記する）
- 確認したこと: （追記する）
- 未解決・SHO への相談: （追記する）
