// 役割の選択（docs/設計/役割の選択.md）の確認ツール。
//   node tools/role.js list            全陣形・全スロット・全役割の領域の中心のずれ（升に当てはめた結果と、差分で動かした理想の中心）を一覧にする。標準の役割は元の表と完全一致であること・クラスが陣形と一致することも検査する
//   node tools/role.js digest [試合数]  roles を省略／空／全部標準で指定したとき、試合のチェック値が従来と一致するか（既定 3 試合×全陣形の先頭）
//   node tools/role.js N "4-4-2:5=WG"   チーム0 だけ指定の役割（"4-4-2:5=WG,8=WG"。陣形はここで決める）にして、チーム1 は標準。能力は両チーム同じ（全能力10）。N 試合
//     出力（チーム0 対 チーム1）: 勝ち点率・得点・シュート・パス成功率・その枠の選手の平均位置（攻める向きの奥行 x と |横| y。チーム1 の同じ枠が対照）・攻撃中の最前線
//   node tools/role.js N "shape:2back:3=SB"  配置（tools/shapeset.js の名前か陣形の名前＝その陣形の位置）のチーム0 だけ役割を付ける（B2′。番号は配置の順番）。チーム1 は同じ配置で役割なし
//     環境変数 ROLEZ=1: 配置の役割に合わせて表もずらす（層3 L3-1 の shapeRoleZones）。出力の「攻撃中の枠 x」はその枠の自チーム保持中の平均奥行
//   node tools/role.js N shapepairs    配置でクラスが変わる役割の変更（B2′）の組を1つずつ測る
//   node tools/role.js N pairs         SHO の8組を、標準→選べる側の向きと逆の向きで1つずつ（16通り）測る
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const PAIRS = [ // SHO の8組（設計書 §2.4）: [名前, 指定]
  ['SB→WB', '4-4-2:1=WB'], ['WB→SB', '3-5-2:4=SB'],
  ['DM→CM', '4-3-3:6=CM'], ['CM→DM', '4-4-2:6=DM'],
  ['CM→AM', '4-1-4-1:7=AM'], ['AM→CM', '4-3-1-2:8=CM'],
  ['WB→SMF', '3-5-2:4=SMF'], ['SMF→WB', '4-4-2:5=WB'],
  ['SMF→WG', '4-4-2:5=WG'], ['WG→SMF', '4-3-3:8=SMF'],
  ['WG→SS', '4-3-3:8=SS'], ['SS→WG', '3-4-2-1:8=WG'],
  ['SS→CF', '4-4-1-1:9=CF'], ['CF→SS', '4-4-2:9=SS'],
  ['SS→AM', '4-4-1-1:9=AM'], ['AM→SS', '4-2-3-1:8=SS'],
];
const SHAPE_PAIRS = [ // B2′: 配置でクラスが変わる役割の変更（同じクラスの SB→WB・SMF→WG・AM→SS は動きが変わらない）
  ['SB→SMF', 'shape:4-4-2:1=SMF'], ['SMF→SB', 'shape:4-4-2:5=SB'], ['SMF→SS', 'shape:4-4-2:5=SS'],
  ['CM→DM', 'shape:4-4-2:6=DM'], ['CM→AM', 'shape:4-4-2:6=AM'], ['CF→AM', 'shape:4-4-2:9=AM'],
  ['自SMF→SB', 'shape:2back:3=SB'], ['自SB→WG', 'shape:sweeper:4=WG'], ['自DM→CF', 'shape:3-3-1-3:5=CF'],
];
const parseSpec = (spec) => {
  let sh = null; if (spec.startsWith('shape:')) { const p = spec.split(':'); sh = p[1]; spec = '4-4-2:' + p.slice(2).join(':'); }
  const [f, rest] = spec.split(':'); const roles = {}; for (const a of rest.split(',')) { const [s, r] = a.split('='); roles[s] = r; } return { f, roles, sh };
};

if (isMainThread) {
  const arg = process.argv[2] || 'list';
  if (arg === 'list') await listMode();
  else if (arg === 'digest') await digestMode(+(process.argv[3] || 3));
  else await measure(+arg, process.argv[3] || 'pairs', +(process.argv[4] || 9000));
} else {
  const { createMatch, stepMatch } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { I, ST, ST_N, dirOf, EV } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { SHAPESET } = await import(new URL('./shapeset.js', import.meta.url).href);
  const { formationShape } = await import(new URL('../data/shape.js', import.meta.url).href);
  const { shapeRoleZones } = await import(new URL('../engine/zones.js', import.meta.url).href);
  parentPort.on('message', ({ id, seed, f, roles, sh }) => {
    const inp = sampleInput(seed, { home: f, away: f, abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
    for (const k of [0, 1]) for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => 10);
    if (sh) for (const k of [0, 1]) inp.teams[k].shape = (SHAPESET[sh] || formationShape(sh)).map((p) => p.slice()); // 配置（両チーム同じ。役割はチーム0 だけ）
    inp.teams[0].roles = roles;
    if (sh && process.env.ROLEZ === '1') inp.teams[0].zones = shapeRoleZones(inp.teams[0].shape, undefined, roles);
    const m = createMatch(inp); const { N } = m;
    const slots = Object.keys(roles).map(Number);
    const px = [0, 0], py = [0, 0], n = [0, 0], ax = [0, 0]; let fx = [0, 0], fn = [0, 0];
    while (stepMatch(m)) {
      for (let k = 0; k < 2; k++) { // 指定した枠の平均位置（攻める向きの奥行・|横|）。チーム1 の同じ枠が対照
        const dir = dirOf(N, k); let sx = 0, sy = 0;
        for (const s of slots) { sx += m.px[k * 11 + s] * dir; sy += Math.abs(m.py[k * 11 + s]); }
        px[k] += sx / slots.length; py[k] += sy / slots.length; n[k]++;
        if (N[I.OWN] >= 0 && m.team[N[I.OWN]] === k) { ax[k] += sx / slots.length; let mx = -1e9; for (let s = 1; s < 11; s++) { const x = m.px[k * 11 + s] * dir; if (x > mx) mx = x; } fx[k] += mx; fn[k]++; }
      }
    }
    const gl = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) gl[e[2]]++;
    const st = (k, q) => N[I.ST + k * ST_N + q];
    parentPort.postMessage({ id, r: [gl[0], gl[1], N[I.SHOTS], N[I.SHOTS + 1], st(0, ST.PASS), st(1, ST.PASS), st(0, ST.PASSOK), st(1, ST.PASSOK), px[0] / n[0], px[1] / n[1], py[0] / n[0], py[1] / n[1], fn[0] ? fx[0] / fn[0] : 0, fn[1] ? fx[1] / fn[1] : 0, fn[0] ? ax[0] / fn[0] : 0, fn[1] ? ax[1] / fn[1] : 0] });
  });
}

async function measure(N, which, s0) {
  const cases = which === 'pairs' ? PAIRS : which === 'shapepairs' ? SHAPE_PAIRS : [[which, which]];
  const jobs = []; let id = 0;
  for (const [, spec] of cases) { const { f, roles, sh } = parseSpec(spec); for (let i = 0; i < N; i++) jobs.push({ id: id++, seed: s0 + i, f, roles, sh, spec }); }
  const res = new Map(); let next = 0, alive = 2;
  await new Promise((resolve) => {
    const ws = [0, 1].map(() => new Worker(new URL(import.meta.url)));
    for (const w of ws) { const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); if (--alive === 0) resolve(); } }; w.on('message', ({ id: i, r }) => { res.set(i, r); give(); }); give(); }
  });
  for (const [name, spec] of cases) {
    const rs = jobs.filter((j) => j.spec === spec).map((j) => res.get(j.id)), n = rs.length;
    const sum = (q) => rs.reduce((a, r) => a + r[q], 0), f = (q, d = 1) => (sum(q) / n).toFixed(d);
    const W = rs.filter((r) => r[0] > r[1]).length, D = rs.filter((r) => r[0] === r[1]).length, L = n - W - D;
    const mean = (sum(0) - sum(1)) / n, sd = Math.sqrt(rs.reduce((a, r) => a + (r[0] - r[1] - mean) ** 2, 0) / (n - 1)) / Math.sqrt(n);
    console.log(name.padEnd(8) + spec.padEnd(18) + ' n=' + n + ' 勝' + W + ' 分' + D + ' 負' + L + ' 勝ち点率 ' + (100 * (3 * W + D) / (3 * n)).toFixed(1) + '%  得点 ' + f(0, 2) + '-' + f(1, 2) + '(差 ' + mean.toFixed(2) + '±' + sd.toFixed(2) + ')  シュート ' + f(2) + '-' + f(3) + '  パス成功 ' + (100 * sum(6) / sum(4)).toFixed(1) + '-' + (100 * sum(7) / sum(5)).toFixed(1) + '%  枠の平均位置 x ' + f(8) + '/' + f(9) + ' |y| ' + f(10) + '/' + f(11) + '  攻撃中の前線 ' + f(12) + '/' + f(13) + '  攻撃中の枠 x ' + f(14) + '/' + f(15));
  }
}

async function digestMode(n) {
  const { createMatch, run, digestMatch } = await import('../engine/match.js');
  const { sampleInput } = await import('../engine/sample.js');
  const { STD_ROLES } = await import('../data/roles.js');
  let bad = 0, cnt = 0;
  for (const f of Object.keys(STD_ROLES)) for (let sd = 1; sd <= n; sd++) {
    const dg = (roles) => { const inp = sampleInput(sd, { home: f, away: f }); if (roles !== null) { inp.teams[0].roles = roles; inp.teams[1].roles = roles; } const m = createMatch(inp); run(m, 4000); return digestMatch(m); };
    const std = {}; STD_ROLES[f].forEach((r, i) => { std[i + 1] = r; });
    const a = dg(null), b = dg({}), c = dg(std);
    cnt++; if (a !== b || a !== c) { bad++; console.log('不一致', f, sd, a, b, c); }
  }
  console.log('digest 検査: ' + cnt + ' 試合（省略・空・全部標準）で ' + (bad ? bad + ' 件が不一致' : 'すべて一致'));
  process.exitCode = bad ? 1 : 0;
}

async function listMode() {
  const { FORMATIONS, ROLE } = await import('../data/formations.js');
  const { ZONES } = await import('../data/zones.js');
  const { STD_ROLES, ROLE_CLS, roleOptions, roleShift, slotKind, formWithRoles } = await import('../data/roles.js');
  const { roleZones, buildZones, ZC } = await import('../engine/zones.js');
  let bad = 0;
  // ①標準の役割: クラスが陣形と一致（3バックの WB は W のまま）・roleZones は変更なし（null）・formWithRoles は元の配列そのもの
  for (const f of Object.keys(STD_ROLES)) {
    for (let s = 1; s <= 10; s++) {
      const std = STD_ROLES[f][s - 1], cls = ROLE[ROLE_CLS[std]], fc = FORMATIONS[f][s][2];
      const legacyWB = std === 'WB' && fc === ROLE.W; // 3バックの既存の WB は W
      if (cls !== fc && !legacyWB) { bad++; console.log('クラスの不一致', f, s, std, cls, fc); }
    }
    const all = {}; STD_ROLES[f].forEach((r, i) => { all[i + 1] = r; });
    if (roleZones(f, null, all) !== null || roleZones(f, null, {}) !== null || formWithRoles(f, all) !== FORMATIONS[f]) { bad++; console.log('標準の指定で変化', f); }
  }
  // ②全役割: 領域の中心のずれ（理想＝標準の中心＋差分と、升に当てはめた結果の差。奥行・横。m）と、動いた量
  const HL = 52.5, HW = 34;
  console.log('陣形・スロット（標準→選んだ役割）: 動かした量（攻撃/守備の奥行 m・横の倍率）／ 升に当てはめた中心のずれ（理想との差。奥行・横 m。攻撃・守備の3局面の最大）');
  const worst = { f: 0, g: 0 }; let nRoles = 0, sumF = 0, sumG = 0, nReg = 0;
  for (const f of Object.keys(STD_ROLES)) {
    for (let s = 1; s <= 10; s++) {
      const opts = roleOptions(f, s), std = STD_ROLES[f][s - 1];
      if (slotKind(f, s) === 'fixed') continue;
      const z0 = buildZones(f), parts = [];
      for (const r of opts) {
        if (r === std) continue;
        const sh = roleShift(f, s, r), tab = roleZones(f, null, { [s]: r }), z1 = buildZones(f, tab);
        let mf = 0, mg = 0;
        for (let side = 0; side < 2; side++) for (let q = 0; q < 3; q++) { // 理想: 標準の中心＋差分（奥行は範囲の幅を保って ±HL に収める）・横は倍率
          const o = ((side * 3 + q) * 10 + (s - 1)) * ZC, d0 = sh.dd[side], dd = Math.max(-HL - z0[o + 2], Math.min(HL - z0[o + 3], d0)), idF = z0[o] + dd, idG = Math.max(-HW, Math.min(HW, z0[o + 1] * sh.lf));
          const ef = Math.abs(z1[o] - idF), eg = Math.abs(z1[o + 1] - idG);
          mf = Math.max(mf, ef); mg = Math.max(mg, eg); sumF += ef; sumG += eg; nReg++;
        }
        worst.f = Math.max(worst.f, mf); worst.g = Math.max(worst.g, mg); nRoles++;
        parts.push(r + '(' + (sh.dd[0] >= 0 ? '+' : '') + sh.dd[0] + '/' + (sh.dd[1] >= 0 ? '+' : '') + sh.dd[1] + 'm' + (sh.lf !== 1 ? ' 横×' + sh.lf.toFixed(2) : '') + ') ずれ ' + mf.toFixed(1) + '・' + mg.toFixed(1));
      }
      console.log(f.padEnd(8) + ' ' + String(s).padStart(2) + ' ' + std.padEnd(3) + '→ ' + parts.join(' ／ '));
    }
  }
  console.log('\n役割の変更 ' + nRoles + ' 通り・領域 ' + nReg + ' 個。中心のずれ: 奥行 最大 ' + worst.f.toFixed(1) + 'm（平均 ' + (sumF / nReg).toFixed(1) + '）・横 最大 ' + worst.g.toFixed(1) + 'm（平均 ' + (sumG / nReg).toFixed(1) + '）');
  console.log(bad ? '検査: ' + bad + ' 件の不一致' : '検査: 標準の役割はクラス・表・陣形とも元と完全一致');
  process.exitCode = bad ? 1 : 0;
}
