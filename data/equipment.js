// B70-1 以降、購入・耐久は使わない（旧セーブの読み替えと検査にだけ使う。月額制の定数は sim/equipPlans.js）。
// 部で共有する装備のカタログ（万円・コマ数・加点はゲーム用の仮置き。tools/gdobserve.js の equip 条件で調整する）。
// 枠は2つ: shoes＝スパイク・シューズ類 / gear＝練習器具（購入時に重点 技術 か 身体 を選ぶ）。標準品（std）は全校の既定で、購入しなくても従来どおり。
export const EQUIP_SLOTS = ['shoes', 'gear'];
export const EQUIP_PRICE = { buy: 12, upgrade: 18, repair: 3 }; // 万円
export const EQUIP_CAP = 0.06;   // 装備だけの加点の上限（枠が重なっても 6%）
export const ENV_CAP = 1.10;     // グラウンドと装備を合わせた練習ポイントの倍率の上限
export const WEAR_WARN = 0.5, WEAR_DUE = 1; // 使用コマ ÷ 耐久: 0.5 以上で「消耗」・1 以上で「整備時期」
export const WORN_EFFECT = 0.5;  // 消耗中は加点が半分。整備時期は標準品と同じ（0）

const FOOT = ['physical', 'running', 'defense', 'scrimmage'];  // 走り方・切り返し（紅白戦も走る）
const TECH = ['basic', 'pass', 'shoot', 'setplay', 'tactics', 'scrimmage'];
const BODY = ['physical', 'running', 'defense', 'scrimmage'];

const item = (id, slot, level, name, bonus, dur, menus, next = []) => ({ id, slot, level, name, bonus, dur, menus, next });
export const ITEMS = Object.fromEntries([
  item('shoes_std', 'shoes', 0, '標準シューズ', 0, Infinity, []),
  item('shoes_1', 'shoes', 1, 'トレーニングシューズ', 0.05, 120, FOOT, ['shoes_pro', 'shoes_tough']),
  item('shoes_pro', 'shoes', 2, 'スパイク（高性能）', 0.06, 120, FOOT),
  item('shoes_tough', 'shoes', 2, 'スパイク（耐久）', 0.05, 240, FOOT),
  item('gear_std', 'gear', 0, '標準器具', 0, Infinity, []),
  item('gear_tech', 'gear', 1, '練習器具（技術）', 0.05, 120, TECH, ['gear_tech_pro', 'gear_tech_tough']),
  item('gear_body', 'gear', 1, '練習器具（身体）', 0.05, 120, BODY, ['gear_body_pro', 'gear_body_tough']),
  item('gear_tech_pro', 'gear', 2, '練習器具（技術・高性能）', 0.06, 120, TECH),
  item('gear_tech_tough', 'gear', 2, '練習器具（技術・耐久）', 0.05, 240, TECH),
  item('gear_body_pro', 'gear', 2, '練習器具（身体・高性能）', 0.06, 120, BODY),
  item('gear_body_tough', 'gear', 2, '練習器具（身体・耐久）', 0.05, 240, BODY),
].map(i => [i.id, i]));
export const STANDARD = { shoes: 'shoes_std', gear: 'gear_std' };
export const BUY_CHOICES = { shoes: ['shoes_1'], gear: ['gear_tech', 'gear_body'] };
