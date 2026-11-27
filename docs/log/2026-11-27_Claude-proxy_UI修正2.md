# 2026-11-27 Claude(機能代行) UI修正2 P1 追補（ブランチ ai/claude-proxy-uifix2）

## 状況（中断）
ヘッドレス Chrome の起動（--remote-debugging-port=9337）が自動判定で拒否され、画面テスト・撮影が未実施。コードは書いた。未マージ。P2（ai/claude-proxy-benchpos）は未着手。

## 実装済み（未検証）
- 浸透率（FormationFamiliarity）と「？」を、ツールバー（フォメ・選出・全枠を空に・入れ替え・控え）の末尾に移した（開いたときだけ全幅）。折り返しを減らす。CSS は ui/coach.css 末尾。
- ピッチの高さ clamp(360px, 100vh-96px, 600px)（従来 -130px・上限560）。
- sim/test/handoffScreens.html に view=zone-select を追加（ドロップダウン表記・非編集でタップ選択・編集でタップ不可・ドロップダウン選択）。captureHandoff.js に zone-select-667 を登録。

## 未実施
- node sim/test/captureHandoff.js handoffScreens lineup-label / zone-select の実行
- 667×375・844×390・932×430 の撮影（/tmp/hsf-handoffScreens-*-final.png）と、重なりの確認
- run.js・test:quick・マージ
