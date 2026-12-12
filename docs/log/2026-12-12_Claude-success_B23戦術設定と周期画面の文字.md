# 作業メモ: 2026-12-12 Claude（サクセス担当）B23 戦術設定と周期画面の文字

- 状態: 完了
- 担当範囲: `ui/national*`、`sim/national/`、その試験、生成物
- ブランチ: `ai/claude-b23-tactics`
- 目的: SHO 実機指摘（2026-12-12）。周期画面の主なボタンに文字を付ける／代表モードに戦術設定を足す
- 変えないもの: engine/、data/nations.js、NT.*・NT_GAP_K・QUAL_GAP_K、sim/success/、高校 SCHEMA・サクセス VERSION、B65 の指紋
- 調査: 高校の戦術画面（ui/tactics.js ほか）は部員データの形にだけ依存するので、代表の名簿をその形に写して使い回した（sim/national/tactics.js の schoolView）
- SHO の決定（2026-12-12）: 保存に任意項目を足す（承認）／範囲は「高校モードと同じように」／高校と同じくベース戦術と試合戦術、ベースは以後の招集に引き継ぐ／簡易は戦術を使わない
- 解釈: 試合戦術は高校の試合準備と同じく「その試合だけ」で保存しない。招集し直して外れた選手の席は自動で埋め、個人指示は残す。試合中の変更は代表の観戦画面に無いまま（今回は作らない）
- 出さないもの: 試合準備の「相手」「体調」タブ、浸透・連携の表示（代表に育成が無い）
- 変えたファイル: sim/national/tactics.js（新）・save.js（任意項目 tactics）・match.js（ownTeam）、ui/nationalTactics.js（新）・nationalApp.js・nationalCycle.js・nationalPlay.js・national.css、national.html、ui/tactics.js（学年の無い選手の表示だけ）、sim/test/nationalCycle.js、tools/natTacticsShots.py、生成物
- 確認したこと: `node sim/test/nationalCycle.js` 22件（B65 の指紋の照合を含む）／refreshPwa と --check OK（472 assets）／ヘッドレス Chrome で 844×390・667×375 撮影（エラーなし）。`npm run test:quick`・`node sim/test/run.js` 通過。PR #564
- 未解決・SHO への相談: 実機は未確認。歴代の名簿に同じ背番号の選手がいる（22・14 が2人など。今回の変更前からのデータ）
