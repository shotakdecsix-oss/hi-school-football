// B79-A4 続きもの（高校）の表示データ。純関数（DOMを使わない）。保存形式は変えない。
// 文面は data/arcLines.js（A3）、進行は sim/arcClub.js（A2）。画面は ui/arc.js。
import { ARC_LINES, formatArcLine } from '../data/arcLines.js';
import { TRAITS } from '../data/traits.js';
import { ARC, choiceFit } from './arc.js';
import { openArcNotices } from './arcClub.js';
import { calendar } from './clock.js';
import { personalityOf } from './personality.js';
import { primaryPosition } from './players.js';

export const ARC_TITLES = Object.freeze({ mentor: '先輩と後輩', wall: '壁を越える' });
// 導入の口調（A3 の3口調）。性格6種からの割り当ては仮置き（SHO 未決定）。
const TONE = { careful: 'polite', diligent: 'polite', jolly: 'lively', competitive: 'lively', steady: 'blunt', leader: 'blunt' };
export const toneOf = player => TONE[personalityOf(player).type] ?? 'polite';

const keyOf = r => `${r.type}:${r.a}:${r.b}`;
const surname = p => p?.name?.[0] ?? '';
const traitName = id => TRAITS.find(t => t.id === id)?.name ?? id;
const person = (state, id) => state.persons[id]?.play ? state.persons[id] : null;
export const arcDayLabel = day => { const c = calendar(day); return `${c.month}/${c.date}`; };

function runOf(state, notice) {
  return state.club.arcs?.run.find(r => keyOf(r) === keyOf(notice.params) && r.ep === notice.params.ep) ?? null;
}
function values(state, a, b, trait) {
  return { name: a.name.join(''), grade: a.grade ? `${a.grade}年生` : '', position: primaryPosition(a),
    partner: b ? surname(b) : '監督', ...(trait ? { trait: traitName(trait) } : {}) };
}

// 届いた話の場面。表示できない（人物・文面が欠ける）ときは null。
export function arcScene(state, notice) {
  if (notice?.kind !== 'arc') return null;
  const { type, a, b, ep } = notice.params, run = runOf(state, notice), lines = ARC_LINES[type];
  const pa = person(state, a), pb = type === 'mentor' ? person(state, b) : null;
  if (!run || !lines || !pa || (type === 'mentor' && !pb)) return null;
  const scene = lines.episodes[ep]?.[run.path ?? 'start'];
  const text = scene && formatArcLine(scene.intro[toneOf(pa)] ?? Object.values(scene.intro)[0], values(state, pa, pb));
  if (!text) return null;
  return { id: notice.id, type, title: ARC_TITLES[type], ep, path: run.path, a: pa, b: pb, text,
    days: Math.max(0, notice.params.expires - state.clock.day),
    choices: Object.entries(scene.choices).map(([id, [label]]) => ({ id, label })) };
}

// 応じたあとの結果（応じる前の状態で作る）。result は respondToArc の result。
export function arcResultView(state, notice, choice, result) {
  const { type, a, b, ep } = notice.params, run = runOf(state, notice), lines = ARC_LINES[type];
  const pa = person(state, a), pb = type === 'mentor' ? person(state, b) : null, v = values(state, pa, pb, result.trait);
  const scene = lines.episodes[ep][run.path ?? 'start'], [label, line] = scene.choices[choice];
  const fit = choiceFit(personalityOf(pa).type, choice);
  const final = ep === ARC.episodes && 'ok' in result;
  return { id: notice.id, type, title: ARC_TITLES[type], ep, a: pa, b: pb, choiceLabel: label, text: formatArcLine(line, v),
    fit: fit > 0 ? lines.fit.good : fit < 0 ? lines.fit.poor : '',
    final, ok: final ? !!result.ok : null,
    ending: final ? formatArcLine(scene.ending[result.ok ? 'success' : 'failure'], v) : '',
    trait: final && result.trait ? result.trait : null,
    reward: final && result.trait && lines.reward ? formatArcLine(lines.reward, v) : '' };
}

// 進行の見え方。done＝応じた話数（0〜2）、open＝いま届いている話、next＝次の話が届く日（届いていれば null）。
export function arcProgress(state, playerId = null) {
  const open = openArcNotices(state);
  return (state.club.arcs?.run ?? []).filter(r => !playerId || r.a === playerId || r.b === playerId).map(r => {
    const notice = open.find(e => keyOf(e.params) === keyOf(r)) ?? null;
    const a = person(state, r.a), b = r.type === 'mentor' ? person(state, r.b) : null;
    return a ? { key: keyOf(r), type: r.type, title: ARC_TITLES[r.type], ep: r.ep, done: r.ep - 1, a, b,
      notice: notice && arcScene(state, notice) ? notice.id : null, next: notice ? null : r.next } : null;
  }).filter(Boolean);
}

// 開いている話（ポップアップを「あとで」にしたものも含む）。表示できないものは出さない。
export const openArcScenes = state => openArcNotices(state).filter(e => arcScene(state, e));

// 3話目に応じて終わった話の結末（ニュース用）。応じずに期限切れ・中断したものは null。
// 記録（club.arcs.done、最大12件）から外れた古い話も null（ニュースに出さない）。
export function arcEnding(state, notice) {
  if (notice?.kind !== 'arc' || notice.params.ep !== ARC.episodes || !notice.done) return null;
  const { type, a, b } = notice.params;
  const rec = (state.club.arcs?.done ?? []).find(d => d[0] === type && d[1] === a && d[2] === b &&
    d[3] >= notice.day && d[3] < notice.params.expires);
  const pa = person(state, a) ?? state.persons[a];
  if (!rec || !pa) return null;
  const pb = type === 'mentor' ? state.persons[b] ?? null : null, ok = rec[4] === 1;
  const gain = ok ? pa.play?.traitProgress?.history.find(h => h.reason === 'arc' && h.day === rec[3]) : null;
  return { type, title: ARC_TITLES[type], a: pa, b: pb, day: rec[3], ok, trait: gain?.trait ?? null };
}

// 特性の得た理由（続きもの）。選手詳細の特性で使う。記録から外れていれば種類なし。
export function arcTraitSource(state, playerId, day) {
  const rec = (state?.club?.arcs?.done ?? []).find(d => d[1] === playerId && d[3] === day && d[4] === 1);
  if (!rec) return '続きもので得た';
  return rec[0] === 'mentor' ? `続きもの「先輩と後輩」 · ${surname(state.persons[rec[2]])}先輩から` : '続きもの「壁を越える」で身につけた';
}
