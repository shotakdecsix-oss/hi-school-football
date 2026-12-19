// 【f1real】実能力を f1 で上げたら、代表選手と試合はどう変わるか（測定のみ。engine/・data/・sim/・ui/ は変えない）。
//   node tools/f1real.mjs roster            … 1. 日本代表189・対戦国の総合と個別能力の前後（表）
//   node tools/f1real.mjs physics           … 2. 能力→最高速度・加速などの表（内部値 100〜200 の前後）
//   node tools/f1real.mjs match N [seed0]   … 3. 試合（現状 vs f1。日本最強先発 vs カナダ・ベルギー・ブラジル・弱い国／標準 vs 標準）
//   node tools/f1real.mjs calib N base [seed0] [C]  … 3. 一律の能力差 d=1,3,5 の勝ち点率。base=両チームの水準（表示値。10 なら tools/calib.js と同じ）。C=AB_C への追加倍率
//   環境変数 CONDS="jpn-can,std" で条件を絞る。種は調整用 1〜99999（確認用 100000〜は区切りだけ）。
// f1（内部値 ×10 の整数。表示値＝内部値÷10）: x≤10 は x、10<x≤15 は 10+1.6(x−10)、x>15 は 18+0.4(x−15)（最大20）。÷10 して変換して ×10、丸め、最大 200。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
const R = (p) => import(new URL('../' + p, import.meta.url).href);

export const f1 = (x) => (x <= 10 ? x : x <= 15 ? 10 + 1.6 * (x - 10) : Math.min(20, 18 + 0.4 * (x - 15)));
export const f1Int = (v) => Math.min(200, Math.round(f1(v / 10) * 10)); // 内部値 → 内部値（10 以下は変わらない。GK 専用の 20 などもそのまま）
export const mapAb = (ab, on) => (on ? ab.map(f1Int) : ab.slice());

const fx = (x, n = 2) => (Number.isFinite(x) ? x.toFixed(n) : '-');
const row = (c) => '| ' + c.join(' | ') + ' |';
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ───────── 人の入力（現状 / f1）─────────
async function lib() {
  const P = await R('sim/players.js'), A = await R('engine/abil.js');
  const { WC_CARDS, ALL_CARDS, cardToPlayer, personKey } = await R('sim/national/cards.js');
  const { NATION_SQUADS } = await R('data/nationSquads.js');
  const { NATION_SQUAD_NAMES } = await R('data/nationSquadNames.js');
  const { NATIONS } = await R('data/nations.js');
  return { P, A, WC_CARDS, ALL_CARDS, cardToPlayer, personKey, NATION_SQUADS, NATION_SQUAD_NAMES, NATIONS };
}
const overallOf = (L, ab, pos) => L.P.roleAbilityAverage(ab, pos) / 10; // 表示値
function squadPlayers(L, nat) { // data/nationSquads.js → 名簿の選手（サクセスの選手と同じ形）
  const names = L.NATION_SQUAD_NAMES[nat] ?? {};
  return L.NATION_SQUADS[nat].map(([no, pos, apt, ab, h, foot], i) => ({
    id: `${nat}-${no}`, name: [names[no] ?? `${nat}${no}`, ''], pers: { inj: 50 },
    play: { no, mainPosition: pos, pos: Object.fromEntries(L.P.POSITIONS.map((p, k) => [p, apt[k]])), ab: ab.slice(), traits: [],
      cond: { form: 0, fatigue: 0, morale: 50, injury: null }, body: { h: h || 180, w: 72, foot: foot === 'left' ? 'left' : 'right', weak: 5 }, season: { apps: 0, min: 0, g: 0, a: 0 } },
  }));
}
function withF1(players, on) { return on ? players.map((p) => ({ ...p, play: { ...p.play, ab: mapAb(p.play.ab, true) } })) : players; }

// ───────── 1. 代表選手の前後 ─────────
async function roster() {
  const L = await lib(), { AB } = L.A;
  const names = Object.keys(AB);
  const cards = L.ALL_CARDS.map((c) => L.cardToPlayer(c));
  const out = [];
  const stat = (arr) => { const s = [...arr].sort((a, b) => a - b); return { min: s[0], mean: mean(s), max: s[s.length - 1], p50: s[Math.floor(s.length / 2)] }; };
  // 総合
  const ov0 = cards.map((p) => overallOf(L, p.play.ab, p.play.mainPosition)), ov1 = cards.map((p) => overallOf(L, mapAb(p.play.ab, true), p.play.mainPosition));
  const a0 = stat(ov0), a1 = stat(ov1);
  out.push(`### 日本代表${cards.length}人の総合（主ポジの主要能力の平均。表示値）`, table(['', '最小', '中央', '平均', '最大'], [['現状', fx(a0.min), fx(a0.p50), fx(a0.mean), fx(a0.max)], ['f1', fx(a1.min), fx(a1.p50), fx(a1.mean), fx(a1.max)]]));
  // 個別能力の分布（外野は 0〜26 の27個、GK は GK専用 5 個も数える）
  const vals = (on) => cards.flatMap((p) => { const ab = mapAb(p.play.ab, on), gk = p.play.mainPosition === 'GK'; return ab.filter((_, k) => k <= 26 || gk).map((v) => v / 10); });
  const v0 = vals(false), v1 = vals(true);
  const share = (v, t) => (100 * v.filter((x) => x > t).length / v.length).toFixed(1) + '%';
  out.push('', `### 個別能力の分布（外野27個＋GKはGK専用5個。n=${v0.length}）`, table(['', '>14', '>15', '>16', '>17', '>18', '最大'], [
    ['現状', ...[14, 15, 16, 17, 18].map((t) => share(v0, t)), fx(Math.max(...v0), 1)], ['f1', ...[14, 15, 16, 17, 18].map((t) => share(v1, t)), fx(Math.max(...v1), 1)]]));
  // 代表選手
  const pick = (name, wc) => L.ALL_CARDS.find((c) => c.name.replace(/\s+/g, '') === name && c.wc === wc);
  const WHO = [['中田英寿', 2002], ['中村俊輔', 2006], ['本田圭佑', 2010], ['遠藤保仁', 2010], ['川口能活', 2002], ['長谷部誠', 2010], ['岡崎慎司', 2010]];
  for (const [n, y] of WHO) {
    const c = pick(n, y); if (!c) { out.push(`\n(${n}${y}: カードが見つからない)`); continue; }
    const p = L.cardToPlayer(c), pos = p.play.mainPosition, ab0 = p.play.ab, ab1 = mapAb(ab0, true), gk = pos === 'GK';
    const rows = names.filter((k) => AB[k] <= 26 || gk).map((k) => [k, fx(ab0[AB[k]] / 10, 1), fx(ab1[AB[k]] / 10, 1)]);
    // 横に並べる（4列ずつ）
    const lines = []; for (let i = 0; i < rows.length; i += 9) lines.push(rows.slice(i, i + 9));
    out.push('', `#### ${n} ${y}（${pos}）総合 ${fx(overallOf(L, ab0, pos))} → ${fx(overallOf(L, ab1, pos))}`,
      table(['能力', ...lines[0].map((r) => r[0])], [['現状', ...lines[0].map((r) => r[1])], ['f1', ...lines[0].map((r) => r[2])]]),
      ...lines.slice(1).map((l) => '\n' + table(['能力', ...l.map((r) => r[0])], [['現状', ...l.map((r) => r[1])], ['f1', ...l.map((r) => r[2])]])));
  }
  // 大会ごとの総合帯（Tier の定義は repo に無いので、総合の高い順の5区分を併記）
  const byWc = {}; for (let i = 0; i < cards.length; i++) (byWc[L.ALL_CARDS[i].wc] ??= []).push(i);
  out.push('', '### 大会ごとの総合（平均／最大。現状→f1）', table(['大会', '人数', '平均', '最大'], Object.entries(byWc).map(([y, ix]) => [y, ix.length,
    `${fx(mean(ix.map((i) => ov0[i])))}→${fx(mean(ix.map((i) => ov1[i])))}`, `${fx(Math.max(...ix.map((i) => ov0[i])))}→${fx(Math.max(...ix.map((i) => ov1[i])))}`])));
  const order = ov0.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]), q = Math.ceil(order.length / 5);
  out.push('', '### 総合の高い順に5区分（Tier1〜5 の代わり。区分は現状の総合順で固定）', table(['区分', '人数', '現状 最小〜最大', 'f1 最小〜最大'],
    [0, 1, 2, 3, 4].map((t) => { const ix = order.slice(t * q, (t + 1) * q); const a = ix.map((i) => ov0[i]), b = ix.map((i) => ov1[i]); return [`T${t + 1}相当`, ix.length, `${fx(Math.min(...a))}〜${fx(Math.max(...a))}`, `${fx(Math.min(...b))}〜${fx(Math.max(...b))}`]; })));
  // 対戦国
  const strong = [['bra', 'ブラジル'], ['fra', 'フランス'], ['esp', 'スペイン'], ['arg', 'アルゼンチン'], ['eng', 'イングランド'], ['bel', 'ベルギー'], ['col', 'コロンビア'], ['can', 'カナダ']];
  const nrows = [];
  for (const [id, jp] of strong) {
    const pl = squadPlayers(L, id), ov = (on) => pl.map((p) => [overallOf(L, mapAb(p.play.ab, on), p.play.mainPosition), p]);
    const o0 = ov(false), o1 = ov(true), top = (o) => [...o].sort((a, b) => b[0] - a[0]);
    const xi = (o) => { const s = top(o), gk = s.find((x) => x[1].play.mainPosition === 'GK'), f = s.filter((x) => x[1].play.mainPosition !== 'GK').slice(0, 10); return mean([gk, ...f].map((x) => x[0])); };
    const best = top(o0).slice(0, 2).map(([v, p]) => { const w = o1.find((x) => x[1] === p)[0]; return `${p.name[0]} ${fx(v)}→${fx(w)}`; }).join('／');
    nrows.push([jp, fx(xi(o0)), fx(xi(o1)), best]);
  }
  out.push('', '### 対戦国の先発11（GK1＋上位外野10）の総合平均と上位2人', table(['国', '現状', 'f1', '上位2人（現状→f1）'], nrows));
  const jpXI = (on) => { const s = cards.map((p, i) => [(on ? ov1 : ov0)[i], p]).sort((a, b) => b[0] - a[0]), gk = s.find((x) => x[1].play.mainPosition === 'GK'); return mean([gk, ...s.filter((x) => x[1].play.mainPosition !== 'GK').slice(0, 10)].map((x) => x[0])); };
  out.push('', `(参考) 日本189の上位11（GK1＋10）の総合平均: 現状 ${fx(jpXI(false))} → f1 ${fx(jpXI(true))}`);
  console.log(out.join('\n'));
}

// ───────── 2. 物理への効き ─────────
async function physics() {
  const L = await lib(), { AB, effVec, AB_GA, AB_C, GK_ANCHOR } = L.A;
  const G = await R('engine/geom.js'), S = await R('engine/stamina.js');
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const lv = [100, 130, 150, 170, 200];
  const E = (k, v) => { const a = Array(32).fill(10); a[AB[k]] = v / 10; return effVec(a)[AB[k]]; }; // 実効値（1個だけ変えて取り出す）
  const rows = [];
  for (const v of lv) for (const on of [false, true]) {
    const x = on ? f1Int(v) : v, sp = E('SPD', x), ac = E('ACC', x), st = E('STM', x), gr = E('GKR', x);
    rows.push([on ? `f1→${x}` : String(v), fx(sp), fx(5.8 + 0.22 * sp), fx((5.8 + 0.22 * sp) * 3.6, 1), fx(ac), fx(4 + 0.2 * ac), fx(S.drainK(st), 3), fx(S.recoverK(st), 3), fx(1.2 + 0.05 * gr)]);
  }
  const out = ['### 能力（内部値。表示=÷10）→ 実効値 → 最高速度など', `AB_C=${AB_C}、SPD の倍率 ${fx(AB_GA[AB.SPD], 4)}、ACC ${fx(AB_GA[AB.ACC], 4)}。実効値 = 基準10 + 倍率×(表示値−10)。最高速度 = 5.8+0.22×SPD実効、加速 = 4+0.2×ACC実効（engine/match.js setPlayerAb）。`,
    table(['入力値', 'SPD実効', '最高速度 m/s', 'km/h', 'ACC実効', '加速 m/s²', '消耗倍率(STM)', '回復倍率(STM)', 'GK届く範囲 m(GKR)'], rows)];
  // 人間離れの範囲
  const g = AB_GA[AB.SPD], need = (11 - 5.8) / 0.22; // 最高速度 11 m/s に要る SPD 実効値
  out.push('', `### 最高速度が 11 m/s を超える能力値`, `SPD実効 ${fx(need, 2)} 以上が必要 → 表示値 ${fx(10 + (need - 10) / g, 1)} 以上（内部値 ${fx(10 * (10 + (need - 10) / g), 0)}）。上限は 20（内部 200）なので、20 のときの最高速度は ${fx(5.8 + 0.22 * E('SPD', 200))} m/s（${fx((5.8 + 0.22 * E('SPD', 200)) * 3.6, 1)} km/h）。調子 +20% で 24 まで入れても ${fx(5.8 + 0.22 * E('SPD', 240))} m/s。`);
  // 倍率の飽和（clamp）
  const sat = (name, f, lo, hi) => { let a = null, b = null; for (let x = 0; x <= 200; x++) { const v = f(x / 10); if (a === null && v >= hi - 1e-9) a = x / 10; if (b === null && v <= lo + 1e-9) b = x / 10; } return [name, `${lo}〜${hi}`, a ?? '届かない', b ?? '届かない']; };
  const ex = (k) => (x) => E(k, x * 10);
  const sRows = [
    sat('守備の読み rdK（POS・MRKの平均）', (x) => clamp(1 + G.K_RD * (ex('POS')(x) - 10), 0.6, 1.8), 0.6, 1.8),
    sat('マーク見失い mkL（MRK）', (x) => clamp(1 - G.K_MKL * (ex('MRK')(x) - 10), 0.5, 1.6), 0.5, 1.6),
    sat('動き出し ofL（OFF）', (x) => clamp(1 + G.K_OFL * (ex('OFF')(x) - 10), 0.5, 1.8), 0.5, 1.8),
    sat('運動量 wrkK（WRK）', (x) => clamp(1 + G.K_WRK * (ex('WRK')(x) - 10), 0.7, 1.3), 0.7, 1.3),
    sat('受ける離れ sepK（OFF）', (x) => clamp(1 - G.K_SEP * (ex('OFF')(x) - 10), 0.5, 1.5), 0.5, 1.5),
  ];
  out.push('', '### 倍率が上限・下限（clamp）に張り付く表示値（上限に届く値 / 下限に届く値。上限=20 まで）', table(['項目', '範囲', '上限に届く表示値', '下限に届く表示値'], sRows));
  out.push('', '(注) 正確な「走る速さ・パス精度」の式は engine/ 各所（brain.js・decide.js・geom.js の K_*）に分散している。ここでは速度・加速・体力・GK範囲と、clamp のあるものだけを表にした。他は試合の測定（得点・精度・速さ）で見る。');
  console.log(out.join('\n'));
}

// ───────── 3. 試合 ─────────
const ONS = () => (process.env.ONLY === 'f1' ? [true] : process.env.ONLY === 'cur' ? [false] : [false, true]);
const FOES = ['can', 'bel', 'bra'];
async function setup() {
  const L = await lib();
  const cards = L.ALL_CARDS.map((c) => L.cardToPlayer(c));
  // 日本の歴代最強先発11: 同じ人は1人まで（総合の高い年を残す）。先発は「現状」の能力で選び、f1 でも同じ11人
  const best = new Map();
  for (let i = 0; i < cards.length; i++) { const k = L.personKey(L.ALL_CARDS[i]), v = overallOf(L, cards[i].play.ab, cards[i].play.mainPosition); if (!best.has(k) || v > best.get(k)[0]) best.set(k, [v, cards[i]]); }
  const pool = [...best.values()].map((x) => x[1]);
  const { selectLineup } = await R('sim/success/lineup.js'), { inputTeam, matchInput } = await R('sim/success/matchInput.js');
  const { NT_STYLE } = await R('sim/success/consts.js'), { BENCH_NATIONAL } = await R('sim/friendly.js');
  const { RULES } = await R('data/rules.js');
  const jp = selectLineup(pool, NT_STYLE, { benchSize: BENCH_NATIONAL });
  // 弱い国: nations.js の a が最小（同じなら id 順）で名簿のある国
  const weak = L.NATIONS.filter((n) => L.NATION_SQUADS[n.id]).sort((a, b) => a.a - b.a || a.id.localeCompare(b.id))[0];
  const level = mean(jp.starters.map((p) => overallOf(L, p.play.ab, p.play.mainPosition)));
  return { L, jp, weak, level, selectLineup, inputTeam, matchInput, RULES, NT_STYLE, BENCH_NATIONAL };
}
const lineupOn = (lu, on) => ({ ...lu, starters: withF1(lu.starters, on), bench: withF1(lu.bench, on) });

async function matchWorker() {
  const S = await setup();
  const { createMatch, stepMatch } = await R('engine/match.js'), { sampleInput } = await R('engine/sample.js');
  const { EV, I, F_B, DT } = await R('engine/consts.js'), { enableStats, getStats } = await R('engine/stats.js');
  const { AB_GA } = await R('engine/abil.js');
  const { cond, on, C } = workerData;
  if (C !== 1) for (let k = 0; k < AB_GA.length; k++) AB_GA[k] *= C;
  const cache = {};
  parentPort.on('message', ({ cond, on, seed, d, base }) => {
    let inp;
    if (cond === 'std') { // 標準 vs 標準: 全能力を同じ値（日本最強先発の総合平均）
      const lv = on ? f1(S.level) : S.level;
      inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: lv, abilAway: lv, rules: { ...S.RULES.league } });
      for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => lv);
    } else if (cond === 'flat') { // 一律差 d（calib 用）。home=base+d、away=base。on なら両方 f1 を通す
      const h = on ? f1(base + d) : base + d, a = on ? f1(base) : base;
      inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: h, abilAway: a, rules: { ...S.RULES.league } });
      [h, a].forEach((v, k) => { for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => v); });
    } else {
      const nat = cond.split('-')[1];
      if (!cache[nat]) cache[nat] = S.selectLineup(squadPlayers(S.L, nat), S.NT_STYLE, { benchSize: S.BENCH_NATIONAL });
      inp = S.matchInput(seed, S.inputTeam(lineupOn(S.jp, on), S.NT_STYLE), S.inputTeam(lineupOn(cache[nat], on), S.NT_STYLE), S.RULES.league);
      inp.rules = { ...inp.rules, injury: false };
    }
    const m = createMatch(inp); enableStats(m);
    let still = 0, mx = 0; const Fv = m.F, N = m.N;
    while (stepMatch(m)) { const s = Fv[F_B + 3] ** 2 + Fv[F_B + 4] ** 2 < 0.01 && N[I.OWN] < 0 && N[I.SETP] === 0 && Fv[F_B + 2] < 0.4; still = s ? still + 1 : 0; if (still > mx) mx = still; }
    const g = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) g[e[2]]++;
    const st = getStats(m), t0 = st.teams[0], mins = m.t * DT / 60;
    const out = t0.players.slice(0, 11).filter((p, i) => i > 0 || true);
    const field = t0.players.filter((p, i) => i >= 1 && i < 11 && p.sec > 0);
    parentPort.postMessage({ cond, on, seed, d, base, g, mins, st: [st.teams[0].stats, st.teams[1].stats], avgV: mean(field.map((p) => p.dist / p.sec)), freeze: mx * DT });
  });
}

async function runPool(jobs, wd, onDone) {
  const res = []; let next = 0, alive = Math.min(2, cpus().length || 2);
  await new Promise((resolve) => {
    for (let w = 0; w < alive; w++) {
      const wk = new Worker(new URL(import.meta.url), { workerData: wd });
      const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) resolve(); } };
      wk.on('message', (r) => { res.push(r); give(); }); wk.on('error', (e) => { console.error(e); process.exit(1); }); give();
    }
  });
  return res;
}

async function match(N, s0) {
  const S = await setup();
  const conds = (process.env.CONDS || ['std', ...FOES.map((f) => 'jpn-' + f), 'jpn-weak'].join(',')).split(',');
  const jobs = [];
  const weak = S.weak.id;
  const out = [];
  for (const c of conds) for (let n = 0; n < N; n++) for (const on of ONS()) jobs.push({ cond: c === 'jpn-weak' ? 'jpn-' + weak : c, label: c, on, seed: s0 + n });
  const MC = +(process.env.MC || 1), res = await runPool(jobs.map((j) => j), { C: MC }); // MC = AB_GA に掛ける追加倍率（補正の試験。本番の AB_C は変えない）
  const lab = (r) => r.cond;
  out.push(`MC=${MC}（f1 の行だけに意味がある）。弱い国 = ${weak}（${S.weak.name}、a=${S.weak.a}）。日本最強先発の総合平均 ${fx(S.level)}。N=${N}/条件。種 ${s0}〜${s0 + N - 1}。得点は 90分→80分に ×8/9。`);
  const hdr = ['条件', '版', '合計得点/80分', '日本 勝ち点率', '日本 得失点', '引き分け率', 'シュート(日/相)', '枠内(日/相)', 'パス成功率(日)', '走行 平均 m/s(日・外野)', '最高 m/s(日)', '保持率(日)', 'ファウル(両)', '固まり>20秒'];
  const rows = [];
  for (const c of conds) for (const on of ONS()) {
    const key = c === 'jpn-weak' ? 'jpn-' + weak : c, rs = res.filter((r) => r.cond === key && r.on === on), n = rs.length;
    if (!n) continue;
    const m = (f) => mean(rs.map(f));
    const W = rs.filter((r) => r.g[0] > r.g[1]).length, D = rs.filter((r) => r.g[0] === r.g[1]).length;
    rows.push([c, on ? 'f1' : '現状', fx(m((r) => (r.g[0] + r.g[1]) * 80 / (r.mins || 90))), fx(100 * (3 * W + D) / (3 * n), 0) + '%', `${fx(m((r) => r.g[0]))}-${fx(m((r) => r.g[1]))}`, fx(100 * D / n, 0) + '%',
      `${fx(m((r) => r.st[0].shots), 1)}/${fx(m((r) => r.st[1].shots), 1)}`, `${fx(m((r) => r.st[0].sot), 1)}/${fx(m((r) => r.st[1].sot), 1)}`, fx(100 * m((r) => r.st[0].passPct), 1) + '%',
      fx(m((r) => r.avgV)), fx(Math.max(...rs.map((r) => r.st[0].top))), fx(100 * m((r) => r.st[0].poss), 0) + '%', fx(m((r) => r.st[0].fouls + r.st[1].fouls), 1), rs.filter((r) => r.freeze > 20).length]);
  }
  out.push(table(hdr, rows));
  console.log(out.join('\n'));
}

async function calib(N, base, s0, C) {
  const jobs = [], ds = (process.env.DS || '1,3,5').split(',').map(Number), ons = process.env.ONLY === 'f1' ? [true] : process.env.ONLY === 'cur' ? [false] : [false, true]; // DS=3 ONLY=f1 で絞る
  for (const d of ds) for (let n = 0; n < N; n++) for (const on of ons) jobs.push({ cond: 'flat', on, seed: s0 + n, d, base });
  const res = await runPool(jobs, { C });
  const rows = [];
  for (const d of ds) for (const on of ons) {
    const rs = res.filter((r) => r.on === on && r.d === d), n = rs.length, W = rs.filter((r) => r.g[0] > r.g[1]).length, D = rs.filter((r) => r.g[0] === r.g[1]).length;
    const gf = rs.reduce((a, r) => a + r.g[0], 0), ga = rs.reduce((a, r) => a + r.g[1], 0);
    rows.push([`差${d}`, on ? `f1（${fx(f1(base + d), 1)} vs ${fx(f1(base), 1)}）` : `現状（${base + d} vs ${base}）`, n, fx(100 * (3 * W + D) / (3 * n), 1) + '%', `${fx(gf / n)}-${fx(ga / n)}`, fx(Math.log(gf / Math.max(1, ga))), fx((gf + ga) / n * 80 / 90)]);
  }
  console.log(`calib 水準=${base} C=${C} N=${N} 種${s0}〜\n` + table(['差', '水準', 'n', '勝ち点率', '得点', 'ln(得点比)', '合計得点/80分'], rows));
}

if (isMainThread) {
  const [mode, a, b, c, d] = process.argv.slice(2);
  if (mode === 'roster') await roster();
  else if (mode === 'physics') await physics();
  else if (mode === 'match') await match(+a || 100, +b || 1);
  else if (mode === 'calib') await calib(+a || 100, +b || 10, +c || 1, +d || 1);
  else console.log(process.argv[1] + ' roster|physics|match N [seed0]|calib N base [seed0] [C]');
} else await matchWorker();
