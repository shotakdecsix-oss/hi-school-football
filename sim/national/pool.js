// B23 D-3: 開始時の選手プール（Q4）。サクセスだけ／歴代だけ／両方。サクセスの状態は知らない（選手は引数で渡される）。
// プールは始めたあとに変えない（SHO 2026-12-12）。保存するのは「種類・歴代カードのID・サクセス選手の写し」だけ。
import { NAB } from '../../engine/abil.js';
import { POSITIONS } from '../players.js';
import { roleAbilityAverage } from '../players.js';
import { allCardIds, cardById, personKey, resolveCards } from './cards.js';

export const POOL_MODES = ['success', 'history', 'both'];
export const POOL_LABEL = { success: '殿堂の選手だけ', history: '歴代の選手だけ', both: '両方' };
export const SUCCESS_PREFIX = 'sx:'; // 写した選手のID（歴代カードのID wcNNNN-NN と重ならない）
export const MIN_SUCCESS = 23;        // 「サクセスだけ」で始めるのに要る人数（SHO 2026-12-12）。GK を1人以上含む
const BODY = ['h', 'w', 'foot', 'weak'];

// サクセスの選手（殿堂から渡されたデータ）の写し。能力・顔の種・名前・記録の要約だけ。元は変えない。
export function copySuccessPlayer(p) {
  const bad = (what) => { throw new Error(`サクセスの選手を写せません（${what}）`); };
  if (typeof p?.id !== 'string' || !p.id) bad('ID');
  if (!Array.isArray(p.name) || p.name.length !== 2 || p.name.some((s) => typeof s !== 'string')) bad('名前');
  if (!POSITIONS.includes(p.play?.mainPosition)) bad('ポジション');
  if (p.play.ab?.length !== NAB || !p.play.ab.every(Number.isFinite)) bad('能力');
  if (!Number.isFinite(p.face?.seed) || !Number.isInteger(p.play.no)) bad('顔・背番号');
  const pos = Object.fromEntries(POSITIONS.map((k) => [k, Number.isFinite(p.play.pos?.[k]) ? p.play.pos[k] : 0]));
  return structuredClone({
    id: p.id.startsWith(SUCCESS_PREFIX) ? p.id : SUCCESS_PREFIX + p.id,
    name: p.name, kana: Array.isArray(p.kana) ? p.kana : ['', ''], born: Number.isFinite(p.born) ? p.born : 0,
    face: { seed: p.face.seed, inherit: null },
    pers: { ...p.pers }, pot: Number.isFinite(p.pot) ? p.pot : 0, growth: p.growth ?? 'normal',
    play: { no: p.play.no, mainPosition: p.play.mainPosition, pos, ab: [...p.play.ab], traits: [...(p.play.traits ?? [])],
      body: Object.fromEntries(BODY.filter((k) => p.play.body?.[k] !== undefined).map((k) => [k, p.play.body[k]])) },
    record: p.record && typeof p.record === 'object' ? { ...p.record } : {}, // 記録の要約（形は D-6 で決める。D-3 は中身を見ない）
  });
}

// 殿堂だけのプールで足りない GK を、歴代カードの GK で補う（SHO 2026-12-15）。補う数 = GK が1人になるまで・23人になるまでのどちらか多いほう。
// 総合の高い順に、同じ人は1枚まで。殿堂が空のときは補わない（始められない）。補ったカードの ID は pool.cardIds に入る（保存の形は変えない）。
export function gkSupplement(success) {
  if (!success.length) return [];
  const gks = success.filter((p) => p.play.mainPosition === 'GK').length;
  const need = Math.max(0, 1 - gks, MIN_SUCCESS - success.length);
  if (!need) return [];
  const seen = new Set(), ids = [];
  const cands = resolveCards(allCardIds()).filter((p) => p.play.mainPosition === 'GK')
    .sort((a, b) => roleAbilityAverage(b.play.ab, 'GK') - roleAbilityAverage(a.play.ab, 'GK') || a.id.localeCompare(b.id));
  for (const p of cands) { const key = personKey(cardById(p.id)); if (!seen.has(key) && ids.length < need) { seen.add(key); ids.push(p.id); } }
  return ids;
}

// 種類と、サクセスの選手（省略可）からプールを作る。保存する形（players は poolPlayers で作る）。
export function buildPool(mode, successPlayers = []) {
  if (!POOL_MODES.includes(mode)) throw new Error('プールの種類が不正です');
  const success = mode === 'history' ? [] : successPlayers.map(copySuccessPlayer);
  if (new Set(success.map((p) => p.id)).size !== success.length) throw new Error('サクセスの選手のIDが重複しています');
  const pool = { mode, cardIds: mode === 'success' ? gkSupplement(success) : allCardIds(), success };
  const problem = poolProblem(pool);
  if (problem) throw new Error(problem);
  return pool;
}

// 始められないとき理由（文）、よければ null。
export function poolProblem(pool) {
  if (!POOL_MODES.includes(pool?.mode)) return 'プールの種類が不正です';
  if (!Array.isArray(pool.cardIds) || !Array.isArray(pool.success)) return 'プールの中身が不正です';
  if (pool.mode === 'history' && pool.success.length) return '歴代だけのプールにサクセスの選手は入りません';
  if (pool.mode !== 'success' && pool.cardIds.length === 0) return '歴代の選手がいません';
  if (pool.mode === 'success') {
    // cardIds は殿堂に足りない GK を歴代カードから補ったもの（空でもよい。昔のセーブは空）
    if (!pool.success.length) return '殿堂に選手がいません。殿堂に登録してください';
    if (pool.cardIds.some((id) => !cardById(id) || resolveCards([id])[0].play.mainPosition !== 'GK')) return '補うカードはGKだけです';
    const total = pool.success.length + pool.cardIds.length;
    if (total < MIN_SUCCESS) return `殿堂の選手が足りません（${MIN_SUCCESS}人必要。いま${total}人。歴代のGKで補っても足りません）`;
    if (!pool.success.some((p) => p.play.mainPosition === 'GK') && !pool.cardIds.length) return 'ゴールキーパーがいません';
  }
  return null;
}

// プールの選手の一覧（サクセスの写し→歴代の順）。D-2 の共有部（名簿づくり・招集）に渡せる、サクセスの選手と同じ形。
export function poolPlayers(pool) {
  const problem = poolProblem(pool);
  if (problem) throw new Error(problem);
  const success = pool.success.map((p) => ({ ...structuredClone(p), play: { ...structuredClone(p.play), cond: { form: 0, fatigue: 0, morale: 50, injury: null }, season: { apps: 0, min: 0, g: 0, a: 0 } },
    pers: { amb: 50, coop: 50, local: 50, acad: 50, work: 50, clutch: 50, stab: 50, inj: 50, ...p.pers } }));
  return [...success, ...resolveCards(pool.cardIds)];
}
