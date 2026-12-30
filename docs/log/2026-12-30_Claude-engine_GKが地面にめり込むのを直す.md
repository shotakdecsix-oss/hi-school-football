# 作業メモ: 2026-12-30 Claude GKが地面にめり込むのを直す

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: render/（view3d.js・ground.js）
- ブランチ: ai/claude-gk-ground
- 目的: 横っ飛び・悔しがる姿勢などで人形が地面へめり込む（SHO 2026-12-30）
- 変えたファイル: render/ground.js（新規）・render/view3d.js・sim/test/refreshPwa.js・game-sw.js
- 原因: 体の回転の支点が足元なので、膝をつく・上体を倒す姿勢で腰とつま先が地面の下へ出る。横っ飛びは高さの定数が体の厚みぶん足りない。
- 直し方: 上体を倒す姿勢は腰を支点に。膝つきのつま先は後ろへ寝かせる。最後に形の最低点を測り、地面より下なら持ち上げる。
- 確認したこと: Playwright で前後の最低点（画質3段階。前は最大 -0.59m、後は 0）と撮影。実際の試合（tools/viewer3d.html・種1・約7分）で姿勢中の最低点 -0.001m 以上。syntax・ONLY=gkdive・matchMotion 通過。
- 未解決・SHO への相談: 実機の見た目は未確認。
- 次にやる人への引き継ぎ: 新しい姿勢で上体を倒すときは bendAtHips を使う。
