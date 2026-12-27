import { compactOnTarget } from './matchStats.js';
import { EV, SP } from '../engine/consts.js';
import { matchXg } from './matchEvents.js';

// 「決定機」= xG がこの値以上のシュート（得点したシュートは xG にかかわらず数える）。高校モード・サクセス共通（B51）。
// 標準どうし120試合の実測（tools/chances.js）: PK 以外の xG は最大 0.18 付近で、0.2 以上は PK と得点だけ。
// v65（段B）で xG の分布が上に動き、0.15 では1試合あたり両チーム約9.8本になったため 0.20 に上げた（約7.5本。SHO 承認 2026-12-22。
// v64 までは 0.15 で約7本。当時の 0.20 は決定機≒得点だけだった）。エンジンが変わって分布が動いたら tools/chances.js で測り直す。
export const CHANCE_XG = 0.2;
export const isChance = e => e[1] === EV.SHOT && e.length >= 8 && e[4] >= CHANCE_XG && e[4] <= 1;

const TICKS_PER_SECOND = 20;
const SET_PIECES = { [SP.CORNER]: 'CK', [SP.FK]: 'FK', [SP.DFK]: 'FK' };
const PAUSES = new Set([EV.OUT, EV.OFFSIDE, EV.FOUL, EV.HALF, EV.ET, EV.FULL, EV.PK]);

function compare(label, [own, other]) {
  return own === other ? `${label}は両校とも${own}本。` : `${label}は自校が${own}本、相手が${other}本。`;
}

// 決定機の本数と内訳（得点・防がれた。枠外・ブロックも「防がれた」に含める）。counts=[自校, 相手]、goals=得点になった数
export function chanceLine(counts, goals) {
  const side = (n, g) => n === 0 ? '0本' : `${n}本（${[g && `得点${g}`, n > g && `防がれた${n - g}`].filter(Boolean).join('・')}）`;
  const a = side(counts[0], goals[0]), b = side(counts[1], goals[1]);
  return a === b ? `決定機は両校とも${a}。` : `決定機は自校が${a}、相手が${b}。`;
}

function reviewEvents(events) {
  let restart, shot, period = 0;
  const goals = [new Map(), new Map()];
  const shots = [0, 0], chances = [0, 0], chanceGoals = [0, 0];
  for (const e of events) {
    const [tick, type, team, player] = e;
    if (type === EV.RESTART) {
      restart = e;
      shot = null;
    } else if (type === EV.SHOT) {
      shot = e;
      shots[team]++;
      if (isChance(e)) chances[team]++;
    } else if (type === EV.MISS || type === EV.SAVE) {
      shot = null;
    } else if (PAUSES.has(type)) {
      restart = shot = null;
      if (type === EV.HALF || type === EV.ET) period++;
    } else if (type === EV.GOAL) {
      const fromShot = shot?.[2] === team && shot[3] === player;
      // ゴールは xG にかかわらず数え、すでに数えたシュートとは重ねない（サクセスの記録は SAVE・RESTART を持たないので、10秒を超えた古いシュートとは結ばない）。
      if (!e[5]) {
        chanceGoals[team]++;
        if (!(fromShot && isChance(shot) && tick - shot[0] <= 10 * TICKS_PER_SECOND)) chances[team]++;
      }
      const direct = fromShot && tick - shot[0] <= 3 * TICKS_PER_SECOND;
      const setPiece = restart?.[3] >= 0 && Math.floor(restart[3] / 11) === team && tick - restart[0] <= 10 * TICKS_PER_SECOND;
      const origin = e[5] ? 'オウンゴールで'
        : direct && shot[7] === 2 ? '試合中のPKで'
        : direct && shot[7] === 1 ? '直接FKで'
        : setPiece && SET_PIECES[restart[2]] ? `${team === 0 ? '自校' : '相手'}の${SET_PIECES[restart[2]]}の直後に`
        : `${['前半', '後半', '延長前半', '延長後半'][period]}に`;
      goals[team].set(origin, (goals[team].get(origin) ?? 0) + 1);
      restart = shot = null;
    }
  }
  return { goals, shots, chances, chanceGoals };
}

// 試合の記録（events）から決定機を数える。xG の記録が無い旧い記録・途中までの記録は null。両モード共通。
export function matchChances(events, engine) {
  if (!Array.isArray(events) || !events.some(e => e[1] === EV.FULL) || !matchXg(events, engine).every(Number.isFinite)) return null;
  const { chances, chanceGoals } = reviewEvents(events);
  return { counts: chances, goals: chanceGoals, line: chanceLine(chances, chanceGoals) };
}

function summarizeGoals(sources, total, label) {
  const found = [...sources.values()].reduce((sum, n) => sum + n, 0);
  if (found !== total) return null;
  const main = [...sources].sort((a, b) => b[1] - a[1]).slice(0, 2);
  return main.map(([origin, count]) => `${origin}${count}${label}`).join('、') + (sources.size > main.length ? 'など。' : '。');
}

export function matchReview(sum, engine, stats, score, penalties) {
  if (!Array.isArray(sum?.ev) || !sum.ev.some(e => e[1] === EV.FULL)) return [];
  const lines = [], events = sum.ev;
  const { goals: [scored, conceded], shots, chances, chanceGoals } = reviewEvents(events);
  const completeShots = !sum.st?.shots || shots.every((count, k) => count === sum.st.shots[k]);
  // オウンゴールだけで得点した試合では、決定機がゼロなら得点経緯を優先する。
  const showChances = chances.some(Boolean) || score.every(n => n === 0);
  if (showChances && completeShots && matchXg(events, engine).every(Number.isFinite)) lines.push(chanceLine(chances, chanceGoals));
  else if (sum.st?.shots?.every(Number.isFinite)) lines.push(compare('シュート', sum.st.shots));
  else if (shots.some(Boolean)) lines.push(compare('シュート', shots));

  const defending = score[1] === 0 ? '相手を無得点に抑えた。' : summarizeGoals(conceded, score[1], '失点');
  const attacking = score[0] > 0 ? summarizeGoals(scored, score[0], '得点') : null;
  if (defending) lines.push(defending);
  if (penalties) lines.push(`PK戦は自校が${penalties[0]}本成功、相手が${penalties[1]}本成功。`);
  if (attacking && (score[1] > 0 || [...scored.keys()].some(origin => !origin.endsWith('半に')))) lines.push(attacking);
  const onTarget = [0, 1].map(k => compactOnTarget(stats, k));
  if (onTarget.every(Number.isFinite)) lines.push(compare('枠内シュート', onTarget));
  return lines.slice(0, 3);
}

// 確認できる記録だけを、設定を試す入口にする。原因・効果は推測しない。
export function nextMatchIdeas(sum, score) {
  const ideas = [];
  const shots = sum?.st?.shots;
  if (Array.isArray(shots) && shots.length === 2 && shots.every(n => Number.isInteger(n) && n >= 0)) {
    ideas.push({ fact: compare('シュート', shots), tab: 'スタイル', action: '攻撃のスタイルを見る' });
  }
  if (Array.isArray(score) && score.length === 2 && score.every(n => Number.isInteger(n) && n >= 0)) {
    const idea = { fact: `失点は${score[1]}点。`, tab: 'ポジショニング', action: '守備の配置を見る' };
    if (score[1] > 0 && Array.isArray(sum?.ev) && sum.ev.every(e => Array.isArray(e) && (!(e[1] === EV.SHOT || e[1] === EV.GOAL) || e[2] === 0 || e[2] === 1)) && sum.ev.some(e => e[1] === EV.FULL)) {
      const conceded = reviewEvents(sum.ev).goals[1];
      const total = [...conceded.values()].reduce((a, b) => a + b, 0);
      const known = [...conceded].find(([origin]) => ['相手のCKの直後に', '相手のFKの直後に', '直接FKで', '試合中のPKで', 'オウンゴールで'].includes(origin));
      if (total === score[1] && known) idea.detail = `${known[0]}${known[1]}失点。`;
    }
    ideas.push(idea);
  }
  return ideas.slice(0, 2);
}
