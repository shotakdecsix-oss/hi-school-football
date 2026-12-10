# 作業メモ: 2026-12-10 Claude-engine 配置と役割の実装 B-1〜B-3（B2′）

- 状態: 完了
- 担当範囲: data/roles.js・engine/match.js・tools/test.js・tools/role.js・tools/shapecmp.js・tools/shapeset.js・tools/calib.js・tools/freeze.js・game-sw.js（PWA 資産）・CLAUDE.md（戻し方の索引）・docs/design/shape-roles.md（B2′ の注記）
- ブランチ: ai/claude-shape-roles
- 目的: 配置（teams[k].shape）にも役割を持たせる。SHO の決定 B2′（役割はクラス ROLE_CLS と適性の名前だけ。持ち場・ゾーン表は位置のまま。ROLE_DELTA・横の倍率は使わない）。入力は roles 流用（番号は shape の順番）。試合中の役割変更（setZones の roles・abs）・zones10 の roles も同時に開く。

## 変えたこと
- B-1（data/roles.js）: `shapeSlots(shape)`（位置ごとの標準の役割・枠の種類・選べる役割。設計 §2.2 の表。陣形と同じ位置・同じ順なら STD_ROLES・slotKind をそのまま）・`resolveShapeRoles`（検査。不正は例外）・`shapeFormWithRoles`（shapeForm のクラスだけを役割から。変更なしなら shapeForm そのもの）。
- B-2（engine/match.js）: 併用の例外3か所を外し、setupForm・initZones（zones10）・zoneChange の shape の分岐で上の関数を呼ぶ。表は今までどおり shapeZones（役割で動かさない）。役割の効きは m.role だけに入り、brain（実行）も decide（AI の見込み）も同じ配列を読む（新しい見込みの式なし）。陣形側の roleShift・roleZones・formWithRoles は触っていない。
- 試験（tools/test.js、shape-roles: 4件）: ①配置＋空／全部標準／同じクラスの役割 ＝ 配置だけ（チェック値まで）・クラスは役割から・持ち場と表は位置のまま・CB≥1 ②不正（未知・選べない・GK/CB・範囲外・配列）は試合前・zones10・試合中で例外 ③試合中の roles・abs を挟んだ保存→復元（JSON 経由も）と記録の再生の一致 ④shapeset の6配置×（全員前・全員後ろ）が最後まで進む。旧試験の「併用は例外」の2行は削除。
- B-3（tools）: `role.js N "shape:<配置>:5=WG"`・`role.js N shapepairs`・環境変数 `ROLES`（'5=WG,8=SMF'・front・back）を calib（両チーム）・freeze（チーム0）・shapecmp（A 側）に。

## 確認したこと
- `npm test`（フル）: 全部通った（golden 不変 → 陣形・配置だけ・役割だけの試合は1ビットも変わらない）。ENGINE_VERSION は上げない。
- `node sim/test/run.js`: 最初は PWA 資産が古くて落ちた → `node sim/test/refreshPwa.js` 後に通過。
- 効き（種 1〜、n=48、`role.js 48 shapepairs 1`）: その選手の平均位置の動きは 0〜3m（SB→SMF −2.8m・SMF→SB +1.3m・CM→DM −0.9m など）。勝ち点率は 34〜49%（n=48 の誤差 約6pt。極端なし）。
- 固まり（種 100000〜、各40試合、`SHAPE=… ROLES=front/back node tools/freeze.js 40 100000`）: 6配置すべて 20秒超 0（最長 8.1秒）。
- 強さ（種 100000〜、n=96、shapecmp）: 2back 全員前 41.7%・全員後ろ 45.1%・sweeper 全員前 41.3%（役割なしの sweeper 同士の対照 37.5%）・4-4-2 の位置で両SB→SMF 59.4%。どれも 35〜65% の内。得点 80分換算は 2back 2.65〜2.69（目安の内）、sweeper 1.30（対照 1.35＝配置そのものの性質）。
- 能力差（`SHAPE=2back node tools/calib.js 100 3 1 100000`）: 役割なし 84.7% → ROLES=front 85.0%（目安 確認用の種で約78%・同じ種の前後で比べる → 変化なし）。

## 未解決・SHO への相談
- B2′ では役割の効きが小さい: 位置はゾーン表で決まり、クラスはその中の動き方（上がる量・寄せ方など）しか変えないため、平均位置の差は 0〜3m。同じクラスの役割（SB/WB・SMF/WG・AM/SS）は動きが全く同じ（適性の名前だけ違う）。
- 自由な配置では標準の役割が SMF 寄りに出る（例: 2back の中盤の大外は SMF。最前列の大外だけ WG）。

## 次にやる人への引き継ぎ
- B-4（高校UI担当）: 札は `shapeSlots(shape)[番号].opts`、標準は `.std`、適性は `roleAptitude(role, pos, shape[番号][1])`。保存形式の変更は要承認。
