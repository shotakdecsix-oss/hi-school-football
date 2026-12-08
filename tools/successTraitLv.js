// 特性のレベル（B41 第2段）の強さの測定。同じ節・同じ種の試合を「全部 Lv1」と「全部 Lv3」で2回回して比べる（設計 success-trait-levels §7）。
//   node tools/successTraitLv.js --from 1 --n 4 [--out /tmp/lv.json]    （1人=1シーズン。進行は Lv1 の結果。種は 1〜99999 が調整）
//   node tools/successTraitLv.js sum a.json b.json                      （まとめ）
import { readFileSync, writeFileSync } from 'node:fs';
import { newSuccess, joinClub, advanceWeek, setTraining, prepareMatch, runMatch } from '../sim/success/state.js';
import { setCampFocus, advanceCamp } from '../sim/success/camp.js';
import { REQUESTS, ROUNDS, CAMP_WEEKS, LEARN_MAX, LV_MAX } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const mean = (a) => a.reduce((n, v) => n + v, 0) / (a.length || 1);
const se = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)) / (a.length || 1));
const row = (r) => ({ pts: r.score[0] > r.score[1] ? 3 : r.score[0] === r.score[1] ? 1 : 0, gf: r.score[0], ga: r.score[1],
  min: r.hero.min, rating: r.judge?.rating ?? null, goals: r.hero.stats?.goals ?? 0, ast: r.hero.stats?.ast ?? 0 });

function report(rows) {
  const played = rows.filter((x) => x.a.rating !== null && x.b.rating !== null);
  const line = (name, list, f, k = 1, unit = '') => {
    const d = list.map((x) => (f(x.b) - f(x.a)) * k);
    console.log(`${name}: Lv1 ${(mean(list.map((x) => f(x.a))) * k).toFixed(2)}${unit} / Lv3 ${(mean(list.map((x) => f(x.b))) * k).toFixed(2)}${unit} / 差 ${mean(d).toFixed(2)} ±${se(d).toFixed(2)}（標準誤差）`);
  };
  console.log(`主人公が両方で出た試合 ${played.length}（全 ${rows.length}）`);
  line('勝ち点率', played, (r) => r.pts, 100 / 3, '%');
  line('採点', played, (r) => r.rating);
  line('得点', played, (r) => r.goals);
  line('アシスト', played, (r) => r.ast);
  line('チーム得点', played, (r) => r.gf);
  line('チーム失点', played, (r) => r.ga);
}

if (args[0] === 'sum') report(args.slice(1).flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))));
else {
  const from = +opt('from', 1), n = +opt('n', 4), out = opt('out', '/tmp/lv.json'), rows = [];
  for (let seed = from, got = 0; got < n && seed < from + 5000; seed++) {
    const s0 = newSuccess(seed), offer = s0.offers.find((o) => o.role === 'main');
    if (!offer) continue;
    let s = joinClub(s0, offer.id);
    const pool = REQUESTS[s.hero.play.mainPosition].filter((id) => SCENES[id]?.kind === 'trait');
    if (pool.length < LEARN_MAX) continue;
    const traits = Array.from({ length: LEARN_MAX }, (_, i) => pool[(got + i) % pool.length]);
    // 3つ習得済み・全部 Lv1 に固定（進行中のレベルのゲージは毎週消す）
    const fix = (state) => { const next = structuredClone(state); next.hero.play.traits = [...traits]; next.hero.gauge = {}; delete next.hero.lvGauge; delete next.hero.traitLv; return next; };
    s = setCampFocus(s, 'tech');
    for (let w = 0; w < CAMP_WEEKS; w++) s = advanceCamp(setTraining(fix(s), { scene: traits[0], intensity: 'normal' })).state;
    for (let r = 0; r < ROUNDS; r++) {
      s = setTraining(fix(s), { scene: traits[r % LEARN_MAX], intensity: 'normal' });
      const high = structuredClone(s);
      high.hero.traitLv = Object.fromEntries(traits.map((id) => [id, LV_MAX]));
      const low = prepareMatch(s), up = prepareMatch(high);
      if (low.simple) { s = advanceWeek(s).state; continue; }
      const a = runMatch(low), b = runMatch(up);
      rows.push({ seed, round: r, traits, a: row(a), b: row(b) });
      s = advanceWeek(s, a).state;
    }
    got++;
    writeFileSync(out, JSON.stringify(rows));
    process.stderr.write(`seed ${seed}: ${rows.length}試合\n`);
  }
  report(rows);
}
