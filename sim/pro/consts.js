// プロモード（B109 P1）の定数。リーグ・強さ・昇降格の数値はサクセス（sim/success/consts.js）と共有する。
export const FORMAT = 'hsf-pro';
export const VERSION = 1; // 高校・サクセスとは別の版番号
export const SQUAD_SIZE = 28, ALUMNI_MAX = 25;
export const START_LEVEL = 1; // 3部から（level 1=3部・2=2部・3=1部。サクセスの TIER と同じ番号）
export const divisionOf = (level) => 4 - level;
export const divisionName = (level) => `プロリーグ${divisionOf(level)}部`;
export const ROUNDS = 38, BENCH_MAX = 7, CLUB_NAME_MAX = 16;
// 28人のポジションの内訳（架空の選手で埋めるときの目標）
export const QUOTA = { GK: 3, CB: 5, LB: 2, RB: 2, DM: 3, CM: 4, AM: 2, LW: 2, RW: 2, FW: 3 };
// 乱数の用途（高校・サクセスと重ならない 3000 番台。追加するだけ）
export const PP = { matchSeed: 3001, subTime: 3002, fill: 3003 };
