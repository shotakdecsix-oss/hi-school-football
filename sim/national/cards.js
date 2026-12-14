// B23 D-3: 歴代日本代表カード（data/japanWc*.js・189枚）から選手を作る。サクセスの状態は知らない。
// カードは大会ごとに1枚（Q3）。招集は1人1枚まで（duplicatePersons で調べる。強制は招集側＝D-4/D-5）。
import { NAB } from '../../engine/abil.js';
import { hashStr } from '../../engine/core/rng.js';
import { POSITIONS } from '../players.js';
import { dayFromDate } from '../clock.js';
import { JAPAN_WC1998 } from '../../data/japanWc1998.js';
import { JAPAN_WC2002 } from '../../data/japanWc2002.js';
import { JAPAN_WC2006 } from '../../data/japanWc2006.js';
import { JAPAN_WC2010 } from '../../data/japanWc2010.js';
import { JAPAN_WC2014 } from '../../data/japanWc2014.js';
import { JAPAN_WC2018 } from '../../data/japanWc2018.js';
import { JAPAN_WC2022 } from '../../data/japanWc2022.js';
import { JAPAN_WC2026 } from '../../data/japanWc2026.js';
import { WC_CARD_BALANCE } from '../../data/japanWcCardBalance.js';

export const WC_CARDS = Object.freeze({ 1998: JAPAN_WC1998, 2002: JAPAN_WC2002, 2006: JAPAN_WC2006, 2010: JAPAN_WC2010, 2014: JAPAN_WC2014, 2018: JAPAN_WC2018, 2022: JAPAN_WC2022, 2026: JAPAN_WC2026 });
export const ALL_CARDS = Object.freeze(Object.values(WC_CARDS).flat());
const BY_ID = new Map(ALL_CARDS.map((c) => [c.id, c]));
export const CARD_COUNT = 189;
export const allCardIds = () => ALL_CARDS.map((c) => c.id);
export const cardById = (id) => BY_ID.get(id) ?? null;

// 同じ人の別の大会のカードを同一視する鍵（空白を除いた名前）。
export const personKey = (card) => card.name.replace(/\s+/g, '');
// ids の中で同じ人が2枚以上ある人の鍵と、そのカードID。招集の画面・検査が使う。
export function duplicatePersons(ids) {
  const groups = new Map();
  for (const id of ids) {
    const card = cardById(id);
    if (!card) throw new Error(`歴代カードが見つかりません（${id}）`);
    const key = personKey(card);
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups].filter(([, list]) => list.length > 1).map(([key, list]) => ({ key, ids: list }));
}

// カードの能力は 0〜20（1桁小数）。サクセスの選手の保存形式（10〜200）に合わせる。
const toStored = (v) => Math.max(10, Math.min(200, Math.round(v * 10)));
const FOOTS = ['left', 'right'];

// 歴代カード → 名簿の一員（サクセスの選手と同じ形）。同じカードからは常に同じ選手。乱数・日時は使わない。
export function cardToPlayer(card) {
  const [role, aptitudes, abilities] = WC_CARD_BALANCE[card.id] ?? [card.pos[0]];
  const seed = hashStr(card.id);
  if (!POSITIONS.includes(role) || card.ab.length !== NAB) throw new Error(`歴代カードが不正です（${card.id}）`);
  const names = card.name.includes(' ') ? card.name.split(/\s+/) : [card.name, ''];
  const pos = Object.fromEntries(POSITIONS.map((p, i) => [p, aptitudes ? aptitudes[i]
    : p === role ? 20 : card.pos.includes(p) ? 15 : p === 'GK' || role === 'GK' ? 0 : 3]));
  return {
    id: card.id, name: names, kana: ['', ''],
    born: dayFromDate(card.wc - card.age - 1, 12, 1), // 大会開幕時の年齢に合う目安の日
    face: { seed, inherit: null },
    pers: Object.fromEntries(['amb', 'coop', 'local', 'acad', 'work', 'clutch', 'stab', 'inj'].map((k) => [k, 50])),
    pot: 0, growth: 'normal',
    play: {
      no: card.no, mainPosition: role, pos, ab: abilities?.slice() ?? card.ab.map(toStored), traits: [...card.traits],
      cond: { form: 0, fatigue: 0, morale: 50, injury: null },
      body: { h: card.h, w: Math.round((card.h - 100) * 0.9), foot: FOOTS.includes(card.foot) ? card.foot : 'right', weak: 5 },
      season: { apps: 0, min: 0, g: 0, a: 0 },
    },
    card: { wc: card.wc, no: card.no, displayName: card.displayName },
  };
}

// ID の並びから選手を作る。知らない ID・同じ ID の重複は例外。
export function resolveCards(ids) {
  if (new Set(ids).size !== ids.length) throw new Error('歴代カードのIDが重複しています');
  return ids.map((id) => {
    const card = cardById(id);
    if (!card) throw new Error(`歴代カードが見つかりません（${id}）`);
    return cardToPlayer(card);
  });
}
