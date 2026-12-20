// 生成だけの高速確認: 学年×ランクの「入部直後（学年別）」の1学年12人あたりの期待人数。
// 使い方: node tools/genrank.mjs [標準:50 のような格(0-100)=50] [pool|general=general] [試行=3000]
import { generateYouthAbility, YOUTH_SOFT } from '../sim/youthAbility.js';
import { highSchoolRank } from '../sim/playerPresentation.js';
import { roleAbilityKeys } from '../sim/players.js';
import { AB } from '../engine/abil.js';
const ROLES = ['GK','CB','CB','LB','RB','DM','CM','CM','AM','LW','RW','FW'];
const TIERS = { 0: [28,86,98,99.8], 50: [12,65,95,99.5], 100: [3,22,83,98.5] };
YOUTH_SOFT.pivot = +(process.env.PIVOT ?? 200); YOUTH_SOFT.slope = +(process.env.SLOPE ?? 1);
const DROP = +(process.env.DROP ?? 0), std = +(process.argv[2] ?? 50), kind = process.argv[3] ?? 'general', N = +(process.argv[4] ?? 3000);
const x = Math.min(100, std + (kind === 'pool' ? 25 : 0));
const [a, b, w] = x <= 50 ? [TIERS[0], TIERS[50], x / 50] : [TIERS[50], TIERS[100], (x - 50) / 50];
const thr = a.map((v, i) => v + (b[i] - v) * w), shift = 38 * Math.max(0, 1 - x / 50) + DROP;
const RK = 'SABCDEFG';
const out = { 1: {}, 3: {} };
for (const g of [1, 3]) for (const r of RK) out[g][r] = 0;
for (const g of [1, 3]) for (let n = 0; n < N; n++) for (let j = 0; j < 12; j++) {
  const role = ROLES[j], id = `g${g}_${n}_${j}`, keys = roleAbilityKeys(role);
  const y = generateYouthAbility(7, id, role, g, keys, thr, shift, true);
  out[g][highSchoolRank(keys.reduce((s, k) => s + y.ab[AB[k]], 0) / keys.length)]++;
}
console.log(`格${std} ${kind}  1年入部 / 3年（同じ生成式の3年版＝参考）  12人あたり`);
for (const r of RK) console.log(r, (out[1][r] / N).toFixed(2), (out[3][r] / N).toFixed(2));
let c = 0; const cum = RK.split('').map(r => (c += out[1][r] / N).toFixed(2)); console.log('1年 累積(S..G)', cum.join(' '));
let m=0,tot=0; for(const r of RK){} 
