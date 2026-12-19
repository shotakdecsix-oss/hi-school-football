// 他校の選手の生成（opponentPlayer と同じ式）の学年別ランク分布を、自校の年度末の分布（growthbalance の出力）と並べる。
// 使い方: node tools/oppdist.mjs 出力ディレクトリ [OFFSET=グラフ] （環境変数 OFF_G1/OFF_G2/OFF_G3 = 学年ごとの下げ幅の補正を試す）
import fs from 'node:fs';
import { generateYouthAbility } from '../sim/youthAbility.js';
import { highSchoolRank } from '../sim/playerPresentation.js';
import { roleAbilityKeys } from '../sim/players.js';
import { AB } from '../engine/abil.js';
import { ENTRY_DROP } from '../sim/startConditions.js';
const ROLES = ['GK','CB','CB','LB','RB','DM','CM','CM','AM','LW','RW','FW'], RK = 'SABCDEFG', N = 400;
const dir = process.argv[2], off = [0, +(process.env.OFF_G1 ?? 0), +(process.env.OFF_G2 ?? 0), +(process.env.OFF_G3 ?? 0)];
const own = {};
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
  const r = JSON.parse(fs.readFileSync(`${dir}/${f}`)); (own[r.level] ??= []).push(r);
}
const idx = c => RK.split('').reduce((s, k) => s + c[k] * (7 - RK.indexOf(k)), 0) / 12; // 8段階の平均（G=0 … S=7）
for (const level of ['weak', 'standard', 'strong']) {
  console.log(`## ${level}`);
  for (const g of [1, 2, 3]) {
    const o = Object.fromEntries(RK.split('').map(k => [k, 0]));
    for (let n = 0; n < N; n++) for (let j = 0; j < 12; j++) {
      const role = ROLES[j], keys = roleAbilityKeys(role);
      const y = generateYouthAbility(7, `o${g}_${n}_${j}`, role, g, keys, level, ENTRY_DROP + off[g], true);
      o[highSchoolRank(keys.reduce((s, k) => s + y.ab[AB[k]], 0) / keys.length)]++;
    }
    for (const k of RK) o[k] /= N;
    const m = Object.fromEntries(RK.split('').map(k => [k, 0])); let c = 0;
    for (const r of own[level] ?? []) for (const y of r.yearsOut) if (y.year >= 4 && y.gradeRank?.[g]) { c++; for (const k of RK) m[k] += y.gradeRank[g][k]; }
    for (const k of RK) m[k] /= c || 1;
    console.log(`${g}年 他校 ${RK.split('').map(k => k + o[k].toFixed(1)).join(' ')} 指数${idx(o).toFixed(2)}`);
    console.log(`${g}年 自校 ${RK.split('').map(k => k + m[k].toFixed(1)).join(' ')} 指数${idx(m).toFixed(2)}`);
  }
}
