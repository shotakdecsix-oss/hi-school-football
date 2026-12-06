# 作業メモ: 2026-12-06 Claude-success B58・B60・B59 合宿情報・チーム情報画面・覚醒％の非表示

- 状態: 完了（マージ後）
- 担当範囲（触るフォルダ・ファイル）: ui/successCamp.js・ui/successWeek.js・ui/successTeam.js（新規）・ui/success.css・docs。engine/・保存形式・ui/successMatch.js・successWorker.js は触らない
- ブランチ: ai/claude-success-b58-b60-b59
- 目的: B58 合宿で何が上がるかを見て選べる／B60 チーム情報の画面／B59 飛躍の％を出さない
- 変えたファイル: ui/successTeam.js（新規・チーム情報）、ui/successCamp.js（タブ・飛躍の％を外す）、ui/successWeek.js（練習ごとの「↑上がる能力」・チーム情報タブ・Player を export）、ui/success.css、game-sw.js（refreshPwa）、この作業メモと img_2026-12-06_B58-B60-B59/
- 確認したこと: node sim/test/run.js 通過（22分）、npm run test:quick 全部通過（109件）、refreshPwa 実行済み。横844×390のヘッドレス Chrome で合宿画面（スクロール含む）・選手タブ・チーム情報を撮影（img_2026-12-06_B58-B60-B59/）。タブを往復しても選びかけの練習が消えないことを確認。GitHub Actions は枠切れ（手元が正本）。週の画面（シーズン中）のタブ・「↑上がる能力」は合宿と同じ部品だが、撮影は未確認
- 未解決・SHO への相談: 飛躍の見込みの言い方（手応えあり／まずまず／厳しめ。35%以上・20%以上・未満）は私の案。％は画面から外した。「好む場面」は監督スタイルの STYLE_WEIGHT（要求に選ばれやすい場面）から出している
- 次にやる人への引き継ぎ: 見た目の整えは B62（GPT）
