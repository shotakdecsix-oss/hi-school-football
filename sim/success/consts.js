import { NATIONS } from '../../data/nations.js';
// サクセスモードの定数（設計: docs/サクセスモード設計.md）。数値は目安で、作りながら調整する。
export const FORMAT = 'hsf-success';
export const VERSION = 7; // 高校モードの schemaVersion とは別の版番号。2: 試合の記録（matches・lastMatch） 3: 練習・意識・習得・成長 4: 要求・採点・評価・レポート 5: 年度またぎ（phase・暦・world・history・契約・キャンプの枠） 6: カップ戦の記録（cupMatches。B31・SHO 2026-12-05）。7: 移籍オファーと移籍の記録（transferOffers・transfers・offerLog。段階4-a・SHO 2026-12-05）。版1〜6は使えない（移行なし）

// 段階（careers.js の LEVELS と同じ番号）。段階1は J3・J2・J1。
export const TIER = { J3: 1, J2: 2, J1: 3 };
// careers.js の THRESH（非公開）の写し: その段階にいられる総合力の目安。ずれは試験が検出する。
export const THRESH = [0, 84, 98, 112, 126, 140, 154];
// クラブの強さ（先発11人の総合力の平均）の中心＝目安 + CENTER、クラブ間の幅 ±SPREAD
export const CLUB_CENTER = 7, CLUB_SPREAD = 7;

// ── 年度またぎ（段階2・設計 docs/設計/サクセス年度またぎ.md）。数値は案 ──
// 暦: 1年 = 364日。季の始めからキャンプ21日 → 38節（266日）→ オフ（残り77日）。clock.day の式は check.js の dayOf
export const DAYS_PER_YEAR = 364, CAMP_DAYS = 21, CAMP_WEEKS = 3;
export const PHASES = ['offer', 'season', 'seasonEnd', 'offseason', 'camp', 'retired'];
export const CAMP_FOCUS = ['body', 'tech', 'trait']; // 重点（段階2の Y4 で効きを作る。いまは形だけ）
// 契約: 入団時の年数（立場別）と、更新で延びる年数。解雇は「全部」に当てはまるとき（評価・直近の出場・総合力）
export const CONTRACT_YEARS = { main: 3, rotation: 2, young: 2 }, CONTRACT_RENEW = 2;
export const DISMISS = { eval: 35, minShare: 0.1, gap: 10, seasons: 2 };
// 引退: 33歳から 年12%ずつ＋段階の目安を下回る分×4%（最大+30）＋離脱60日以上で+10%。上限90%・38歳で必ず
// Y5調整（2026-12-05 SHO）: 戻すときは RETIRE.perYear=12・BREAK.rate=0.3・GROWTH.mult=1.65（調整前。docs/log/2026-12-05_Claude-success_Y5調整.md に前後の表）
export const RETIRE = { from: 33, perYear: 9, abilityK: 4, abilityMax: 30, absentDays: 60, absentAdd: 10, force: 38, cap: 90 };
// 昇降格: 上のリーグの下位 count ↔ 下のリーグの上位 count（J1↔J2=3・J2↔J3=2）
export const PROMOTION = [{ upper: TIER.J1, lower: TIER.J2, count: 3 }, { upper: TIER.J2, lower: TIER.J3, count: 2 }];
export const WORLD_PULL = 0.3, WORLD_NOISE = 3; // 他クラブの強さの翌年: 段階の中心へ戻る割合・ノイズ幅
export const MANAGER_CHANGE = { relegated: 40, other: 8 }; // 監督交代の確率（%）
export const MANAGER_EVAL_PULL = 0.7; // 監督交代のとき、評価を立場の初期値へ寄せる割合
export const TURNOVER = [3, 5], YOUTH_HIRES = [3, 4]; // チームの入れ替え人数（引退を含む）・そのうち高卒18歳の人数
export const SQUAD_PULL = 0.5, SQUAD_SHIFT_MAX = 5; // 補強後、チームの強さを新しい水準へ寄せる割合と、1年の最大のずれ
export const MORALE_BASE = 50;

// ── 移籍オファーと飛び級（段階4-a・設計 docs/設計/サクセス移籍とオファー.md）。数値は案 ──
// 共通: 在籍 minTenure 季以上・その季末の評価 minEval 以上・その季の出場が minShare 以上。種類ごとの確率(%) に、契約の残りで kK[0, 1, 2以上] を掛ける。
// 上: 見立て(総合力±SCOUT_NOISE) が上の段階の目安以上。飛び級（2つ上）: 見立て が 上の段階の目安 + jumpMargin 以上で、jumpAge 歳以下。
// 調整（2026-12-05 SHO「オファーは2年に1回程度」）。旧値（4-a 初版）: minEval 45・minShare 0.3・chance {same 6, up 30, jump 50}・contractK [1.5, 1, 0.4]・coolK なし。
// coolK: 前の季にオファーを断っていたら、その年の確率にこの倍率を掛ける（毎年続いて単調になるのを避ける。状態は offerLog を読むだけ）。
export const TRANSFER = { minTenure: 2, minEval: 35, minShare: 0.15, chance: { same: 45, up: 60, jump: 50 }, contractK: [1.3, 1, 0.8], coolK: 0.7, jumpMargin: 10, jumpAge: 22, maxCount: 3 };
export const TRANSFER_KINDS = ['jump', 'up', 'same']; // 行き先の高い順

// ── 面談（段階4-b・設計 docs/設計/サクセス面談.md）。数値は案。保存は版7のまま（hero.talk は任意の項目）──
// 発生: シーズン中の節の合間（第 fromRound〜toRound 節のあと）。毎週 chance% で抽選し、チーム全体で gap 週あけ・1季 perSeason 回まで・同じ話題は topicGap 週あける。
// きっかけ（事実）: minutes = 出場機会の不満 minutesAt 以上／fatigue = 疲労 fatigueAt 以上／praise = 直近 praiseWeeks 節の採点の平均 praiseAvg 以上／
//   contract = 契約の最終年の第 contractFrom〜contractTo 節／rival = 同じポジションに自分以上の総合力のチームメイト／goal = 前節で得点かアシスト。
// 効き（gain）: 士気は motivationGain（性格で増減）を通す。評価 eval は監督との面談の「課題」だけ。rapport は相手ごとの信頼の下地（上限 rapportMax。4-c の進言・相性値が使う）。
// 性格との相性 fit: ◎ ×1.5・△ ×0.5（それ以外 ×1）。「あとで」は効き 0・ペナルティなし。drive = 課題をもらうと練習の効き ×1.2 が driveDays 日。rest = 疲労の相談で下がる疲労。
// 戻すとき: chance=0 で面談は出ない（保存済みの記録は残るが効かない）。
export const TALK = { fromRound: 3, toRound: 35, chance: 30, gap: 6, perSeason: 4, topicGap: 12, logMax: 24, rapportMax: 30,
  minutesAt: 15, fatigueAt: 65, praiseWeeks: 3, praiseAvg: 7, contractFrom: 15, contractTo: 25, driveDays: 7, rest: 10,
  gain: { listen: { morale: 5, rapport: 2, eval: 0 }, challenge: { morale: 3, rapport: 1, eval: 1 }, cheer: { morale: 8, rapport: 1, eval: 0 }, bond: { morale: 2, rapport: 3, eval: 0 } },
  fit: { competitive: { challenge: 1.5, cheer: 0.5 }, careful: { listen: 1.5, challenge: 0.5 }, jolly: { cheer: 1.5, listen: 0.5 },
    diligent: { challenge: 1.5, cheer: 0.5 }, steady: { listen: 1.5, bond: 0.5 }, leader: { bond: 1.5, listen: 0.5 } } };

// ── キャンプの仕上げ（Y4-b）。数値は案 ──
// 最終週の練習試合: 採点がこの値以上で、監督の評価（その季の初期値）に +n（0〜3）。上がるのは「立場の初期値 + SUB_EVAL.cap」まで（下がらない）
export const CAMP_MATCH_EVAL = [[8, 3], [7, 2], [6, 1]];
// プレースタイル（保持・標準・直接）。標準は効きなし。監督のスタイルと一致で評価の初期値 +same、不一致で +diff。
// 得意スタイルが重い場面（STYLE_WEIGHT > 1）の練習は成長 ×growth。変えたら直後の rounds 節は、評価の増えが半分
export const STYLE_FIT = { same: 5, diff: -5, growth: 1.1, rounds: 3 };
// 初期スタイル: 保持の素質（パス・トラップ・視野・判断）と直接の素質（速さ・加速・ロングパス・動き出し）の平均の差から、母集団の偏り（BIAS。測定 平均 −14.6）を引いて、±GAP 以上ならその型
export const STYLE_PICK_GAP = 10, STYLE_PICK_BIAS = -15;

// ── キャンプ（段階2 Y4-a・設計 §5）。数値は案 ──
// 重点の効き: 身体系・技術系の成長 +50%（growth）。体づくりは疲労と怪我の危険も上がる。特性は、練習の場面が特性系なら習得ゲージを毎週 +3
export const CAMP_EFFECT = { body: { growth: 1.5, fatigue: 1.25, injury: 1.5 }, tech: { growth: 1.5 } };
export const CAMP_TRAIT_GAUGE = 3;
export const BODY_ABILITIES = ['SPD', 'ACC', 'AGI', 'STM', 'STR', 'JMP', 'BAL'], TECH_ABILITIES = ['PAS', 'LNG', 'TRP', 'DRI', 'SHT', 'CRS', 'HED', 'TCK', 'MRK', 'SET'];
// 飛躍の抽選（最終日）。確率(%) = base + 年齢(≤youngAge)+遅咲き+伸びしろ(潜在−総合力 ≥ gap)+努力(work ≥ workMin) − 疲労60以上か怪我中。0〜cap
// 飛躍: 重点の能力ごとに 伸びしろ（その能力の上限 − 現在）の rate を min〜max 伸ばす（上限は超えない）。不発: 重点の能力ごとに +miss
export const BREAK = { base: 15, young: 10, youngAge: 21, late: 10, gap: 10, gapAdd: 10, work: 5, workMin: 60, tired: -10, tiredFatigue: 60, cap: 50, rate: 0.4, min: 3, max: 8, miss: 1 };

// ── サブ組の試合・試合経験（段階2 Y3・設計 §2.1・§3）。数値は案 ──
export const SUB_MATCH_MIN = 30; // 本戦の出場がこの分未満の週に、サブ組の90分戦を1本組む
export const SUB_OPP_GAP = -4; // 相手（別クラブ）のサブ組の強さ = そのクラブの強さ + この値
export const SUB_EVAL = { request: 5, great: 2, greatAt: 7, cap: 10 }; // 評価の増え。上がるのは「立場の初期値 + cap」まで（下がらない）
export const MATCH_EXP = 0.5; // 90分出場の試合経験 = その週の練習1日ぶんの成長の点 × この倍率（出場時間に比例）

// 高卒ルーキーの素質（youthAbility.js の母集団の区切り %）。下から 0%・0%・30%・50%・20%
export const ROOKIE_COHORT = [0, 0, 30, 80];
// オファー: スカウトの見立ての揺れ。総合力+揺れ が段階の目安以上なら、その段階のオファーが出うる
export const SCOUT_NOISE = 4;
// 期待される立場: 総合力 − クラブの強さ がこの値以上
export const ROLE_GAP = { main: 2, rotation: -8 };
export const ROLES = { main: { name: '主力', eval: 60 }, rotation: { name: 'ローテーション', eval: 45 }, young: { name: '若手枠', eval: 35 } };

// 自クラブの人数（主人公を含めて25人）
export const SQUAD_COUNT = { GK: 3, CB: 4, LB: 2, RB: 2, DM: 2, CM: 4, AM: 2, LW: 2, RW: 2, FW: 2 };
export const CLUBS = 20, ROUNDS = 38, DAYS_PER_WEEK = 7;

// 監督の要求に使う場面ID（設計書 6.2）。特性系は data/traits.js の ID と同じ。指示系は instr_ を付ける。
// 値は、そのポジションの主人公へ出せる要求。long_throw・pk_master は要求にしない。
export const REQUESTS = {
  GK: ['long_feed', 'instr_keep'], // 暫定（設計書に GK 向けの場面が無い）
  CB: ['body_block', 'long_feed', 'late_hero', 'instr_back', 'instr_keep', 'instr_mark'],
  LB: ['body_block', 'long_feed', 'late_hero', 'instr_back', 'instr_keep', 'instr_mark'],
  RB: ['body_block', 'long_feed', 'late_hero', 'instr_back', 'instr_keep', 'instr_mark'],
  DM: ['body_block', 'long_feed', 'one_touch', 'late_hero', 'clutch', 'instr_back', 'instr_keep', 'instr_mark'],
  CM: ['one_touch', 'long_feed', 'long_shot', 'free_kick', 'late_hero', 'clutch', 'instr_keep', 'instr_free'],
  AM: ['one_touch', 'long_shot', 'cut_in', 'free_kick', 'late_hero', 'clutch', 'instr_shoot', 'instr_keep', 'instr_free'],
  LW: ['cut_in', 'run_behind', 'long_shot', 'one_touch', 'late_hero', 'clutch', 'instr_shoot', 'instr_free'],
  RW: ['cut_in', 'run_behind', 'long_shot', 'one_touch', 'late_hero', 'clutch', 'instr_shoot', 'instr_free'],
  FW: ['run_behind', 'long_shot', 'one_touch', 'late_hero', 'clutch', 'instr_forward', 'instr_shoot'],
};
// スタイル（data/styles.js）ごとの出やすさ。書いていない場面は 1、0 は出ない。
export const STYLE_WEIGHT = {
  std: {},
  hold: { one_touch: 4, instr_keep: 4, long_feed: 1 },
  direct: { run_behind: 4, long_feed: 4, long_shot: 2, instr_keep: 0 },
};

// ── 試合（第2回）──
// 監督のスタイルごとの陣形（SHO 2026-12-01「監督スタイルで決める」）。自クラブも相手も同じ表。
export const STYLE_FORMATION = { std: '4-4-2', hold: '4-3-3', direct: '4-4-2' };
export const BENCH_SIZE = 7;
export const EVAL_K = 0.2; // 起用の点数に足す「評価」の係数（評価15の差 ≒ 能力3）
export const OUT_STREAK = 1; // メンバー外がこの節数続いたら、次はベンチ入り
// CPU 監督の休養: 試合前の疲労が REST_FROM を超えた分 × REST_K を、起用の点数から引く
export const REST_FROM = 35, REST_K = 0.5;
// CPU の交代: 3つの機会の分（[最初, 幅]）。主人公のベンチ出番は3つ目まで。RETRY は主人公がまだ出ていないときのやり直し
export const SUB_WINDOWS = [[60, 5], [68, 6], [75, 6]];
export const SUB_RETRY = 82;
export const SUB_MIN = 3, SUB_MAX = 5;
export const TIRED_STA = 0.68; // 先発の外野手の平均体力がこれ未満なら交代を1人増やす

// ── 週ループと練習（第3回）──
// 1週の日の並び（clock.day からの日数）: 練習・練習・休み・練習・練習・試合・休み
export const TRAIN_DAYS = [0, 1, 3, 4], MATCH_OFFSET = 5;
export const FOCUS_WEEKS = 5, GAUGE_PRACTICE = 1, LEARN_MAX = 3;
// 特性の習得の難しさ（B41。2026-12-05 SHO: 3つ揃えるのに特性練習だけで約2年が目安）。ゲージの増え方（練習 GAUGE_PRACTICE・成果 GAUGE_FRUIT・キャンプ CAMP_TRAIT_GAUGE）は変えず、満タンだけを大きくした。
// 戻すときは GAUGE_MAX=10（以前の値）。保存形式は変えない。注意: check.js はゲージが GAUGE_MAX 以下であることを検査するので、下げる前に保存済みのゲージを確認する（上げるぶんには旧データも通る）。
// 測定: node tools/successTraitPace.js model <成果の記録> --max N（最速で3つ揃うまで 10→約0.2年／60→約1.3年／100→約2.2年）
export const GAUGE_MAX = 100;
// 練習日の疲労 = round(場面の負荷×強度×2) − PRACTICE_RELIEF。B63（SHO 2026-12-06）: 4→6。先発（毎週90分）の週の回復は約−64なので、負荷×強度が5を超えると毎週積み上がって64付近で頭打ちになっていた。6にすると軽めは全場面で毎週±0以下・通常は負荷6まで釣り合う。戻すときは 4。測定: node tools/successFatigue.js
export const PRACTICE_RELIEF = 6;
export const TEAM_LOAD = 6; // チームメイトの練習の負荷（高校の MENUS の load と同じ尺度）
// 成長の年齢の係数: [この年齢以下, 倍率]
export const AGE_RATE = [[21, 1], [24, 0.8], [27, 0.55], [30, 0.3], [99, 0.1]];
export const GROWTH = { foundation: 42, specific: 1.12, mult: 0.8 }; // training.js の式の値
// 練習の効きが落ちるのは、疲労がこの値を超えた分だけ（高校の式は 0 から落ちる。そのままだと強めの成長が通常と同じになる）
export const FATIGUE_FREE = 50;
export const MIN_HEALTHY = 18; // 健康な選手がこれ以下なら、チームメイトに練習の怪我を起こさない

// ── 要求・採点・評価（第4回）──
export const GAUGE_FRUIT = 2; // 練習の成果1回で足すゲージ
export const EVAL_MIN = 20, EVAL_MAX = 100, EVAL_RETURN = 0.2; // 毎週、立場の初期値との差のこの割合だけ戻る（差があれば最低1）
export const EVAL_GAIN = { request: 10, season: 3, great: 3, good: 1, bad: -3, fruit: 1, fruitMax: 3 };
// 決定的場面の選択（B29 案A。docs/design/b29-choice-api.md）。観戦の試合だけ止める。
// max: フル出場で止まる上限（途中出場は残り時間に比例）。window: 選んだ時刻から良し悪しを見る秒。rating: 1回の採点の増減（1試合 ±ratingCap まで）。
// eval: 監督の評価の増減（良い −悪い の差 × eval。±evalMax まで。要求と同じく評価の内訳に入る）。おまかせは数えない
export const CHOICE = { max: 3, window: 8, rating: 0.25, ratingCap: 1, eval: 1, evalMax: 3 };
export const SEASON_MET = 0.5; // シーズンの要求は、出場した試合の達成率がこれ以上で「達成」
export const LATE_MIN = 67.5; // 終盤（最後の約1/4）の始まりの分。前半の追加時間は足す

// ── カップ戦（B31 案A・SHO 2026-12-05）。数値は案 ──
// 所属リーグの20クラブから16クラブの1発勝負トーナメント（自クラブは必ず出る。ラウンド16→準々決勝→準決勝→決勝）。
// 日程: 指定した節の週の3日目（練習と練習の間の休み。CUP_OFFSET）。リーグ戦は5日目なので重ならず、2つの大会の週も別（weeks は 0 始めの節の番号）。
// ルヴァン杯（検証中は実名。B39 で公開前にもじる）: 通常の先発11人に入らない選手の点数に rotate を足して、出番の少ない選手・若手を多く使う（lineup.js）。測定（立場別の主人公 120人の第6節の週・先発の数）: 若手枠 7→11/22・ローテーション 30→28/54・主力 33→32/44。30 以上にすると主力が休み始める（30 で 23/44）。90分で同点は PK。
// 天皇杯: 通常の起用。90分で同点は延長10分×2 → PK（延長を15分にするには data/rules.js の規定の追加が要る。エンジンの入力検査が許す規定は決まっている）。
export const CUP_FIELD = 16, CUP_STAGES = ['ラウンド16', '準々決勝', '準決勝', '決勝'], CUP_OFFSET = 2;
export const CUPS = {
  levain: { name: 'ルヴァン杯', weeks: [5, 13, 21, 29], rotate: 25, rules: { half: 45, et: 0, pk: true, ko: true, subs: 5, subTimes: 3 } },
  emperor: { name: '天皇杯', weeks: [9, 17, 25, 33], rotate: 0, rules: { half: 45, et: 10, pk: true, ko: true, subs: 5, subTimes: 3 } },
};

// ── 日本代表（B65 N-1・設計 docs/設計/B65_日本代表チーム活動.md）。数値は案（測定して決める）。保存は版7のまま（hero.nt は任意の項目）──
// 親善の窓: 第8・20・32節の週（windows は 0 始めの節）。カップ戦の週（CUPS の weeks）と重ならない（試験が検査）。招集の判定は窓の notice 週前（週の更新のあと）。
// 窓の週は、クラブの本戦・サブ組の試合に出ない（簡易モデル）。代表の試合は games 本（N-1 は簡易の結果。遊べる試合は N-2）。
// 招集率(%) = base + diffK×(総合力 − 代表の目安) + 活躍の補正 を rateMin〜rateMax に収めたもの。目安は U-20=THRESH[1]・U-23=THRESH[2]・A代表=careers.js の NT_MIN（ntCall.js の ntMin）。
// 活躍の補正（直近 recent 節。代表の週は除く）: 採点の平均−ratingBase に ratingK・出場割合−shareBase に shareK・(得点+アシスト)/節 に scoreK（それぞれ上下限あり）。
// 出番: 初招集（追加招集）はベンチから。2回目からは先発率 = startBase + startK×(総合力−目安)。評価: 初招集 +evalFirst・以後は招集ごと +evalNext・年1回まで・上限は立場の初期値 + SUB_EVAL.cap（下がらない）。
// 戻すとき: windows を [] にすると代表は出ない（保存済みの hero.nt は残るが効かない）。
export const NT = { windows: [7, 19, 31], notice: 2, games: 2, logMax: 24,
  base: 30, diffK: 1, rateMin: 10, rateMax: 90, margin: { u20: 20, u23: 15 }, // margin: 年代別の資格の総合力に足す上乗せ（目安 + margin 以上で候補。U-20=104・U-23=113。A代表は NT_MIN のまま）。SHO 2026-12-06: base 40→30・margin 0→15（N-1）、N-3 で U-20 margin 15→20・diffK 2→1
  recent: 8, ratingBase: 6, ratingK: 20, ratingLo: -20, ratingHi: 25, shareBase: 0.5, shareK: 40, shareLo: -20, shareHi: 20, scoreK: 30, scoreHi: 15,
  extraAppear: 50, extraMin: [5, 20], startBase: 35, startK: 3, startLo: 10, startHi: 90, startMin: [60, 90], subAppear: 70, subMin: [10, 35],
  evalFirst: 3, evalNext: 1 };
// 代表。age は年齢の範囲・level はクラブの段階（TIER）の下限。A代表は年齢の制限なし・J1 のみ
export const NT_TEAMS = { u20: { name: 'U-20日本代表', age: [18, 20], level: 1 }, u23: { name: 'U-23日本代表', age: [21, 23], level: 2 }, a: { name: '日本代表', age: [18, 99], level: 3 } };
export const NT_ORDER = ['a', 'u23', 'u20']; // 資格のある代表のうち、上から先に抽選する
// 対戦国（B65 N-2）: 国の強さ表 data/nations.js。a・u23・u20 は世代横断の絶対値（日本の A代表 = 50 の1つの物差し）。日本は id 'jpn' で表に入る（相手には出さない）。
// 相手の強さは表の値をそのまま使い、主人公のいる日本代表の強さは 'jpn' の同じカテゴリの値（無い表なら 50）。差 = (相手の値 − 日本の値) × NT_GAP_K を、代表チームの強さ（ntStrength）に足す。
// 0.25 は、N-1 の仮リスト（差 −5〜+10）と同じ幅に収まる換算の係数。
export const NT_JPN = NATIONS.find((n) => n.id === 'jpn') ?? null;
export const NT_NATIONS = NATIONS.filter((n) => n.id !== 'jpn');
export const NT_GAP_K = 0.25;
export const ntRef = (team) => NT_JPN?.[team] ?? 50;
// 日本代表のユニフォーム（見た目だけ）・チームの戦い方（N-4 で監督の相性を足すまでは標準）
export const NT_KIT = NT_JPN ? { main: NT_JPN.color[0], alt: NT_JPN.color[1] } : { main: '#1f4fbf', alt: '#ffffff' };
export const NT_STYLE = 'std';
export const NT_STRENGTH_ADD = 8; // 代表チームの強さ = 目安 + この値
// 試合の得点の目安（90分あたり）
export const NT_GOAL = { FW: 0.45, LW: 0.3, RW: 0.3, AM: 0.25, CM: 0.1, DM: 0.05, CB: 0.05, LB: 0.05, RB: 0.05, GK: 0 };

// ── 代表の大会（B65 N-3）。オフ（年度更新のあと・キャンプの前）に出る。数値は案 ──
// 大会の年は、終えた季 s の s % 4 で決まる（0=ワールドカップ・1=アジアカップ＋U-20W杯・2=U-23アジアカップ・3=U-20W杯）。招集の抽選はその大会の代表だけ、ntCall.js の招集率の式（活躍は終えた季）。同じ年に2つ呼ばれることはない（A→U-23→U-20 の順）。
// 出場国: quota（地域ごとの枠）を強さ（表の値 ± 6 の揺らぎ）の上位から取り、足りない分は残りの上位で埋める。日本は必ず入る。size 国を4か国ずつの組に分け（強さの順に4つのポット）、各組の上位2か国＋成績上位の3位 third か国が決勝トーナメント。
// 決勝トーナメントは強さではなく成績順の種（1位組→2位組→3位組）で、上の種と下の種が当たる（勝ち上がりごとに組み直し）。同点は延長・PK（天皇杯と同じ規定）、組の試合は90分で引き分けあり。
export const NT_CUPS = {
  wc: { name: 'ワールドカップ', team: 'a', size: 48, third: 8, quota: { UEFA: 16, AFC: 8, CAF: 9, CONMEBOL: 6, CONCACAF: 6, OFC: 1 } },
  ac: { name: 'アジアカップ', team: 'a', size: 24, third: 4, quota: { AFC: 24 } },
  u23ac: { name: 'U-23アジアカップ', team: 'u23', size: 16, third: 0, quota: { AFC: 16 } },
  u20wc: { name: 'U-20ワールドカップ', team: 'u20', size: 24, third: 4, quota: { AFC: 4, UEFA: 5, CAF: 4, CONMEBOL: 4, CONCACAF: 4, OFC: 1 } },
};
export const NT_CUP_CYCLE = [['wc'], ['ac', 'u20wc'], ['u23ac'], ['u20wc']];
export const NT_CUP_RESULT = ['グループ敗退', 'ラウンド32敗退', 'ラウンド16敗退', '準々決勝敗退', '準決勝敗退', '準優勝', '優勝']; // hero.nt.cups の r（0〜6）
export const NT_KO_NAMES = { 32: 'ラウンド32', 16: 'ラウンド16', 8: '準々決勝', 4: '準決勝', 2: '決勝' };
export const NT_CUP_LOG = 12; // hero.nt.cups の最大件数

// ── 代表の経験の効き（B65 N-4）。代表に呼ばれない選手は従来と同じ（1か所の定数）──
// match: 代表の試合の経験 = 通常の試合経験（MATCH_EXP）× この倍率。camp: 代表の窓の週のクラブの練習の成長 × この倍率（合宿の重点継続）。travel: 遠征の疲労（窓の週・大会の最初の試合に +）。
// xfer: 移籍の見立て（強さの見込み）に足す点（直近 xferSeasons 季に呼ばれた最上位の代表）。0 にすると効かない。戻すとき: match=1・camp=1・travel=0・xfer を全部 0。
export const NT_EXP = { match: 1.5, camp: 1.1, travel: 8, xfer: { a: 4, u23: 2, u20: 1 }, xferSeasons: 2 };
