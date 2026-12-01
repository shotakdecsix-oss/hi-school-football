// 場面メニュー17種（設計書 6.2）。特性系の ID は data/traits.js と同じ（意識の間は特性として試合に渡り、習得できる）。
// 指示系は instr_ で始まる（意識の間、試合前の個人指示の初期値になる。習得しない）。
// load と weights（能力の伸び方）は高校の MENUS（sim/training.js）と同じ尺度。
const trait = (id, name, load, weights) => [id, { id, name, kind: 'trait', load, weights }];
const instr = (id, name, load, weights, value) => [id, { id, name, kind: 'instr', load, weights, instr: value }];

export const SCENES = Object.fromEntries([
  trait('run_behind', '裏への抜け出し', 6, { OFF: 100, ACC: 100, SPD: 80, SHT: 40 }),
  trait('cut_in', 'カットイン', 5, { DRI: 100, AGI: 80, ACC: 60, SHT: 60 }),
  trait('one_touch', 'ワンタッチ', 5, { TRP: 100, PAS: 80, DEC: 70, VIS: 40 }),
  trait('long_shot', 'ミドルシュート', 5, { SHT: 100, LNG: 50, CMP: 50, BAL: 40 }),
  trait('long_feed', 'ロングフィード', 4, { LNG: 100, VIS: 70, PAS: 70 }),
  trait('body_block', '体を張る守備', 7, { TCK: 80, POS: 80, ANT: 70, STR: 60, AGG: 40 }),
  trait('free_kick', 'フリーキック', 3, { SET: 100, CRS: 50, CMP: 50 }),
  trait('long_throw', 'ロングスロー', 5, { STR: 100, SET: 50, BAL: 40 }),
  trait('pk_master', 'PK', 3, { CMP: 100, SHT: 70, SET: 50 }),
  trait('late_hero', '終盤の粘り', 9, { STM: 100, WRK: 80, CON: 60 }),
  trait('clutch', '逆境に強い', 4, { CMP: 100, DEC: 70, CON: 60, LDR: 40 }),
  instr('instr_forward', '前線に残る', 6, { OFF: 100, SHT: 70, ACC: 60 }, { stay: 1 }),
  instr('instr_back', '守備に残る', 5, { POS: 100, MRK: 70, ANT: 70 }, { stay: -1 }),
  instr('instr_shoot', '積極的に撃つ', 5, { SHT: 100, CMP: 60, OFF: 50 }, { shoot: 1 }),
  instr('instr_keep', 'つなぐ意識', 4, { PAS: 100, TRP: 70, CMP: 60, DEC: 40 }, { shoot: -1 }),
  instr('instr_free', '自由に動く', 6, { VIS: 80, OFF: 80, AGI: 60, DEC: 60 }, { free: 1 }),
  instr('instr_mark', 'マンマーク', 6, { MRK: 100, TCK: 70, AGI: 60, STM: 40 }, { mark: true }),
]);
