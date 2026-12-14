// Jリーグモード（B109 P1）の定数。リーグ・強さ・昇降格の数値はサクセス（sim/success/consts.js）と共有する。
export const FORMAT = 'hsf-pro';
export const VERSION = 2; // 高校・サクセスとは別の版番号。2: 控え9人（版1は読み込みで控えを足す）
export const SQUAD_SIZE = 28, ALUMNI_MAX = 25;
export const START_LEVEL = 1; // J3 から（level 1=J3・2=J2・3=J1。サクセスの TIER と同じ番号）
export const divisionOf = (level) => 4 - level;
export const divisionName = (level) => `J${divisionOf(level)}`;
export const ROUNDS = 38, BENCH_MAX = 9, CLUB_NAME_MAX = 16;
// 28人のポジションの内訳（架空の選手で埋めるときの目標）
export const QUOTA = { GK: 3, CB: 5, LB: 2, RB: 2, DM: 3, CM: 4, AM: 2, LW: 2, RW: 2, FW: 3 };
export const CONTRACT_YEARS = 2; // 更新・獲得・新人の契約の季数（P2）
// 乱数の用途（高校・サクセスと重ならない 3000 番台。追加するだけ）
export const PP = { matchSeed: 3001, subTime: 3002, fill: 3003, contract: 3004, retire: 3005, rookie: 3006, world: 3007, market: 3008, cupDraw: 3009, cupPk: 3010, cupSeed: 3011 };
// カップ戦の賞金（P4・SHO 2026-12-09）: 勝った段階ごとに、その季の部の収入の基準（finance.js の BASE）の割合を季末の収入に足す。ラウンド16・準々決勝・準決勝・決勝（優勝）の順
export const CUP_PRIZE = [0.005, 0.01, 0.02, 0.05];
