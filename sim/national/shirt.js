// B23 代表の背番号（SHO 2026-12-12）: 招集した名簿の中で重ならないようにする。保存しない（名簿から毎回同じ形で決まる）。
// 重ならない選手は元の番号のまま。同じ番号は能力の高い方（同じなら ID 順）が残し、ほかは空き番号。GK の空きは 1・12・23 を先に使い、フィールドの選手は 1 を使わない。
import { roleAbilityAverage } from '../players.js';

const GK_FIRST = [1, 12, 23], MAX = 99;
const level = (p) => roleAbilityAverage(p.play.ab, p.play.mainPosition);

// players = 招集した名簿。戻り値 = Map(選手ID → 背番号)
export function shirtNumbers(players) {
  const order = [...players].sort((a, b) => level(b) - level(a) || a.id.localeCompare(b.id));
  const out = new Map(), used = new Set();
  for (const p of order) if (!used.has(p.play.no)) { out.set(p.id, p.play.no); used.add(p.play.no); }
  for (const p of order) {
    if (out.has(p.id)) continue;
    const gk = p.play.mainPosition === 'GK';
    let no = gk ? GK_FIRST.find((n) => !used.has(n)) : undefined;
    for (let n = 2; no === undefined && n <= MAX; n++) if (!used.has(n)) no = n;
    out.set(p.id, no); used.add(no);
  }
  return out;
}
// 背番号を付け替えた名簿（元の選手は変えない）
export function withShirtNumbers(players) {
  const no = shirtNumbers(players);
  return players.map((p) => (no.get(p.id) === p.play.no ? p : { ...p, play: { ...p.play, no: no.get(p.id) } }));
}
