// 一大イベント（兆し）。月1回くらい、部員1人に予兆が出る。監督は関わり方を選ぶだけで、結果は種で決まる。
// 保存: inbox の kind 'bigEvent'（need:false。params {player,theme,expires}、応じたあとに choice・outcome・gains・trait を足す）だけ。
// 無いセーブはそのまま読める（版は上げない）。大成功で得た特性は traitProgress.history に reason 'event' で残る。
import { BIG_EVENTS } from '../data/bigEvents.js';
import { TRAITS, MAX_TRAITS } from '../data/traits.js';
import { AB } from '../engine/abil.js';
import { cloneState } from './cold.js';
import { isOwnMatch } from './competitions.js';
import { addGenerationNotice } from './generation.js';
import { injured } from './injuries.js';
import { personalityOf } from './personality.js';
import { ownPlayers, isActivePlayer, primaryPosition } from './players.js';
import { PURPOSE, randomInt } from './rng.js';
import { compatibleTrait, isNewTrait, grantArcTrait, traitGainedInMonth } from './traits.js';
import { abilityCeiling } from './youthAbility.js';

// enabled はスイッチ（試験・測定だけが書き換える。false の間は何も起きない）。
export const BIG = {
  enabled: true,
  minGap: 24, chance: 14, expiresAfter: 7,     // 前の兆しから24日あけて1日14% → 平均で月1回くらい
  playerGap: 120, themeGap: 365,               // 同じ部員・同じ題材を続けない
  breakthroughGap: 180, room: 10,              // 飛躍から半年は対象外。伸びしろ（10=能力1）が2能力以上ある人だけ
  conditionalWeight: 3, returnDays: 21,
  // [下限, 上限] は保存値（10=能力1）。3能力それぞれに足す。到達点（abilityCeiling）は超えない。
  great: [20, 30], good: [10, 20], wallForm: -2, greatForm: 2,
};
// 性格ごとの関わり方の相性（+1 合う・-1 合わない・無いものは 0）。画面には数値を出さない。
export const FIT = Object.freeze({
  competitive: { push: 1, side: -1 }, careful: { basic: 1, push: -1 }, jolly: { side: 1, basic: -1 },
  diligent: { basic: 1, trust: -1 }, steady: { trust: 1, push: -1 }, leader: { trust: 1, side: -1 },
});
// [大成功, 成功] の％。残りは壁。
export const ODDS = Object.freeze({ 1: [12, 68], 0: [6, 59], '-1': [3, 42] });
export const OUTCOMES = ['wall', 'good', 'great'];
const STYLES = ['push', 'trust', 'basic', 'side'];
const THEMES = new Map(BIG_EVENTS.map(e => [e.id, e]));
const isNotice = e => e.kind === 'bigEvent';
const family = p => p.name[0];
export const themeOf = id => THEMES.get(id);
const fill = (text, p) => text.replaceAll('{name}', family(p));
const roomKeys = (p, theme) => theme.keys.filter(k => abilityCeiling(p, AB[k]) - p.play.ab[AB[k]] >= BIG.room);
// その題材の特性を優先し、持っている場合は汎用の気質から選ぶ。上限・月次発現の決まりは守る。
function eventTrait(p, theme, day) {
  const ids = p.play.traits || [];
  if (ids.length >= MAX_TRAITS || traitGainedInMonth(p, day)) return null;
  return [theme.trait, 'clutch', 'late_hero', 'big_stage', 'inspire'].find(id => id && compatibleTrait(ids, id) &&
    !(isNewTrait(id) && ids.some(isNewTrait))) || null;
}

export function fitsTheme(state, p, theme, returned = new Set()) {
  const { pos, grade, when, minH } = theme.who, at = primaryPosition(p);
  if (pos ? !pos.includes(at) : false) return false;
  if (grade && !grade.includes(p.grade)) return false;
  if (minH && !(p.play.body.h >= minH)) return false;
  if (when === 'slump' && !(p.play.cond.form <= -1)) return false;
  if (when === 'captain' && state.club.captain !== p.id) return false;
  if (when === 'return' && !returned.has(p.id)) return false;
  return roomKeys(p, theme).length >= 2;
}

// その日に起こせる（題材, 部員）の組。
export function bigCandidates(state) {
  const day = state.clock.day, past = state.inbox.filter(isNotice);
  const busy = new Set((state.club.arcs?.run ?? []).flatMap(r => [r.a, r.b]));
  const returned = new Set(state.inbox.filter(e => e.kind === 'injury' && e.params.recovered && day - e.day <= BIG.returnDays).map(e => e.params.id));
  const players = ownPlayers(state).filter(p => isActivePlayer(p) && !injured(p, day) && !busy.has(p.id) &&
    !(p.play.breakthroughDay !== undefined && day - p.play.breakthroughDay < BIG.breakthroughGap) &&
    !past.some(e => e.params.player === p.id && day - e.day < BIG.playerGap));
  return BIG_EVENTS.filter(t => !past.some(e => e.params.theme === t.id && day - e.day < BIG.themeGap))
    .map(theme => ({ theme, players: players.filter(p => fitsTheme(state, p, theme, returned) && eventTrait(p, theme, day)) }))
    .filter(c => c.players.length);
}

// advanceDay が複製した状態に対してだけ呼ぶ。
export function recordBigEvent(state) {
  if (!BIG.enabled) return;
  const day = state.clock.day, seed = state.meta.seed;
  let open = false, last = -Infinity;
  for (const item of state.inbox) {
    if (!isNotice(item)) continue;
    if (!item.done && item.params.expires <= day) item.done = true; // 期限切れは何も起きない
    open ||= !item.done;
    last = Math.max(last, item.day);
  }
  if (open || day - last < BIG.minGap || randomInt(seed, PURPOSE.bigEvent, 'offer', day, 0, 99) >= BIG.chance) return;
  if (Object.values(state.matches).some(m => m.day === day && isOwnMatch(state, m))) return;
  const list = bigCandidates(state);
  if (!list.length) return;
  const weight = c => c.theme.who.when ? BIG.conditionalWeight : 1;
  let n = randomInt(seed, PURPOSE.bigEvent, 'theme', day, 0, list.reduce((s, c) => s + weight(c), 0) - 1);
  const pick = list.find(c => (n -= weight(c)) < 0);
  const player = pick.players[randomInt(seed, PURPOSE.bigEvent, 'player', day, 0, pick.players.length - 1)];
  addGenerationNotice(state, 'bigEvent', { player: player.id, theme: pick.theme.id, expires: day + BIG.expiresAfter }, false);
}

export const bigEventOpen = (state, notice) => {
  if (notice?.kind !== 'bigEvent' || notice.done || notice.params.expires <= state.clock.day || !THEMES.has(notice.params.theme)) return false;
  const p = state.persons[notice.params.player];
  return !!p?.play && isActivePlayer(p) && p.school === state.ownSchool && !injured(p, state.clock.day) && !!eventTrait(p, THEMES.get(notice.params.theme), state.clock.day);
};
export const openBigEvents = state => state.inbox.filter(e => bigEventOpen(state, e));

export function bigEventView(state, notice) {
  if (!bigEventOpen(state, notice)) return null;
  const theme = THEMES.get(notice.params.theme), player = state.persons[notice.params.player];
  return { id: notice.id, player, title: theme.title, omen: fill(theme.omen, player), days: notice.params.expires - state.clock.day,
    choices: theme.choices.map(([style, label]) => ({ id: style, label })) };
}

// 同じ選手・題材・届いた日なら、応じた日や読み直しに関係なく同じ目。相性が良いほど良い結果になる（目は関わり方で引き直さない）。
export function bigOutcome(seed, player, themeId, day, fit) {
  const roll = randomInt(seed, PURPOSE.bigEventResult, `${player}:${themeId}`, day, 0, 99), [great, good] = ODDS[fit];
  return roll < great ? 'great' : roll < great + good ? 'good' : 'wall';
}

export function respondToBigEvent(state, noticeId, choice) {
  const notice = state.inbox.find(e => isNotice(e) && e.id === noticeId);
  if (!bigEventOpen(state, notice)) throw new Error('応じられる兆しがありません');
  const theme = THEMES.get(notice.params.theme), row = theme.choices.find(c => c[0] === choice);
  if (!row) throw new Error('関わり方が不正です');
  const next = cloneState(state), day = next.clock.day, seed = next.meta.seed;
  const item = next.inbox.find(e => isNotice(e) && e.id === noticeId), p = next.persons[item.params.player], cond = p.play.cond;
  const fit = FIT[personalityOf(p).type]?.[choice] ?? 0;
  const availableTrait = eventTrait(p, theme, day);
  const outcome = bigOutcome(seed, p.id, theme.id, item.day, fit);
  const gains = [];
  let trait = null;
  if (outcome === 'wall') cond.form = Math.min(cond.form, BIG.wallForm);
  else {
    if (outcome === 'great') {
      cond.form = Math.max(cond.form, BIG.greatForm);
      trait = availableTrait;
      grantArcTrait(p, trait, day, 'event');
    }
    const range = outcome === 'good' ? BIG.good : BIG.great;
    for (const key of theme.keys) {
      const k = AB[key], amount = Math.min(abilityCeiling(p, k) - p.play.ab[k],
        randomInt(seed, PURPOSE.bigEventGain, `${p.id}:${theme.id}:${key}`, item.day, ...range));
      if (amount > 0) { p.play.ab[k] += amount; gains.push([k, amount]); }
    }
  }
  Object.assign(item.params, { choice, outcome, gains, ...(trait ? { trait } : {}) });
  item.done = true;
  return { state: next, result: { id: noticeId, player: p, title: theme.title, outcome, fit, choiceLabel: row[1],
    text: fill(row[2 + (outcome === 'great' ? 0 : outcome === 'good' ? 1 : 2)], p), gains,
    trait: trait ? TRAITS.find(t => t.id === trait) : null } };
}

export function validBigEventNotice(item, s) {
  const p = item.params;
  if (item.need !== false || !p || !s.persons[p.player]?.play || typeof p.theme !== 'string' ||
      !Number.isSafeInteger(p.expires) || p.expires <= item.day) return false;
  if (p.outcome === undefined) return true;
  return item.done && OUTCOMES.includes(p.outcome) && STYLES.includes(p.choice) && Array.isArray(p.gains) &&
    p.gains.every(g => Array.isArray(g) && g.length === 2 && Number.isInteger(g[0]) && g[0] >= 0 && g[0] < 32 && Number.isInteger(g[1]) && g[1] > 0) &&
    (p.trait === undefined || TRAITS.some(t => t.id === p.trait));
}
