// 練習の手応えの表示用の値（B72）。1日の前後の状態を読むだけで、状態も保存も変えない。
import { NAB } from '../engine/abil.js';
import { ownPlayers, isActivePlayer } from './players.js';

const UNIT = 1000000;      // bank の満タン = 保存能力の1（表示0.1）。points は6倍で bank に入る（growWeek）
const STEP = 10 * UNIT;    // 表示の整数1つ分

const total = (state, id, k) => {
  const g = state.club.training.progress[id];
  return state.persons[id].play.ab[k] * UNIT + g.bank[k] + g.points[k] * 6;
};

// その日いちばん手応えのあった n 人。能力は、その日いちばん進んだもの。
// from・to は「次の整数まで」のゲージ（0〜1）。reached: 貯まりは届いたが、反映は次の週報。
export function dayFeel(before, after, n = 3) {
  const rows = [];
  for (const p of ownPlayers(after)) {
    const id = p.id;
    if (!isActivePlayer(p) || !before.club.training.progress?.[id] || !after.club.training.progress[id]) continue;
    let sum = 0, best = null;
    for (let k = 0; k < NAB; k++) {
      const moved = total(after, id, k) - total(before, id, k);
      if (moved <= 0) continue;
      sum += moved;
      if (!best || moved > best.moved) best = { k, moved };
    }
    if (!best) continue;
    const old = before.persons[id].play.ab[best.k], value = p.play.ab[best.k];
    const base = Math.floor(value / 10) * STEP, step = Math.floor(value / 10) > Math.floor(old / 10);
    const to = Math.min(1, (total(after, id, best.k) - base) / STEP);
    const from = step ? 0 : Math.max(0, Math.min(to, (total(before, id, best.k) - base) / STEP));
    rows.push({ id, k: best.k, value, from, to, step, reached: to >= 1, sum });
  }
  return rows.sort((a, b) => Number(b.step) - Number(a.step) || b.sum - a.sum || a.id.localeCompare(b.id)).slice(0, n);
}

// 週報の「段が上がった」選手。rank・★の上昇を先に、次に整数が上がった能力の多い順。
export function weekSteps(changes, ratings = []) {
  const by = new Map();
  const row = (id) => by.get(id) || by.set(id, { id, steps: [], rank: null, stars: null, gain: 0 }).get(id);
  for (const [id, k, a, b] of changes)
    if (Math.floor(b / 10) > Math.floor(a / 10)) {
      const r = row(id);
      r.steps.push([k, Math.floor(a / 10), Math.floor(b / 10)]); r.gain += b - a;
    }
  for (const { id, from: [stars0, rank0], to: [stars1, rank1] } of ratings) {
    const rankUp = 'GFEDCBAS'.indexOf(rank1) > 'GFEDCBAS'.indexOf(rank0), starUp = stars0 !== null && stars1 > stars0;
    if (!rankUp && !starUp) continue;
    const r = row(id);
    if (rankUp) r.rank = [rank0, rank1];
    if (starUp) r.stars = [stars0, stars1];
  }
  const weight = (r) => (r.rank ? 2 : 0) + (r.stars ? 1 : 0);
  return [...by.values()].sort((x, y) => weight(y) - weight(x) || y.steps.length - x.steps.length || y.gain - x.gain || x.id.localeCompare(y.id));
}

// 週報の↑の数（表示だけ）。直近4週（この週報を含む28日）の週報から、能力ごとの伸びを足して分ける。
// 保存値の1 = 表示の0.1。0.1=↑、0.2〜0.3=↑↑、0.4以上=↑↑↑。今週伸びていない能力には付けない。
export function weekArrows(inbox, report) {
  const sum = new Map(), now = new Map();
  const add = (map, [id, k, a, b]) => map.set(`${id}:${k}`, (map.get(`${id}:${k}`) || 0) + b - a);
  for (const e of inbox)
    if (e.kind === 'growth' && e.day > report.day - 28 && e.day < report.day) e.params.changes.forEach((c) => add(sum, c));
  for (const c of report.params.changes) { add(sum, c); add(now, c); }
  return (id, k) => {
    const key = `${id}:${k}`;
    if (!(now.get(key) > 0)) return '';
    const gain = sum.get(key);
    return gain >= 4 ? '↑↑↑' : gain >= 2 ? '↑↑' : '↑';
  };
}
