# 作業メモ: 2026-12-05 Claude-success 段階4-a 移籍オファーと飛び級

- 状態: 完了（PR・マージは報告参照）
- 担当範囲: sim/success/・ui/success*・tools/successYears.js・関係する試験と docs（engine/・高校モードの保存・4-b〜4-d は触らない）
- ブランチ: ai/claude-success-4a-transfer
- 目的: オフに移籍オファー（同じ段階・上・飛び級）が来て、SHO が選ぶ。断れば残留。保存は版7（SHO 2026-12-05 承認。移行なし）
- 設計: docs/設計/サクセス移籍とオファー.md
- 変えたファイル: sim/success/transfer.js（新規）・consts.js・rng.js・season.js・state.js・check.js／ui/successYear.js・successApp.js／tools/successYears.js／sim/test/successTransfer.js（新規）・success.js・successJoin.js・run.js／PWA資産（refreshPwa）／docs/設計/サクセス移籍とオファー.md（新規）・サクセス年度またぎ.md（追記）
- 確認したこと: npm run test:quick 全通過／node sim/test/run.js 全通過（PWA資産は refreshPwa で更新後に --check OK）／node sim/test/successTransfer.js 8件／tools/successYears.js 200キャリア（種1〜200・断る/up/all）と確認用（種100000〜・断る/up）。結果の表は設計メモ §6。
  画面（ui/successYear.js）は構文確認のみ。ブラウザでの表示・操作は未確認。
- 未解決・SHO への相談: ①画面の実機確認（オフで移籍オファー→選ぶ→キャンプ）②growth.grow（10年の総合力の伸び 平均 18.5、目安 12〜18）は移籍と無関係で旧版から外れている（Y5調整後の値。断る方針は旧版と同じ進み方）③オファーの数値（同じ段階 6%・上 30%・飛び級 50%・在籍2季・評価45・出場30%）は案のまま
- 次にやる人への引き継ぎ: 4-b 面談（docs/設計/部員との交流.md §7）。版は上げず、任意の項目で足す

## 追記: オファーをもっと頻繁に（ブランチ ai/claude-success-4a-offer-rate）
- 変えた定数・旧値・測定の表は 設計メモ §7。変えたのは sim/success/consts.js の TRANSFER と transfer.js（coolK の1行）・試験の頻度範囲・docs だけ。保存形式（版7）は変えていない。
- 戻すとき: TRANSFER を旧値（minEval 45・minShare 0.3・chance same 6/up 30/jump 50・contractK [1.5,1,0.4]）にし、coolK を 1 にする。
