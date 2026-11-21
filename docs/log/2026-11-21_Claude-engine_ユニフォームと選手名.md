# ユニフォームの色と選手名（2026-11-21）

見た目だけの変更（エンジン・golden 不変）。詳細は CLAUDE.md の同名項目。

- `data/kits.js` 新規。`sim/friendly.js`・`sim/competitions.js` が `session.colors`/`awayKit` を作る（練習相手の学校には `kit` を保存）。
- `ui/club.js`: 「部」画面に「ユニフォーム」タブ（自校のホーム色・アウェー色。色見本＋自由選択）。`ui/app.js`: 記録再生の色。`ui/match3d.js`: 色・選手名の受け渡しと「名前:」切替。
- `render/view3d.js`: `setKits`/`setNames`/`setNameMode`。`render/nametags.js` 新規。
- ChatGPT 側へ: 学校の `kit` は既存項目（保存形式は変えていない）。他校の色を固定で持たせたい場合は、学校生成時に `kit` を入れれば `schoolKit` がそれを使う。
