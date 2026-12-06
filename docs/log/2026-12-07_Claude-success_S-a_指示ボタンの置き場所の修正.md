# 作業メモ: 2026-12-07 Claude(サクセス) S-a 指示ボタンの置き場所の修正
- 状態: 完了（画面は未撮影。SHO が本番で確認）
- 症状: 「指示待ち」（2行）の指示ボタンが右下で、下のバーの「再開」「≡」に重なった。
- 修正: ボタンを上段の右（top-right）へ移動し、待ちの状態は小さく1行（「指示待ち」）にした。場面の表示（.sx-scene）はその下へ。ui/success.css・ui/successMatch.js のみ。結果・保存・engine/ は不変。
- 確認: run.js・test:quick・refreshPwa 後の run.js（PR 本文）。画面は未撮影。
