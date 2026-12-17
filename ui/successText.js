// サクセス画面の文言。判定の数値は sim/success/judge.js に合わせる（変えたらここも直す）。
import { LEARN_MAX, LV_MAX, LV_GAUGE } from '../sim/success/consts.js';
import { traitLevel } from '../sim/success/practice.js';
import { SCENES } from '../sim/success/scenes.js';
import { TRAIT_TIERS, tierBonus } from '../data/traitTiers.js';
import { ABILITY_LABELS } from './abilityLabels.js';
export const POSITION_NAMES = { GK: 'GK', CB: 'センターバック', LB: '左サイドバック', RB: '右サイドバック', DM: '守備的MF', CM: 'セントラルMF', AM: '攻撃的MF', LW: '左ウイング', RW: '右ウイング', FW: 'フォワード' };
export const LEVEL_NAMES = { 1: 'J3', 2: 'J2', 3: 'J1' };
export const STATUS_NAMES = { start: '先発', bench: 'ベンチ', out: 'メンバー外', injured: '怪我で欠場', nt: '日本代表に招集' };
export const FORM_NAMES = { '-3': '絶不調', '-2': '不調', '-1': 'やや不調', 0: '普通', 1: 'やや好調', 2: '好調', 3: '絶好調' };
export const STYLE_TEXT = { std: '標準（バランス型）', hold: '保持（つないで崩す）', direct: '直接（縦に速い）' };
// 場面ごとの要求の条件。「90分換算」は出場時間で割り戻す（下限10分）
export const REQUEST_TEXT = {
  run_behind: 'シュート2本とxG0.3以上（90分換算）', cut_in: 'シュート2本以上（90分換算）', one_touch: 'パス成功率80%以上と決定的なパス1本',
  long_shot: '16mより遠くからシュート1本', long_feed: '前へのパス成功4本以上（90分換算）', body_block: '奪取とインターセプト合わせて3回（90分換算）',
  free_kick: 'セットプレーを蹴ってシュートにつなげる、または決定的なパス1.5本（90分換算）', late_hero: '終盤のシュートと奪取（終盤すべて出て2回）',
  clutch: '同点かビハインドで、シュートか決定的なパス', instr_forward: 'シュート8本以上（90分換算）', instr_back: '奪取3回（90分換算）かつ出場中の失点1以下',
  instr_shoot: '枠内シュート1本', instr_keep: 'パス成功率88%以上（5本以上）', instr_free: 'ボールタッチ40回（90分換算）と決定的なパス1本', instr_mark: '相手のxGを低く抑える（90分換算0.2以下）',
};
// 練習の成果になるプレー
export const FRUIT_TEXT = {
  run_behind: '裏へ抜けたあと、15秒以内に自分がシュート', cut_in: 'カットインのあと、15秒以内に自分がシュート',
  one_touch: 'ワンタッチのあと、15秒以内に味方がシュート', long_shot: '狙ったミドルシュートを撃つ',
  long_feed: 'ロングフィードを味方が受ける', body_block: '体を張ってブロックする', free_kick: 'フリーキックのあと、15秒以内に自分がシュート',
  long_throw: 'ロングスローのあと、15秒以内に味方がシュート', pk_master: 'PKを決める', late_hero: '終盤の粘りでシュートや奪取', clutch: '劣勢で奮起してシュートや決定的なパス',
  instr_forward: '自分のシュート1本ごと', instr_back: 'きれいにボールを奪うごと', instr_shoot: '指示どおり撃ったシュートが枠内',
  instr_keep: '成功パス10本ごと（成功率85%以上。最大3回）', instr_free: '決定的なパス1本ごと（最大3回）', instr_mark: '30分以上出て、相手にシュートを打たせない',
};
export const PART_NAMES = { request: '試合の要求', season: 'シーズンの要求', rating: '採点', fruit: '練習の成果', choice: '決定的場面の選択', great: '採点7.0以上', back: '毎週の戻り', nt: '日本代表への招集' };
// セーブの場所の表示（状態・保存一覧の要約・ファイルの要約のどれも phase・season・round を持つ）
export const where = (s) => (s.phase === 'offseason' ? `${s.season - 1}季終了・オフ` : s.phase === 'retired' ? `${s.season}季・引退` : s.phase === 'offer' ? (s.season > 1 ? `${s.season - 1}季終了・移籍先を選ぶ` : '入団前') :
  s.phase === 'seasonEnd' ? `${s.season}季終了` : s.phase === 'camp' ? `${s.season}季・キャンプ` : `${s.season}季 ${s.round}節終了`);
export const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
export const ability = (v) => (v / 10).toFixed(1);

// スキルの習得数と上限の表示（B43）。上限に達したら、これ以上覚えられないことを示す
// 習得ゲージの数字の表示は5刻み（B71 の10刻みから変更）。1〜4 は 0 と区別する。バーは実数で描く
export const gaugeText = (n) => (n > 0 && n < 5 ? '5未満' : String(Math.floor(n / 5) * 5));
export const traitFull = (hero) => hero.play.traits.length >= LEARN_MAX;
export const traitCount = (hero) => `スキル ${hero.play.traits.length}/${LEARN_MAX}${traitFull(hero) ? '（新しいスキルは覚えられません）' : ''}`;
export const traitsMaxed = (hero) => traitFull(hero) && hero.play.traits.every((id) => traitLevel(hero, id) === LV_MAX);
export const traitLimitNote = (hero) => traitsMaxed(hero) ? 'すべて最大レベルです。スキルゲージは増えません。' : '習得済みの場面を練習するとレベルのゲージが増えます。';
// スキルのレベル（B41 第2段）。Lv3 は上位名で表示する
export const traitName = (id, lv) => lv >= LV_MAX ? TRAIT_TIERS[id].top : SCENES[id].name;
export const traitList = (hero) => hero.play.traits.map((id) => {
  const lv = traitLevel(hero, id);
  return `${traitName(id, lv)} Lv${lv}`;
}).join('・') || 'なし';
export const levelText = (hero, id) => {
  const lv = traitLevel(hero, id);
  return lv >= LV_MAX ? '最大' : `Lv${lv + 1}まで ${gaugeText(hero.lvGauge?.[id] ?? 0)}/${LV_GAUGE[lv - 1]}`;
};
export const levelEffect = (id, lv) => tierBonus(id, lv).map(([name, n]) => `${ABILITY_LABELS[name]}+${n}`).join('・');
// 卒業生の経路（B69）
export const FROM_NAMES = { high: '高卒プロ', univ: '大学経由', community: '社会人経由' };
