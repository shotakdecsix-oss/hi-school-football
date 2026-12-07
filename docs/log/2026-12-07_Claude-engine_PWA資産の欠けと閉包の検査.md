# 作業メモ: 2026-12-07 Claude-engine PWA のオフライン資産の欠けと閉包の検査

- 状態: 完了
- 担当範囲: sim/test/（refreshPwa.js・pwaClosure.js・run.js）・game-sw.js（生成物）。SHO の依頼で sim/test/ を触った。engine/ は変えていない
- ブランチ: ai/claude-pwa-closure
- 目的: オフラインで読めない資産をなくし、再発を試験で止める
- 変えたファイル: 上のとおり
- 追加した資産（9件）: render/ の weatherfx・ballspin・pkview・restartview、sim/national/ の consts・score・cup・call・rng
  - 原因: render/ は手書きの一覧に足し忘れ。sim/national/ は収集の対象外だった
- 検査（`sim/test/pwaClosure.js`）: 資産一覧の render/・ui/ の js を起点に、import・再 export・文字列直書きの動的 import・`new URL(…, import.meta.url)` を追う。行き先が一覧に無ければ落ちる
  - 動的 import は除外していない。追えないのは変数で組み立てる指定（2026-12-07 時点で ui/・render/・sim/ に該当なし）と、`node:` などの相対でない指定
  - 起点は一覧にある render/・ui/ のファイル。HTML だけから読むファイルは対象外
- 確認したこと: 修正前の game-sw.js で検査が9件を挙げて落ちる。`node sim/test/run.js`（2回）・`npm run test:quick`（125件）通過。#355・#356 の取り込み後に載せ直し、`node sim/test/run.js` を再実行して通過（資産310件。quick は再実行していない）。GitHub Actions は枠切れ
- 未解決: オフラインの実機での確認は未実施
- 引き継ぎ: game-sw.js が衝突したら、main の版を取ってから `node sim/test/refreshPwa.js`。新しい render/ のファイルは refreshPwa.js の一覧に足す
