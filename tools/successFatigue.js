// サクセスの疲労（B63）の測定: 主人公の週ごとの疲労を、練習の強さ×出場時間で追う（エンジンは回さない）。
// 使い方: node tools/successFatigue.js [週数=12]
import { newSuccess, joinClub } from '../sim/success/state.js';
import { practiced, finishWeek, matchDay } from '../sim/success/week.js';
import { HERO_ID } from '../sim/success/player.js';
import { REST_RECOVERY, MATCH_PLAYED_RECOVERY, MATCH_UNUSED_RECOVERY, matchFatigueIncrease } from '../sim/training.js';
import { squad } from '../sim/success/fixture.js';
import { PRACTICE_RELIEF } from '../sim/success/consts.js';

const weeks = Number(process.argv[2] ?? 12);
const s0 = newSuccess(1), s1 = joinClub(s0, s0.offers[0].id);
function base() { const s = structuredClone(s1); s.phase = 'season'; s.camp = null; return s; }
const fat = (s) => squad(s).find((p) => p.id === HERO_ID).play.cond.fatigue;
// 毎週同じ練習・同じ出場時間（min）。連戦は teamPlayed 前提の簡易。minutes: 試合に出る分、sub: サブ組の分
function run(intensity, min, start, sub = 0, scene = 'long_feed') {
  let s = base(); s.plan = { scene, intensity }; squad(s).find((p) => p.id === HERO_ID).play.cond.fatigue = start;
  const rows = [];
  for (let w = 0; w < weeks; w++) {
    const pre = fat(s), n = practiced(s), mid = fat(n);
    const players = squad(n), minutes = Object.fromEntries(players.map((p) => [p.id, p.id === HERO_ID ? min : 90]));
    const played = { simple: true, minutes };
    const subPlayed = sub ? { simple: true, minutes: { [HERO_ID]: sub } } : null;
    finishWeek(n, played, subPlayed, null);
    n.clock.day += 7; n.round++;
    rows.push([pre, mid, fat(n)]); s = n;
  }
  return rows;
}
const show = (label, rows) => console.log(label.padEnd(26), rows.map((r) => `${r[0]}→${r[1]}→${r[2]}`).join('  '));
console.log(`式: 練習日 +round(load×強度×2)−${PRACTICE_RELIEF}（強度 軽0.65/通常1/強め1.8）／休み日 −${REST_RECOVERY}／試合 +${matchFatigueIncrease(90)}(90分)／試合後 −${MATCH_PLAYED_RECOVERY}(出場)・−${MATCH_UNUSED_RECOVERY}(未出場)／翌日 −${REST_RECOVERY}`);
console.log('各週: 週頭→試合前→週末（疲労0〜100）。start=疲労の初期値');
for (const [name, min, sub] of [['先発90分', 90, 0], ['途中30分', 30, 0], ['ベンチ0分+サブ90分', 0, 90], ['途中20分+サブ90分', 20, 90], ['先発90分+カップ90分', 180, 0], ['メンバー外0分', 0, 0]])
  for (const it of ['light', 'normal', 'hard']) show(`${name}/${it}`, run(it, min, 20, sub));
console.log('--- 負荷の高い場面（終盤の粘り load9）');
for (const it of ['light', 'normal', 'hard']) show(`先発90分/late_hero/${it}`, run(it, 90, 20, 0, 'late_hero'));
console.log('--- 場面の負荷別（先発90分・毎週。週頭の疲労が落ち着いた値と、試合前の値）');
for (const [scene, load] of [['free_kick', 3], ['long_feed', 4], ['long_shot', 5], ['instr_free', 6], ['body_block', 7], ['late_hero', 9]])
  for (const it of ['light', 'normal', 'hard']) { const r = run(it, 90, 20, 0, scene).at(-1); console.log(`load${load} ${scene}/${it}`.padEnd(30), `週頭${r[0]} 試合前${r[1]} 週末${r[2]}`); }
// チームメイト（TEAM_LOAD・通常強度）の定常値: 先発（毎週90分）・控え（出ない）
{
  let s = base(); s.plan = { scene: 'long_feed', intensity: 'normal' };
  const mates = squad(s).filter((p) => p.id !== HERO_ID).slice(0, 2).map((p) => p.id);
  const rows = [];
  for (let w = 0; w < weeks; w++) {
    const n = practiced(s), minutes = Object.fromEntries(squad(n).map((p) => [p.id, p.id === mates[0] ? 90 : 0]));
    const pre = squad(n).find((p) => p.id === mates[0]).play.cond.fatigue, pre2 = squad(n).find((p) => p.id === mates[1]).play.cond.fatigue;
    finishWeek(n, { simple: true, minutes }, null, null); n.clock.day += 7; n.round++;
    rows.push([pre, pre2, squad(n).find((p) => p.id === mates[0]).play.cond.fatigue, squad(n).find((p) => p.id === mates[1]).play.cond.fatigue]); s = n;
  }
  console.log('--- チームメイト 毎週 [先発の試合前, 控えの試合前, 先発の週末, 控えの週末]:', rows.map((r) => r.join('/')).join('  '));
}
