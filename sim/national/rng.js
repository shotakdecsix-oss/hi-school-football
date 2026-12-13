// 代表の判定・試合・大会の乱数（B65 N-5）。作法は sim/rng.js と同じ（用途と対象から作る。状態を持たない）。
// 用途の番号は sim/success/rng.js の P と同じ値（変えると結果が変わる。試験 successNational.js が一致を検査する）。
import { randomInt } from '../rng.js';
export const NP = { mateAb: 2031, score: 2051, ntCall: 2140, ntGame: 2141, ntCup: 2142, ntName: 2160 };
export const RANDOM_CALL_PURPOSE = 2143; // B23 専用。サクセスと共有する NP には入れない。
export const rand = randomInt;

// 招集の組み合わせ数は 2^53 を超える。必要なビットだけを引き、余りの範囲は引き直す。
export function callRandomBelow(limit, word) {
  if (limit === 1n) return 0n;
  const bits = (limit - 1n).toString(2).length;
  const mask = (1n << BigInt(bits)) - 1n;
  let value;
  do {
    value = 0n;
    for (let bit = 0; bit < bits; bit += 32) value = (value << 32n) | BigInt(word());
    value &= mask;
  } while (value >= limit);
  return value;
}
