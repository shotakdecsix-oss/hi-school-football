// 指示系の吹き出し（STAY_BACK など）が、指示ありの選手 1 人あたり 1 試合に何回出るかを測る。node tools/instrcue.js [試合数=20]
// 使い方: 各試合で自校の 1 人（スロット）に指示を 1 つ入れ、キュー（CUE.INSTR）の回数を数える。digest はキューのオン/オフで同じことも確認する。
import { createMatch, stepMatch, digestMatch } from '../engine/match.js';
import { enableCues, drainCues, CUE, INSTRC } from '../engine/cue.js';
import { sampleInput } from '../engine/sample.js';
import { FORMATIONS } from '../data/formations.js';
const N = +process.argv[2] || 20, OPT = { home: '4-4-2', away: '4-3-3', abilHome: 11, abilAway: 9 };
const CASES = [['SHOOT', { shoot: 1 }, INSTRC.SHOOT], ['STAY_FWD', { stay: 1 }, INSTRC.STAY_FWD], ['STAY_BACK', { stay: -1 }, INSTRC.STAY_BACK], ['FREE', { free: 1 }, INSTRC.FREE], ['KEEP', { free: -1 }, INSTRC.KEEP], ['MARK', { mark: 5 }, INSTRC.MARK]];
const slots = [5, 10], CHK = process.argv[3] === 'check'; // check: キューなしの試合も回して digest を比べる（遅い）
console.log('役割:', slots.map((s) => s + '=' + FORMATIONS[OPT.home][s][2]).join(' '), '／ 1人・1試合あたりの回数（平均）');
let bad = 0;
for (const [name, instr, code] of CASES) {
  const row = [];
  for (const s of slots) {
    let tot = 0;
    for (let seed = 1; seed <= N; seed++) {
      const inp = sampleInput(seed, OPT); inp.teams[0].players[s].instr = instr;
      const a = CHK ? createMatch(inp) : null, b = createMatch(JSON.parse(JSON.stringify(inp))); enableCues(b);
      if (a) while (stepMatch(a)); while (stepMatch(b)) for (const e of drainCues(b)) if (e[1] === CUE.INSTR && e[4] === code && e[3] === s) tot++;
      if (a && digestMatch(a) !== digestMatch(b)) bad++;
    }
    row.push((tot / N).toFixed(2));
  }
  console.log(name.padEnd(10), row.join('  '));
}
console.log('digest 不一致:', bad);
