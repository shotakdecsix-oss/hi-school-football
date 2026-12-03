# 作業メモ: 2026-12-03 Claude-success 段階2 Y1 土台（年度更新・版5・旧版の扱い）

- 状態: 作業中
- 担当範囲: sim/success/（season.js 新規・state・save・store・check・consts・league・offers・club・week）、sim/test/success.js・successSeason.js（新規）・run.js、docs/log
- ブランチ: ai/claude-success-stage2-base
- 目的: 設計 docs/設計/サクセス年度またぎ.md の Y1（§9）。年度更新の純関数、状態の形、保存の版5、旧版の拒否と削除
- 決定（SHO 2026-12-03・設計§11 の8点すべて推奨どおり）: 版5・移行なし／サブ組は90分戦（Y3）／キャンプ毎年3週（Y4）／契約満了の解雇あり／引退33〜38歳自動／昇降格 J1↔J2=3・J2↔J3=2／プレースタイルあり（薄い効き）／監督交代（降格40%・ほか8%）
- 作らない: 画面（Y2）、サブ組の試合（Y3）、キャンプの画面と抽選（Y4）、engine/、高校監督の保存、成長式の変更
- 保存の版5は SHO 承認済み（依頼文の貼り付けが承認）。旧セーブ（版1〜4）は使えなくなる
- 変えたファイル: sim/success/season.js（新規・年度更新）・days.js（新規・暦）・state.js（world・history・契約・camp・report・joinClub の2年目対応・beginOffers・startSeason・年度更新の再公開）・check.js（版5の検査）・save.js（SuccessVersionError・移行を外した）・store.js（一覧の schema/unusable/newer・旧版を上書きしない・latest が旧版で止まる・remove）・file.js（書き出し名）・consts.js（版5・年度またぎの定数）・rng.js（用途 2080〜2087）・league.js（createWorld・年ごとの日程）・offers.js（解雇後のオファー）・club.js（2年目以降の生成）・week.js（離脱日数 hero.absent）・sim/test/success.js（版5・旧版・保存先の試験）・sim/test/successSeason.js（新規）・run.js（登録）・game-sw.js（PWA資産）
- 状態の形（版5）: phase は offer／season／seasonEnd／**offseason／camp／retired**。clock.day = 季の始め(季−1)×364 → キャンプ21日 → 開幕から節×7。新しい項目: world（3リーグのクラブ表 名前・強さ・スタイル）・history（年ごとの要約）・report（年度更新のまとめ。offseason・retired・解雇のオファーだけ）・camp（形だけ）・subMatches（形だけ）・hero.contract／style／absent
- 流れ: seasonEnd → advanceYear → offseason →（解雇なら beginOffers → offer → joinClub）／（それ以外は startSeason → season）。引退なら advanceYear が retired を返す。キャンプは Y4 で startSeason の前に入れる（検査は camp に対応済み）
- 確認したこと: node sim/test/successSeason.js 10件通過・node sim/test/success.js 30件通過・node sim/test/run.js 全件通過（最後の PWA 資産の更新後に再確認）。年度更新 平均 約2〜4ms（目安50ms）。保存サイズ（試験の仮の試合記録）: 1年目の終わり 約33KB・18季で最大 約47KB（world 3.0KB・履歴 1年あたり 192B・まとめ 0.6KB）。※本物の試合記録（cues 入り）では今季ぶんの matches がもっと大きい（設計の実測 約44KB/季）。
- 未確認: npm run test:quick（結果は PR に追記）／スマホ実機／本物の試合を通した複数年（試験は1週を仮の値で進める）
- 未解決・SHO への相談: 下の「SHO に確認したいこと」（報告にも書く）
