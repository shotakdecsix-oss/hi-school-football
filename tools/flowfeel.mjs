// 【flowfeel】攻めの流れの内訳を水準別に測る（読み取り・測定のみ。engine/ は変えない）。
//   node tools/flowfeel.mjs run N [seed0]   … 同じ水準どうし（全能力が同じ表示値。calib.js と同じ作り）を各 N 試合。1チームあたりの平均
//   環境変数 LEVELS="標準:8,J:11.5,代表:14,世界:15"。種は調整用 1〜99999（既定 8000〜）。両チーム 4-4-2・league・標準指示。
// 定義: 「保持」= ボールに触れたチームが続く間（相手が触る・アウト・反則・得点で切れる）。敵陣=攻める向きに x>0、FT=x>HL/3、エリア=PA。
//   ロスト = 保持が相手の接触で終わった（シュートで終わったものは除く）。種類は直前の自チームの動き: パス（蹴ったパスを相手が先に触る）／
//   トラップ（パスを受けてから蹴らずに 20tick（1秒）以内に奪われる）／ドリブル・タックル（それ以外）。アウト・反則で切れたものは別。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
const R = (p) => import(new URL('../' + p, import.meta.url).href);
const fx = (x, n = 2) => (Number.isFinite(x) ? x.toFixed(n) : '-');
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const row = (c) => '| ' + c.join(' | ') + ' |';
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const LEVELS = (process.env.LEVELS || '標準:8,J:11.5,代表:14,世界:15').split(',').map((s) => { const [n, v] = s.split(':'); return { name: n, v: +v }; });

async function worker() {
  const { createMatch, stepMatch } = await R('engine/match.js'), { sampleInput } = await R('engine/sample.js');
  const { EV, I, F_B, DT, HL, PA_D, PA_HW, dirOf } = await R('engine/consts.js'), { enableStats, getStats } = await R('engine/stats.js');
  const { RULES } = await R('data/rules.js');
  parentPort.on('message', ({ lv, seed }) => {
    const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: lv, abilAway: lv, rules: { ...RULES.league } });
    for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => lv);
    const m = createMatch(inp); enableStats(m);
    const F = m.F, N = m.N;
    const Z = () => ({ sp: 0, half: 0, ft: 0, box: 0, shotSp: 0, loss: { pass: 0, trap: 0, drib: 0, dead: 0 }, lz: [0, 0, 0], lzp: [0, 0, 0], shots: [], passes: 0, fsPass: [], fsSec: [] });
    const T = [Z(), Z()];
    let cur = null, prevLast = N[I.LAST], prevKick = N[I.KICKT], logN = 0, lastRecvT = -1e9;
    const pos = (k) => { const dir = dirOf(N, k); return { x: F[F_B] * dir, y: F[F_B + 1] }; };
    const open = (k, t) => { const p = pos(k); cur = { k, t0: t, passes: 0, half: p.x > 0, ft: p.x > HL / 3, box: p.x > HL - PA_D && Math.abs(p.y) < PA_HW, shot: false, lastKind: 'drib', lastT: t }; T[k].sp++; };
    const prog = (p) => { if (p.x > 0) cur.half = true; if (p.x > HL / 3) cur.ft = true; if (p.x > HL - PA_D && Math.abs(p.y) < PA_HW) cur.box = true; };
    const close = (kind, t, zoneK) => { // kind: 'loss' | 'dead' | 'shot'
      if (!cur) return; const S = T[cur.k];
      if (cur.half) S.half++; if (cur.ft) S.ft++; if (cur.box) S.box++;
      if (cur.shot) { S.shotSp++; S.fsPass.push(cur.firstShotPasses); S.fsSec.push(cur.firstShotSec); }
      else if (kind === 'dead') S.loss.dead++;
      else if (kind === 'loss') {
        const key = cur.lastKind === 'pass' ? 'pass' : (cur.lastKind === 'recv' && t - cur.lastT <= 20 ? 'trap' : 'drib');
        S.loss[key]++; const p = pos(cur.k), z = p.x < -HL / 3 ? 0 : p.x > HL / 3 ? 2 : 1; S.lz[z]++; S.lzp[z] += 0;
      }
      S.passes += cur.passes; cur = null;
    };
    while (stepMatch(m)) {
      const t = m.t, last = N[I.LAST], kickT = N[I.KICKT];
      const kickNew = kickT !== prevKick, lastNew = last !== prevLast;
      while (logN < m.log.length) { // 試合の記録（シュート・アウト・反則…）
        const e = m.log[logN++];
        if (e[1] === EV.SHOT && cur && cur.k === e[2]) { T[e[2]].shots.push(e[4]); if (!cur.shot) { cur.shot = true; cur.firstShotPasses = cur.passes; cur.firstShotSec = (e[0] - cur.t0) * DT; } }
        else if (e[1] === EV.OUT || e[1] === EV.OFFSIDE || e[1] === EV.FOUL || e[1] === EV.GOAL || e[1] === EV.HALF || e[1] === EV.FULL) { if (e[1] === EV.GOAL && cur && !cur.shot) { /* 得点はシュート記録が先 */ } close('dead', t); }
      }
      if (kickNew && cur && last >= 0 && m.team[last] === cur.k) { // 自チームがキック
        if (N[I.PASSK] >= 0 && N[I.RECV] >= 0 && m.team[last] === N[I.PASSK]) { cur.passes++; cur.lastKind = 'pass'; cur.lastT = t; }
        else { cur.lastKind = 'kick'; cur.lastT = t; }
      }
      if (lastNew && last >= 0) {
        const tm = m.team[last];
        if (!cur) open(tm, t);
        else if (cur.k !== tm) { close('loss', t); open(tm, t); }
        else { if (cur.lastKind === 'pass' && !kickNew) { cur.lastKind = 'recv'; cur.lastT = t; } prog(pos(tm)); }
      }
      prevLast = last; prevKick = kickT;
    }
    close('dead', m.t);
    const g = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) g[e[2]]++;
    const st = getStats(m), mins = m.t * DT / 60;
    parentPort.postMessage({ lv, seed, g, mins, T, st: [0, 1].map((k) => ({ shots: st.teams[k].stats.shots, sot: st.teams[k].stats.sot, xg: st.teams[k].stats.xg })) });
  });
}

async function pool(jobs) {
  const res = []; let next = 0, alive = Math.min(2, cpus().length || 2);
  await new Promise((resolve) => {
    for (let w = 0; w < alive; w++) {
      const wk = new Worker(new URL(import.meta.url), { workerData: {} });
      const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) resolve(); } };
      wk.on('message', (r) => { res.push(r); give(); }); wk.on('error', (e) => { console.error(e); process.exit(1); }); give();
    }
  });
  return res;
}

async function run(N, s0) {
  const jobs = [];
  for (const L of LEVELS) for (let n = 0; n < N; n++) jobs.push({ lv: L.v, seed: s0 + n });
  const res = await pool(jobs);
  const A = [], B = [], C = [];
  for (const L of LEVELS) {
    const rs = res.filter((r) => r.lv === L.v), n = rs.length;
    const ts = rs.flatMap((r) => r.T); // 1チームあたり
    const sum = (f) => mean(ts.map(f));
    const shots = sum((x) => x.shots.length), xgs = ts.flatMap((x) => x.shots), fsP = ts.flatMap((x) => x.fsPass), fsS = ts.flatMap((x) => x.fsSec);
    const goals = mean(rs.map((r) => r.g[0] + r.g[1])) / 2;
    A.push([L.name, L.v, n, fx(sum((x) => x.sp), 0), fx(sum((x) => x.half), 1), fx(sum((x) => x.ft), 1), fx(sum((x) => x.box), 1), fx(shots, 1), fx(mean(rs.flatMap((r) => r.st.map((s) => s.sot))), 1), fx(mean(xgs), 3), fx(goals, 2), fx(goals / shots, 3), fx(mean(fsP), 1), fx(mean(fsS), 1), fx(100 * shots / sum((x) => x.sp), 1) + '%', fx(100 * sum((x) => x.shotSp) / sum((x) => x.sp), 1) + '%']);
    const lo = (k) => sum((x) => x.loss[k]), lt = lo('pass') + lo('trap') + lo('drib');
    B.push([L.name, fx(lt, 0), fx(lo('pass'), 0), fx(lo('trap'), 0), fx(lo('drib'), 0), fx(lo('dead'), 0), fx(sum((x) => x.lz[0]), 0), fx(sum((x) => x.lz[1]), 0), fx(sum((x) => x.lz[2]), 0), fx(100 * sum((x) => x.lz[2]) / lt, 1) + '%', fx(sum((x) => x.passes), 0), fx(sum((x) => x.passes) / sum((x) => x.sp), 2)]);
  }
  console.log(`flowfeel run: 同水準どうし N=${N}/水準 種${s0}〜（値は 1チームあたりの平均。得点は合計の半分）\n` + table(['水準', '表示値', 'n', '保持の回数', '敵陣に入る', 'ファイナルサードに入る', 'エリアに入る', 'シュート', '枠内', '1本あたり xG', '得点', '得点/シュート', '最初のシュートまでのパス', '同 秒', 'シュート/保持', 'シュートで終わる保持'], A)
    + '\n\nロスト（保持が相手の接触で終わった。シュートで終わったものを除く）\n' + table(['水準', 'ロスト計', 'パス', 'トラップ', 'ドリブル・タックル', 'アウト・反則で切れた', '自陣で', '中盤で', '敵FTで', '敵FTで失う割合', 'パス（保持中の合計）', '1保持あたりのパス'], B));
}

if (!isMainThread) await worker();
else { const [mode, a, b] = process.argv.slice(2); if (mode === 'run') await run(+a || 40, +b || 8000); else console.log(process.argv[1] + ' run N [seed0]'); }
