// 代表の判定・試合・大会の乱数（B65 N-5）。作法は sim/rng.js と同じ（用途と対象から作る。状態を持たない）。
// 用途の番号は sim/success/rng.js の P と同じ値（変えると結果が変わる。試験 successNational.js が一致を検査する）。
import { randomInt } from '../rng.js';
export const NP = { mateAb: 2031, score: 2051, ntCall: 2140, ntGame: 2141, ntCup: 2142, ntName: 2160 };
export const RANDOM_CALL_PURPOSE = 2143; // B23 専用。サクセスと共有する NP には入れない。
export const rand = randomInt;
