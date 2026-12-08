// サクセスの特性の習得ペース（B41）。実エンジンで1シーズンずつ回して「週ごとの練習の成果の数」を集め、
// その分布で「特性を3つ揃えるまでの年数」を試算する。習得の定数（GAUGE_MAX・GAUGE_PRACTICE・GAUGE_FRUIT・CAMP_TRAIT_GAUGE・LEARN_MAX）は consts.js から読む。
//   集める: node tools/successTraitPace.js collect --from 1 --n 4 --out /tmp/fruits.json   （実試合 約3分/シーズン。種は 1〜99999 が調整、100000 以上が確認）
//   試算:   node tools/successTraitPace.js model /tmp/fruits.json [--trials 2000] [--max 60 --practice 1 --fruit 2 --camp 3 --share 1 --nospark] （定数を変えたら model だけ回し直す。--share は特性を練習する週の割合、--nospark はひらめき導入前の毎週加算）
// 前提: 毎週、特性系の場面を練習し続ける（最速）。1つ覚えたら次の特性へ。キャンプは重点=特性で、3週とも特性の場面。
import { readFileSync, writeFileSync } from 'node:fs';
import { newSuccess, joinClub, advanceWeek, setTraining } from '../sim/success/state.js';
import { setCampFocus, advanceCamp } from '../sim/success/camp.js';
import * as C from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { hash4 } from '../engine/core/rng.js';
import { sparkHit } from '../sim/success/practice.js';

const args = process.argv.slice(3), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const mode = process.argv[2];
const { REQUESTS, ROUNDS, CAMP_WEEKS, LEARN_MAX } = C;
// 試算では定数を引数で差し替えられる（--max 60 --practice 1 --fruit 2 --camp 3）。実際の変更は consts.js
const GAUGE_MAX = +opt('max', C.GAUGE_MAX), GAUGE_PRACTICE = +opt('practice', C.GAUGE_PRACTICE), GAUGE_FRUIT = +opt('fruit', C.GAUGE_FRUIT), CAMP_TRAIT_GAUGE = +opt('camp', C.CAMP_TRAIT_GAUGE);
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;

if (mode === 'collect') {
  const from = +opt('from', 1), n = +opt('n', 4), out = opt('out', '/tmp/fruits.json'), rows = [];
  const traitScenes = Object.values(SCENES).filter((s) => s.kind === 'trait').map((s) => s.id);
  for (let seed = from, got = 0; got < n && seed < from + 5000; seed++) {
    const s0 = newSuccess(seed), offer = s0.offers.find((o) => o.role === 'main');
    if (!offer) continue;
    let s = joinClub(s0, offer.id), scene = REQUESTS[s.hero.play.mainPosition].find((id) => SCENES[id]?.kind === 'trait') ?? traitScenes[0];
    const weeks = [];
    s = setCampFocus(s, 'trait'); // キャンプは重点=特性。習得の定数は camp.js・week.js が読む
    for (let w = 0; w < CAMP_WEEKS; w++) s = advanceCamp(setTraining(s, { scene: traitScenes[got % traitScenes.length], intensity: 'normal' })).state;
    for (let r = 0; r < ROUNDS; r++) {
      if (r % 6 === 0) scene = traitScenes[(r / 6 + got) % traitScenes.length]; // 場面を変えても、成果の出やすさの平均を取るため回す
      const res = advanceWeek(setTraining(s, { scene, intensity: 'normal' }), undefined); s = res.state;
      const rep = res.report;
      weeks.push(rep && rep.rating !== null ? rep.fruits.length : 0);
    }
    rows.push({ seed, weeks }); got++;
    process.stderr.write(`seed ${seed}: 成果合計 ${weeks.reduce((a, b) => a + b, 0)}\n`);
  }
  writeFileSync(out, JSON.stringify(rows));
} else if (mode === 'model') {
  const rows = JSON.parse(readFileSync(args[0], 'utf8')), pool = rows.flatMap((r) => r.weeks), trials = +opt('trials', 2000);
  const pick = (t, i) => pool[(hash4(7, t, i, 1) >>> 0) % pool.length];
  // ひらめき（B71）: 実装の sparkHit をそのまま使う。--nospark は導入前（毎週加算）。余りは本物と同じく持ち越さない
  const spark = !args.includes('--nospark'), share = +opt('share', 1);
  const years = [], firstWeeks = [], allYears = [], firstUps = [];
  // レベル（B41 第2段）: 習得3つのあと、各特性の Lv2・Lv3 を順に埋める（合計の年数は順番によらない）
  const targets = [...Array(LEARN_MAX).fill(GAUGE_MAX), ...C.LV_GAUGE.flatMap((v) => Array(LEARN_MAX).fill(v))];
  let maxMiss = 0, drills = 0, hits = 0;
  for (let t = 0; t < trials; t++) {
    let step = 0, gauge = 0, week = 0, i = 0, first = null, n = 0, miss = 0, learnedAt = null, upAt = null;
    const addWeek = (extra) => { // 1週ぶん: 練習 + 成果
      const trait = extra > 0 || (hash4(9, t, week, 2) >>> 0) % 1000 < share * 1000;
      let add = 0;
      if (trait) {
        add = GAUGE_PRACTICE + extra;
        if (spark) {
          drills++;
          if (sparkHit(t + 1, ++n)) { add *= C.SPARK.mult; hits++; miss = 0; }
          else { add = 0; maxMiss = Math.max(maxMiss, ++miss); }
        }
      }
      gauge = Math.min(targets[step], gauge + add + GAUGE_FRUIT * pick(t, i++));
      week++;
      if (gauge >= targets[step]) {
        step++; gauge = 0; first ??= week;
        if (step === LEARN_MAX) learnedAt = week;
        if (step === LEARN_MAX + 1) upAt = week;
      }
    };
    // 1年: キャンプ3週（特性重点） + 38節
    for (let y = 0; step < targets.length && y < 60; y++) {
      for (let w = 0; w < CAMP_WEEKS && step < targets.length; w++) addWeek(CAMP_TRAIT_GAUGE);
      for (let w = 0; w < ROUNDS && step < targets.length; w++) addWeek(0);
    }
    years.push(learnedAt / (ROUNDS + CAMP_WEEKS)); firstWeeks.push(first);
    allYears.push(week / (ROUNDS + CAMP_WEEKS)); firstUps.push((upAt - learnedAt) / (ROUNDS + CAMP_WEEKS));
  }
  years.sort((a, b) => a - b); allYears.sort((a, b) => a - b);
  const q = (a, p) => a[Math.floor(p * (a.length - 1))];
  console.log(`定数: ゲージ満タン ${GAUGE_MAX} / 練習 +${GAUGE_PRACTICE}/週 / 成果 +${GAUGE_FRUIT}/回 / キャンプ特性 +${CAMP_TRAIT_GAUGE}/週 / 上限 ${LEARN_MAX}`);
  console.log(`1週あたりの成果 平均 ${mean(pool).toFixed(2)}（${rows.length}シーズン ${pool.length}週）`);
  if (spark) console.log(`ひらめき: ${(drills / hits).toFixed(2)}回に1回 / 無発生の最長 ${maxMiss}週（特性を練習した週で数える）`);
  console.log(`1つ目の習得: 平均 ${mean(firstWeeks).toFixed(1)} 週`);
  console.log(`3つ揃うまで（特性練習を続けた最速）: 平均 ${mean(years).toFixed(2)} 年 / 中央 ${q(years, 0.5).toFixed(2)} / 10%点 ${q(years, 0.1).toFixed(2)} / 90%点 ${q(years, 0.9).toFixed(2)}（1年=キャンプ${CAMP_WEEKS}週+${ROUNDS}節）`);
  console.log(`3つ揃ってから最初の Lv2 まで: 平均 ${mean(firstUps).toFixed(2)} 年`);
  console.log(`全部 Lv3 まで（満タン ${C.LV_GAUGE.join(' / ')}）: 平均 ${mean(allYears).toFixed(2)} 年（18歳入団で約${Math.round(18 + mean(allYears))}歳）/ 10%点 ${q(allYears, 0.1).toFixed(2)} / 90%点 ${q(allYears, 0.9).toFixed(2)}`);
} else console.log('collect か model');
