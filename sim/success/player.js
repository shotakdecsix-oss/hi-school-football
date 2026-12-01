// 選手の生成。形は高校モードの人物（persons）に合わせる（調子・士気・engineAbilities の式を流用するため）。
import { AB, NAB } from '../../engine/abil.js';
import { POSITIONS, roleAbilityKeys, roleAbilityAverage } from '../players.js';
import { generateYouthAbility } from '../youthAbility.js';
import { dayFromDate } from '../clock.js';
import { NAME_MATERIALS } from '../materials.js';
import { ROOKIE_COHORT } from './consts.js';
import { P, rand } from './rng.js';

export const HERO_ID = 'hero';
// 段階1は GK の主人公を選べない（おまかせでも出ない。SHO 2026-12-01）
export const HERO_POSITIONS = POSITIONS.filter((p) => p !== 'GK');
const START_YEAR = 2026; // 通算日 0 = 2026-04-01
const GK_KEYS = ['GKR', 'GKC', 'GK1', 'GKH', 'GKD'];
const ADJACENT = { CB: ['DM'], LB: ['RB', 'LW'], RB: ['LB', 'RW'], DM: ['CM', 'CB'],
  CM: ['DM', 'AM'], AM: ['CM', 'FW'], LW: ['RW', 'AM'], RW: ['LW', 'AM'], FW: ['AM'] };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export const overall = (p) => roleAbilityAverage(p.play.ab, p.play.mainPosition);

function pickName(seed, purpose, id, used) {
  const { surnames, givenNames } = NAME_MATERIALS;
  const s = rand(seed, purpose, id, 0, 0, surnames.length - 1), g = rand(seed, purpose, id, 1, 0, givenNames.length - 1);
  for (let offset = 0; ; offset++) {
    const surname = surnames[(s + Math.floor(offset / givenNames.length)) % surnames.length];
    const given = givenNames[(g + offset) % givenNames.length];
    if (!used.has(`${surname.name}|${given.name}`)) {
      used.add(`${surname.name}|${given.name}`);
      return { name: [surname.name, given.name], kana: [surname.kana, given.kana] };
    }
  }
}
function aptitude(seed, purpose, id, role) {
  const pos = Object.fromEntries(POSITIONS.map((p, k) => [p, p === role ? 20 :
    p === 'GK' || role === 'GK' ? 0 : rand(seed, purpose, id, k, 1, 7)]));
  for (const p of ADJACENT[role] || []) pos[p] = rand(seed, purpose, id, POSITIONS.indexOf(p) + 100, 10, 15);
  return pos;
}
function person({ seed, id, role, age, no, names, ab, pot, growth, purposes }) {
  const r = (purpose, field, lo, hi) => rand(seed, purpose, id, field, lo, hi);
  const h = r(purposes.body, 0, role === 'GK' ? 178 : 165, role === 'GK' ? 195 : 190);
  return {
    id, ...names, born: dayFromDate(START_YEAR - age - 1, 4, 2) + r(purposes.birth, 0, 0, 364),
    face: { seed: r(purposes.face, 0, 0, 0xffffffff), inherit: null },
    pers: Object.fromEntries(['amb', 'coop', 'local', 'acad', 'work', 'clutch', 'stab', 'inj'].map((k, n) => [k, r(purposes.pers, n, 30, 70)])),
    pot, growth,
    play: {
      no, mainPosition: role, pos: aptitude(seed, purposes.apt, id, role), ab, traits: [],
      cond: { form: 0, fatigue: 0, morale: 50, injury: null },
      body: { h, w: Math.round((h - 100) * 0.9), foot: r(purposes.body, 1, 0, 3) === 0 ? 'left' : 'right', weak: r(purposes.body, 2, 2, 8) },
      season: { apps: 0, min: 0, g: 0, a: 0 },
    },
  };
}
// 高卒ルーキー（18歳）。能力・潜在・成長タイプは youthAbility.js の高校3年の式を使う。
export function createRookie(seed, { position, name, kana } = {}) {
  const role = position ?? HERO_POSITIONS[rand(seed, P.heroPos, HERO_ID, 0, 0, HERO_POSITIONS.length - 1)];
  if (!HERO_POSITIONS.includes(role)) throw new Error('ポジションが不正です');
  if (name !== undefined && !validName(name)) throw new Error('名前は姓と名を指定してください');
  const youth = generateYouthAbility(seed, 'success-hero', role, 3, roleAbilityKeys(role), ROOKIE_COHORT);
  const names = name ? { name: [...name], kana: [...(kana ?? ['', ''])] } : pickName(seed, P.heroName, HERO_ID, new Set());
  const hero = person({ seed, id: HERO_ID, role, age: 18, no: 25, names, ab: youth.ab, pot: youth.pot, growth: youth.growth,
    purposes: { body: P.heroBody, birth: P.heroBirth, face: P.heroFace, pers: P.heroPers, apt: P.heroPosApt } });
  hero.play.development = youth.development;
  return hero;
}
export const validName = (n) => Array.isArray(n) && n.length === 2 && n.every((s) => typeof s === 'string' && s.trim() && s.length <= 12);

// クラブの選手（簡易生成）。主な能力の平均が target 前後になる。key は乱数の対象（クラブ名など）。
export function createClubPlayer(seed, { key, id, role, target, age, no, usedNames }) {
  const tid = `${key}:${id}`, important = roleAbilityKeys(role);
  const r = (field, lo, hi) => rand(seed, P.mateAb, tid, field, lo, hi);
  const keys = Object.keys(AB);
  const ab = Array.from({ length: NAB }, (_, k) => {
    const gk = GK_KEYS.includes(keys[k]);
    if (gk && role !== 'GK') return r(k, 10, 24);
    if (important.includes(keys[k])) return clamp(target + r(k, -7, 7), 10, 200);
    return clamp(target - (role === 'GK' ? 35 : 12) + r(k, -12, 12), 10, 200);
  });
  const names = pickName(seed, P.mateName, tid, usedNames);
  const p = person({ seed, id: tid, role, age, no, names, ab, pot: 0, growth: 'normal',
    purposes: { body: P.mateBody, birth: P.mateBirth, face: P.mateFace, pers: P.matePers, apt: P.matePosApt } });
  p.id = id;
  p.pot = Math.round(Math.min(200, overall(p) + Math.max(0, 24 - age) * 3));
  return p;
}
