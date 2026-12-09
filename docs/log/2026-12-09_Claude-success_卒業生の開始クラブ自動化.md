# 作業メモ: 2026-12-09 Claude-success 卒業生の開始クラブ自動化

- 状態: 完了
- 担当範囲: sim/success/alumni.js、ui/successAlumni.js・successApp.js・successCamp.js、sim/test/successAlumni.js
- ブランチ: ai/success-alumni-auto-club（PR #452）
- 目的: 卒業生で始めるとき、進路先（c.origin.club・level）のクラブで自動的に入団済みにする（オファー画面を飛ばす）。SHO決定 2026-12-09。
- 変えたファイル: sim/success/alumni.js（newSuccessFromAlumnus が createOffers の record で進路先を含め、既存の joinClub で入団。進路先が段階1〜3のリーグに無ければ理由つきの例外）／ui/successApp.js（開始後は home(s)＝キャンプへ）／ui/successCamp.js（1季目の1週目に「○○に入団」を1行）／ui/successAlumni.js（ボタンを「この選手で始める」に）／sim/test/successAlumni.js（試験追加）／game-sw.js（refreshPwa）
- 確認したこと: npm run test:quick 全部通った／node sim/test/run.js 通った／node sim/test/refreshPwa.js 実行（396 assets）／試験：grad・pro・current の3通りで、状態が phase camp・クラブ＝進路先・リーグ＝その段階で checkSuccess が通る／ヘッドレス Chrome（Playwright）で、ファイルから卒業生を選ぶ→オファーを経ずにキャンプ画面「モンテディオ山形に入団」、ページエラー 0。実機は未確認。
- 例外: 進路先の段階が 1〜3 以外、またはクラブ名がサクセスの表に無いときは「進路先のクラブ（○○）がサクセスのリーグにありません」で止める（別のクラブにしない）。画面は既存の読み込みエラー表示に出る。
- クラブ名の調査（直さない）: 高校モード・サクセスは data/destinations.js の J1〜J3 を使う（careers.js・sim/success/league.js）。Jリーグモード（hsf-pro）は data/proClubs.js の PRO_DIVISIONS（2026/27 の公式編成）で別の名簿。同じ表から作られていない。差は水戸・千葉・長崎（サクセスは J2、Jリーグは J1）、八戸・栃木シティ・今治・宮崎（J3→J2）、横浜FC・湘南・新潟（J1→J2）、金沢・山口・愛媛・熊本（J2→J3）。表記違いは「大宮アルディージャ／RB大宮アルディージャ」「レイラック滋賀／レイラック滋賀FC」。サクセスだけにある名前：いわてグルージャ盛岡・Y.S.C.C.横浜・アスルクラロ沼津、Jリーグだけ：FC大阪・高知ユナイテッドSC・藤枝MYFC。
- 未解決・SHO への相談: 実機未確認。保存形式の変更なし。
- 次にやる人への引き継ぎ: 卒業生で始めた直後はキャンプ画面（入団の1行つき）。名簿の統一は別タスクで SHO 判断。
