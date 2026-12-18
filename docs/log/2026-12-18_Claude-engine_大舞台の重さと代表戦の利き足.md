# 作業メモ: 2026-12-18 Claude-engine 大舞台の重さと代表戦の利き足

- 状態: 完了（SHO 承認 2026-12-18: (a)案A で入れる・(b)見送り）
- 担当範囲: sim/national/match.js、ui/nationalPlay.js、tools/natImp.js（新）、sim/test/nationalImpFoot.js（新）。engine/ は触らない（入力 importance・foot は v38・E3 で受け口済み）
- ブランチ: ai/claude-engine-bigstage-curve-national
- 目的: (a) 代表戦に試合の重さ importance を渡して「大舞台に強い」を効かせる（控えめ）。(b) 戦術未設定の代表戦に利き足を入れて「カーブ」を効かせる。(c) 入力が無ければ従来と同じ（golden 不変）。
- 変えたファイル: 上記
- 変更の中身: sim/national/match.js に `nationalImportance(game, scale)`（親善=渡さない／予選0.6／グループ0.7／KO 0.8〜決勝1.0 を 0.5 から NT_IMP_SCALE=0.5 倍に寄せる＝最大0.75）と、`withFoot`（戦術未設定の代表戦で footInput を入力に入れる）。ui/nationalPlay.js が渡す。engine/ は無変更（importance・foot は受け口済み）。ENGINE_VERSION・golden・保存形式は不変。
- 測定（tools/natImp.js。同じ種で前後。勝ち点率差、Japan 名簿 2006〜2026・おまかせ）: 重さ 0.75 全試合 調整(種1〜)n=300 +3.1±3.4／確認(種100000〜)n=240 +1.4±3.5。0.75 の調整値はこの2回だけ（1.0 は調整のみ +3.1±3.1）。利き足 調整 n=180 −10.4±3.9／確認 n=180 +2.2±4.0（合算 n=360 約−4±3：悪化も改善も言えない）。
- 確認したこと: node sim/test/run.js 通過（refreshPwa 実行後。tail の benchSize・liveLineup・nationalForm も通過）、npm run test:quick 通過。npm test（フル）・freeze は engine/ 無変更のため未実行。GitHub Actions は未確認（課金の状況不明）。
- 未解決・SHO への相談: 重さの定義（選択肢は報告）、承認後に PWA 更新
- 次にやる人への引き継ぎ: SHO 承認前にマージしない

## (b) 利き足は見送り（SHO 2026-12-18）
- 理由: 測定で効果なし・悪化の疑い。勝ち点率差は 調整(種1〜)n=180 −10.4±3.9／確認(種100000〜)n=180 +2.2±4.0（合算 約−4±3）で、カーブの効きが出ていない。
- 現状: `ui/nationalPlay.js` は `withFoot` を渡さない＝従来と同じ。`prepareNationalMatch` の `withFoot`・試験 `sim/test/nationalImpFoot.js`・`tools/natImp.js` は残してある。
- 再測定の手順: `ui/nationalPlay.js` の prepareNationalMatch 呼び出しに `withFoot: true` を足す。`SPEC="2006:base,foot;2010:base,foot;2014:base,foot" node tools/natImp.js 100 1`（調整）→ 良ければ `… 100 100000`（確認）。base は importance・利き足なし、foot は利き足だけ。1試合約4.4秒（2コアで 600試合 約22分）。差が 2標準誤差を超えて正のときだけ入れる。
- 重さ(a)は案A（`nationalImportance`、NT_IMP_SCALE=0.5＝最大0.75）で本番へ。
