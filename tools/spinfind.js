// E3-c の確認用: 回転のあるキック（特性「カーブ」・利き足あり）を探し、曲がる向きが回転の向きと合うかを本当の軌跡で確かめる。
// 使い方: node tools/spinfind.js [右=R|左=L] [試合数=6] [種の開始=100000] [--json 場面.json]  攻め側全員に特性と利き足を付けた試合を走らせ、種類（FK・CK・クロス）ごとに数える。
import { writeFileSync } from 'node:fs';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { F_B, BALL_R, I, SP, TICK_HZ } from '../engine/consts.js';
const args = process.argv.slice(2), ji = args.indexOf('--json'), jf = ji >= 0 ? args.splice(ji, 2)[1] : '';
const foot = (args[0] || 'R') === 'L' ? -1 : 1, n = +(args[1] || 6), s0 = +(args[2] || 100000);
const NAME = ['', 'スロー', 'GK', 'CK', 'FK', '直接FK', 'PK'];
const out = []; let agree = 0, tot = 0;
for (let k = 0; k < n; k++) {
  const seed = s0 + k, inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2' });
  for (const t of inp.teams) for (const p of t.players) { p.foot = foot; p.weak = 0.5; p.traits = (p.traits || []).filter(x => x !== 'curve').slice(0, 3).concat(['curve']); }
  const m = createMatch(inp); let cur = null, setp = 0;
  const close = () => { if (cur && cur.n >= 8) { const dev = cur.maxdev, ok = Math.sign(dev) === Math.sign(cur.ws); tot++; if (ok) agree++; out.push({ seed, tick: cur.t0, sec: +(cur.t0 / TICK_HZ).toFixed(1), kind: NAME[cur.setp] || 'ほか', ws: Math.round(cur.ws), dev: +dev.toFixed(2), x0: +cur.x0.toFixed(1), y0: +cur.y0.toFixed(1), ok }); } cur = null; };
  let prevSp = 0;
  while (stepMatch(m)) {
    const sp = m.N[I.SETP]; if (sp !== SP.NONE) setp = sp;
    const ws = m.F[F_B + 8], z = m.F[F_B + 2], x = m.F[F_B], y = m.F[F_B + 1];
    if (Math.abs(ws) > 20 && z > BALL_R + 0.02) {
      if (!cur) cur = { t0: m.t, ws, setp, x0: x, y0: y, n: 0, maxdev: 0, vx: m.F[F_B + 3], vy: m.F[F_B + 4] };
      else if (cur.n === 3) { cur.vx = x - cur.px; cur.vy = y - cur.py; } // 蹴った直後の向き（弦ではなく初速の向きからのずれを測る）
      cur.px = x; cur.py = y; cur.n++;
      const vh = Math.hypot(cur.vx, cur.vy) || 1, dx = x - cur.x0, dy = y - cur.y0, dev = (cur.vx * dy - cur.vy * dx) / vh; // + = 初速の向きの左へずれた
      if (Math.abs(dev) > Math.abs(cur.maxdev)) cur.maxdev = dev;
      cur.ws = ws;
    } else close();
    prevSp = sp;
  }
}
const sum = {}; for (const o of out) { const key = o.kind; (sum[key] ||= []).push(o); }
console.log(`利き足=${foot > 0 ? '右' : '左'} 試合${n} 回転のある飛行 ${out.length} 本  曲がる向きと回転の向きが一致 ${agree}/${tot}`);
for (const [kd, l] of Object.entries(sum)) console.log(' ', kd, l.length, '本  左へ曲がる', l.filter(o => o.dev > 0).length, ' 右へ', l.filter(o => o.dev < 0).length, ' ws 平均', Math.round(l.reduce((a, o) => a + o.ws, 0) / l.length));
const ex = out.filter(o => o.kind === '直接FK' && Math.abs(o.dev) > 0.8).slice(0, 4); console.log('例（直接FK）', JSON.stringify(ex));
if (jf) writeFileSync(jf, JSON.stringify(out, null, 1));
