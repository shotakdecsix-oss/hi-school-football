# 作業メモ: 2027-01-02 Claude（サクセス） 線を引いてプレー 段階2（画面）

- 状態: 完了（PR #899・SHO の承認待ち。本番反映なし）
- 担当範囲: `ui/lineShape.js`（新規）・`ui/drawShot.js`・`ui/successChoice.js`・`ui/successWorker.js`・`ui/successMatch.js`（差し込みだけ）・`sim/test/`・`game-sw.js`（資産一覧）
- ブランチ: `ai/claude-line-stage2`
- 目的: 引いた線どおりのドリブル（engine の line.path）・予告・丸へ戻して取り消し・ボタンなしで丸から開始・結果の言葉。engine・保存形式・採点は変えない。
- 変えたファイル: 上のとおり。選択の純関数は `successChoice.js` の `linePlan`、指の動きは `drawShot.js` の `lineGesture`、線の整え・引き直しの間・見込みの間引き・運んだ長さは `lineShape.js`
- 決めた値: 引き直せない間 `LINE_COOL_SEC`=10秒（試合内）・丸の半径 `RING`=30px・味方/ボール/相手とみなす近さ 36px・手ぶれの画面分は 1m まで（`SHAPE.PXM`）
- 確認したこと: `sim/test/successLine.js`・`successChoice.js`・`successPlayFix.js`・`roleDup.js`（除外 36 のまま）・`npm run test:quick` 全部通った。Actions test（手動実行 53224457502・11d436ab）の test と effects が成功。ヘッドレス Chrome で横844×390・縦390×753。実機は未確認
- 未解決・SHO への相談: 引き直せない間の長さ／設計 §7「離した後の薄い線」は未実装（指示の「作るもの」に無い）／結果の言葉のために worker の choiceOutcome に1回分の再生を足した（指示の「eval の受け渡しだけ」より広い）／2D は右下の欄がゴール前に重なることがある
- 次にやる人への引き継ぎ: 今の画面に「指示」ボタンは無いので、引き直しの間が効くのは自動の止まりが10秒以内に続いた時。「指示」を戻す時も同じ決まりが効く
