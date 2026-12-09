# 作業メモ: 2026-12-10 Claude-data 社会人 FC大阪の差し替えと game.html の 404

- 状態: 作業中
- 担当範囲: data/destinations.js（社会人の一覧）・sim/test/clubRoster.js・game/success/pro/index.html の icon・game-sw.js（refreshPwa）。engine/・保存形式・色は触らない
- ブランチ: ai/claude-community-fc-osaka
- 競合確認: 開いている PR は #453（UI・無関係）だけ。名簿のデータを触る「着手」行なし。#456 は main にある

## 1. 社会人 FC大阪の差し替え
- 候補（JFL 2026 の参加クラブ。ゲキサカの JFL クラブ一覧で確認。名簿 J1〜J3・社会人・大学のどれにも無い）:
  1. **FCマルヤス岡崎**（選んだ）— 愛知。名前が長く変わっておらず、JFL の常連。
  2. ミネベアミツミFC — 企業クラブ。JFL。
  3. 沖縄SV — JFL。
- 同じ位置（4番目）で差し替えた。一覧の長さ・並びが同じなので、進路先の割合は変わらない（社会人 6000 件の導出で、旧の FC大阪 = 新のマルヤス = 118 件、他の名前の件数も同一）。
- 旧名の対応表（clubNames.js）は足さない。社会人の進路先は保存されず毎回導出される（古いセーブに FC大阪（社会人）は残らない）。
- 試験: 社会人・大学の一覧に名簿と同名が無い・一覧内で重複しない・社会人は11件のまま（clubRoster.js）。

## 2. game.html の 404
- 資源: `/favicon.ico`。ページに `<link rel="icon">` が無く、ブラウザが既定の場所を探して 404。
- 原因: **前からのもの**（名簿の変更とは無関係）。game・success・pro・index のどれにも rel="icon" が無い（apple-touch-icon だけ）。最初に開いたページだけに出ていた。
- 直し: 4ページに `<link rel="icon" type="image/png" href="ui/icons/game-192.png">` を足した（既存の画像。新しい資産なし）。直後の再測定で 4ページとも 404 なし。
- 実機（iOS ホーム画面）の表示は未確認。
