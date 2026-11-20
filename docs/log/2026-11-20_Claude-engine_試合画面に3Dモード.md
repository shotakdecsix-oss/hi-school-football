# 2026-11-20 Claude（エンジン担当）: 試合画面に3Dモード

- 状態: 完了（SHOの指示「本番ゲームから3dモードも呼べるように」）。
- 変更: `ui/match3d.js`（新規。3D表示の部品。3Dに切り替えたときに `render/view3d.js`・three を読み込む）・`ui/matches.js`（試合画面の「2D/3D」ボタンと3D表示への切替。数行）・`ui/matches.css`（末尾に3D用）・`render/view3d.js`（コマ間隔が1tick以外でも動くように）・`sim/test/refreshPwa.js`（資産に `render/view3d.js`・`theme3d.js`・`vendor/three.min.js` を追加）・`game-sw.js`（再生成）。`engine/`・`sim/matchSession.js`・ワーカーは変更なし。
- 使い方: 試合画面の右上「3D」→ 左上にカメラ（9種）・画質（低/中/高）の選択。設定は端末に保存（`localStorage` の `fb3d:*`）。既定は 3D オフ・画質「低」・カメラ「中継」。
- 確認: ヘッドレスChromeで試合画面を動かし、3D切替・キックオフ・進行中の描画を確認（エラーなし）。実機（iPhone・Fire HD 8 Plus）は未確認。
- 見え方の注意: 既定の再生速度 ×60 では、試合画面が数秒ずつ進めて結果を返すので、3Dは位置が飛ぶ（なめらかなのはチャンス場面の低速と ×1〜×2）。なめらかに見せたいなら、ワーカーが細かいコマを返す作りが要る（`sim/matchSession.js` 側の変更）。
- 気づいた点（未対応）: `sim/test/competitions.js:113` の「固定入力で延長・PK戦になる」が、現在のエンジン（v35）で失敗する（固定入力 `sim/fixtures/pk-v23.json` は v23 の記録で、その後の変更で再現しなくなった）。この変更とは無関係（変更を外しても同じ）。入力の取り直しが要る。
