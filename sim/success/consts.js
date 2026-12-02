// サクセスモードの定数（設計: docs/サクセスモード設計.md）。数値は目安で、作りながら調整する。
export const FORMAT = 'hsf-success';
export const VERSION = 4; // 高校モードの schemaVersion とは別の版番号。2: 試合の記録（matches・lastMatch） 3: 練習・意識・習得・成長 4: 要求・採点・評価・レポート

// 段階（careers.js の LEVELS と同じ番号）。段階1は J3・J2・J1。
export const TIER = { J3: 1, J2: 2, J1: 3 };
// careers.js の THRESH（非公開）の写し: その段階にいられる総合力の目安。ずれは試験が検出する。
export const THRESH = [0, 84, 98, 112, 126, 140, 154];
// クラブの強さ（先発11人の総合力の平均）の中心＝目安 + CENTER、クラブ間の幅 ±SPREAD
export const CLUB_CENTER = 7, CLUB_SPREAD = 7;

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
export const FOCUS_WEEKS = 5, GAUGE_MAX = 10, GAUGE_PRACTICE = 1, LEARN_MAX = 3;
export const TEAM_LOAD = 6; // チームメイトの練習の負荷（高校の MENUS の load と同じ尺度）
// 成長の年齢の係数: [この年齢以下, 倍率]
export const AGE_RATE = [[21, 1], [24, 0.8], [27, 0.55], [30, 0.3], [99, 0.1]];
export const GROWTH = { foundation: 42, specific: 1.12, mult: 1.65 }; // training.js の式の値
// 練習の効きが落ちるのは、疲労がこの値を超えた分だけ（高校の式は 0 から落ちる。そのままだと強めの成長が通常と同じになる）
export const FATIGUE_FREE = 50;
export const MIN_HEALTHY = 18; // 健康な選手がこれ以下なら、チームメイトに練習の怪我を起こさない

// ── 要求・採点・評価（第4回）──
export const GAUGE_FRUIT = 2; // 練習の成果1回で足すゲージ
export const EVAL_MIN = 20, EVAL_MAX = 100, EVAL_RETURN = 0.2; // 毎週、立場の初期値との差のこの割合だけ戻る（差があれば最低1）
export const EVAL_GAIN = { request: 10, season: 3, great: 3, good: 1, bad: -3, fruit: 1, fruitMax: 3 };
export const SEASON_MET = 0.5; // シーズンの要求は、出場した試合の達成率がこれ以上で「達成」
export const LATE_MIN = 67.5; // 終盤（最後の約1/4）の始まりの分。前半の追加時間は足す
