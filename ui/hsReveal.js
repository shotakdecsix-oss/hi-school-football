// 高校モードの「溜め→発表」（B74）。型はサクセス（ui/successFeel.js の Reveal）と同じ。
// 報告を開いたときに見せるだけで、状態も保存も進行の止まり方も変えない。
import { html, useState } from './vendor/preact-htm.js';
import {schoolKit,teamKit} from '../data/kits.js';
import {clubKit} from '../data/clubColors.js';
import {schoolPortraitKit} from './schoolPortraitKit.js';
import { Reveal } from './successFeel.js';
import { EntranceCeremony } from './entrance.js';
import { conversionPositionLabel } from './conversion.js';
import { TRAITS } from '../data/traits.js';
import { NEGATIVE_TRAITS, futureWeaponTraits } from '../sim/traits.js';
import { primaryPosition, roleScore } from '../sim/players.js';
import { highSchoolRank, rankName } from '../sim/playerPresentation.js';
import { EVENT_LABEL, LEVELS, destinationOf } from '../sim/careers.js';
import { campName } from '../sim/clubActivities.js';
import { campResult } from '../sim/campReport.js';
import { CampRows } from './campResult.js';
import { newSpecials } from '../sim/playerTypes.js';
import { joinWords } from '../sim/words.js';

const PRO = ['gradpro', 'turnpro', 'pro'];
const fullName = (p) => (Array.isArray(p.name) ? p.name.join(' ') : p.name);
const traitName = (id) => TRAITS.find((t) => t.id === id)?.name;

// 報告から発表のカードを作る。key は同じ出来事を二度見せないための目印。
export function revealCards(state, report) {
  const p = report.params || {}, person = (id) => state.persons[id], cards = [];
  const specials = newSpecials(state, report);
  const add = (key, id, card) => { const player = person(id); if (player) cards.push({ key, player, shirt: schoolPortraitKit(state, player), ...card(player) }); };
  if (report.kind === 'camp') for (const row of campResult(state, report)) add(`camp:${report.id}:${row.id}`, row.id, (x) => ({
    mood: 2, tone: 'gold', title: `${campName(report.day)}の成果`, lead: '合宿で、目の色が変わった選手がいる…', head: `${fullName(x)} 飛躍！`,
    body: html`<${CampRows} row=${row}/>` }));
  if (report.kind === 'growth' || report.kind === 'monthly') for (const g of p.traits || []) {
    if (!traitName(g.trait)) continue;
    const bad = NEGATIVE_TRAITS.includes(g.trait);
    add(`trait:${g.id}:${g.trait}:${g.day}`, g.id, (x) => ({ mood: bad ? 0 : 2, tone: bad ? 'plain' : 'trait', title: bad ? '気になる変化' : 'スキルの発現',
      lead: `${fullName(x)}の動きが変わった…`, head: traitName(g.trait), body: html`<p>${fullName(x)}（${x.grade}年）が身につけました。</p>` }));
  }
  const hello = report.kind === 'generation' ? joinWords(state.meta.seed, (p.entrants || []).map(person).filter(Boolean)) : null;
  if (hello) for (const id of p.entrants || []) add(`join:${report.id}:${id}`, id, (x) => {
    const rank = highSchoolRank(roleScore(x)), future = futureWeaponTraits(x).map(traitName).filter(Boolean);
    const scouted = (p.recruited || []).includes(id);
    return { kit: schoolKit(state.schools[state.ownSchool], state.ownSchool), tone: scouted ? 'gold' : 'plain', title: '入部の日', lead: scouted ? '声をかけた、あの選手が…' : '新しい部員が門をくぐる…', head: fullName(x),
      join: { pos: conversionPositionLabel(primaryPosition(x)), rank, rankName: rankName(rank), scouted, futures: future, special: specials.find((s) => s.id === id)?.special ?? null, words: hello[id] } };
  });
  if (report.kind === 'growth' || report.kind === 'camp') for (const { id, special } of specials) add(`special:${id}`, id, (x) => ({
    mood: 2, tone: 'gold', title: '特別タイプ', lead: `${fullName(x)}を、周りがこう呼び始めた…`, head: special,
    body: html`<p>${fullName(x)}は特別タイプ「${special}」になりました。</p>` }));
  if (report.kind === 'alumni') for (const it of p.items || []) {
    if (!PRO.includes(it.note)) continue;
    add(`pro:${report.id}:${it.id}`, it.id, (x) => ({ shirt: clubKit(destinationOf(state, it.id, p.year)) ? teamKit(clubKit(destinationOf(state, it.id, p.year)), primaryPosition(x) === 'GK') : undefined, mood: 2, tone: 'gold', title: 'OBのプロ入り', lead: 'あの卒業生から、知らせが届いた…', head: `${fullName(x)} プロ入り！`,
      body: html`<p>${EVENT_LABEL[it.note] || ''} · ${destinationOf(state, it.id, p.year) || LEVELS[it.to]}（${it.age}歳）</p>` }));
  }
  return cards;
}

// 見た目印はアプリを開いている間だけ覚える（保存しない）。
const seen = new Set();
export function ReportReveal({ state, report, children }) {
  const [cards] = useState(() => {
    const list = revealCards(state, report).filter((c) => !seen.has(`${state.meta.seed}:${c.key}`));
    for (const c of list) seen.add(`${state.meta.seed}:${c.key}`);
    return list;
  });
  // 入部は専用の演出（12人の整列）
  if (report.kind === 'generation') return html`<${EntranceCeremony} cards=${cards}>${children}<//>`;
  return html`<${Reveal} cards=${cards} skipLabel=${cards.length > 1 ? 'まとめて飛ばす' : null}>${children}<//>`;
}
