# 作業メモ: 2027-01-02 Claude-highschool-ui 便B 戦術帳

- 状態: 完了（PR 作成まで。未反映。SHO の承認後に司令塔がマージする）
- 担当範囲: ui/tactics.js・tacticsLibrary.js・formationPreview.js・nationalTactics.js・coachHelp.js・coach.css、sim/friendly.js（関数の追加）・sim/national/tactics.js、試験。指示の一覧の外: ui/app.js（TacticsScreen に onEdit を渡す・draftGate）・ui/game.css と ui/bars.css（古い窓の指定の削除と「この試合」の札）
- ブランチ: ai/claude-bin-b-book（main 28d43714 から）
- 目的: 自分の枠と、新しく作る元を同じ棚で分ける。保存と「試合で使う」を分ける
- 保存形式: 変えていない
- 仕組み:
  - 試合用の枠への保存は今までどおり（枠と先発・控え）。ほかの枠は saveTacticSlot（枠だけ）
  - 試合用でない枠で並びを変えて保存すると「並びは未反映」。並びは画面の下書きが持ち、「試合で使う」で決まる。離れるときは「試合で使う／捨てる／戻る」。アプリを閉じると未反映の並びは消える
- 確認したこと: node sim/test の tacticEdit・tacticPresets・tacticsLibrary・barCss・roleDup・syntax・pwa が OK。ヘッドレス Chrome で tools/draftflow.mjs（844×390・667×375・390×797）、sim/test/tacticsLibraryBrowser.mjs（高校・J・代表）、sim/test/classicTeamsBrowser.mjs が通る。commonUiBrowser.mjs は未実行。実機は未確認
- 未解決・SHO への相談:
  - 代表の戦術画面をホームなどへ出るときは、今までの「破棄しますか？」の2択のまま（nationalApp.js は一覧の外）。推奨: 後の便で3択にそろえる
  - 代表のお手本の数は「53」（名チーム45＋歴代代表8）
- 次にやる人への引き継ぎ: 下書きは {edit, setup?, touched?, lineup?, saving?}。lineup は「枠は保存済み・並びが未反映」
