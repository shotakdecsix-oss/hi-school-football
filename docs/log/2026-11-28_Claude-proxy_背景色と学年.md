# 2026-11-28 背景色のユニ色連動と学年表示（Claude 代行）
ブランチ ai/claude-proxy-bgcolor。engine/・data/ は未変更（`data/kits.js` は読むだけ）。保存形式は変更なし（設定は localStorage `hsf:ui:kitTheme` のみ）。

## ① 背景・アクセント色のユニ色連動
- `tools/themeCss.py`（1回だけ実行済み）で ui/*.css の暗い緑系（chrome）・黄色系（accent）の色 115種を `var(--tN,元の色)` に置換（既定の見た目は同じ）。一覧は `ui/themeTokens.js`。ピッチのグラデーション・状態色（赤・緑・白）は対象外。
- `ui/theme.js`: 自校の `schoolKit().main` の色相・彩度に置き換え。文字に使う色は背景との比 4.8 以上に明度を上げて保証（AA 目安 4.5）。アクセントは明度 0.6 以上。白・灰・黒のユニは無彩色。
- `ui/app.js`: 自校変更・設定で即反映。設定ダイアログに「画面の色を校のユニフォーム色に合わせる」（既定オン。オフで上書きを全部外す）。
- 試験 `node sim/test/theme.js`（黄・白・黒・紺・赤・緑・橙・紫・灰: 最低コントラスト 4.84）。
- 撮影: docs/log/img/2026-11-28_kit-{yellow,navy,red,white,green}-{667,844,932}.png（選手一覧 667×375・スタメン 844×390・日程 932×430）。

## ② 学年表示を足した画面（PlayerLabel `grade`）
個人指示・選手詳細ヘッダー・交代画面（控え・予約の履歴）・退場/負傷時の配置・実績（actions）・候補の現在選手（tactics）・年度の振り返り/報告（seasonReview）ほか。
出さない所: 卒業生（alumni・club 卒業生詳細。卒業済みで学年が意味を持たない）／相手校の注目選手（opponentInfo。データに学年が無い）／スカウト候補（`limited`。情報未確認）。
