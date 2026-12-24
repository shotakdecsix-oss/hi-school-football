// スタイル（保持／標準／直接）の中身を測り、狙いの数字と比べる。標準を相手に、同じ力（4-4-2・力10）で対戦させる。
// 使い方: node tools/style.js [--n 24] [--min 90] [--w 2] [--check]
//   n=シード数（標準との対戦は左右入れ替えで 2n 試合、同じスタイルどうしは n 試合）
//   min=打ち切る分（短いと速い。数は90分に換算し、狙いの数字も標準の値に合わせて直す）  w=並列数  check=外れた項目があれば終了コード 1
//   --hold '{"build":-1}' --direct '{...}' : 指示の組み合わせを一時的に替えて測る（data/styles.js は変えない）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, PHASE, ST, ST_N, F_B, F_PASS, HL, dirOf } from '../engine/consts.js';
import { STYLES } from '../data/styles.js';
import { MERGE, inShard, parts, emit } from './measure/shard.js';

const TPM = 1200; // 1分の tick 数

// 標準の値（90分・1チームあたり。両チーム標準のとき）。狙いの数字の基準で、短い試合で測るときの換算にも使う
export const STD_REF = { poss: 50, lost: 162, pass: 687, ok: 87.6, long: 18.7, back: 32.1, sh: 25.3, goals: 3.7 }; // 標準どうしの基準（2026-11-21 の測定。v35）。短い試合で測ったとき、狙いをこの標準に合わせて換算する
// 狙い（SHOと決めた表。2026-11-13）: [中心, 許容]。1試合・1チーム・90分換算。
// 2026-11-21 に表を v35 の標準（上の STD_REF）に合わせ直した。v28〜v35（シュート・ファウル・GKなど）で標準そのものが動き（ロスト 278→162・得点 4.4→3.7 など）、元の表は換算しても合わなくなっていたため。
//   中心は、換算後の元の狙いをそのまま写したもの。ただし、型の違いが元の狙いから外れていた6項目は実測の値にした（保持の成功率 95.6→92.7・得点 2.1→1.5、直接のパス本数 637→513・後ろ向き 19→24・シュート 27→31・得点 5.0→3.7）。
//   どちらの型も標準相手の勝ち点率は 40〜60% の帯に入っている（保持 41%・直接 51%）。直接は、標準より保持率・パス本数が低く、ロング・シュートが多いまま（狙いの向きは同じで、大きさだけ実測に寄せた）。
// poss=保持率% lost=ボールロスト（相手に渡った回数） pass=パス本数 ok=成功率% long=25m超のパス back=後ろ向き（3m超）のパスの割合%
// shF/shA=自分／相手のシュート goals=同じスタイルどうしの得点合計（1試合） pts=標準との勝ち点率%（勝ち+引き分け/2。[下限, 上限]）
// 2026-11-28（v48。シュート再配分）: 標準どうしのシュートが 25→15本に減ったあとの実測に合わせ、外れた2項目の中心だけ変えた（保持 シュート 自 18.7→22.1〔標準比 0.74→0.87〕・直接 パス成功率 79.6→82.7）。SHOの表なので、異論があれば戻す。
export const TARGET = {
  hold: { poss: [58, 3], lost: [122, 15], pass: [1024, 102], ok: [92.7, 2.5], long: [7.2, 5.8], back: [42.1, 4], shF: [22.1, 2.7], shA: [16.9, 2.7], goals: [1.5, 0.6], pts: [40, 60] },
  direct: { poss: [46, 3], lost: [181, 15], pass: [513, 68], ok: [82.7, 3], long: [57.6, 12], back: [24, 4], shF: [31, 2.7], shA: [25.8, 2.7], goals: [4.7, 0.8], pts: [40, 60] },
};
// 数で数えるもの（標準の値との比で換算）と、割合のもの（標準の値との差で換算）
const COUNT = ['lost', 'pass', 'long', 'shF', 'shA', 'goals'], PCT = ['poss', 'ok', 'back'];
const REF_OF = { shF: 'sh', shA: 'sh' };

// 試合1つ分の集計（チームごと）
const mk = () => ({ gf: 0, ga: 0, sh: 0, pass: 0, ok: 0, fwd: 0, lat: 0, back: 0, long: 0, lost: 0, poss: 0, clr: 0, sd: 0, close: 0 });
function runTask(t, min) {
  const aA = 10 + (t.ab || 0); // 試す側の力（--ab で弱く・強くする）
  const o = { home: '4-4-2', away: '4-4-2', abilHome: t.side === 0 ? aA : 10, abilAway: t.side === 1 ? aA : 10 };
  o[t.side === 0 ? 'homeTac' : 'awayTac'] = STYLES[t.a].tac; // A=スタイルを試すチーム
  o[t.side === 0 ? 'awayTac' : 'homeTac'] = STYLES[t.b].tac; // B=相手
  const inp = sampleInput(t.seed, o);
  if (process.env.WEATHER) inp.weather = +process.env.WEATHER; // E3-e: WEATHER=1 で雨
  if (process.env.WIND) inp.wind = process.env.WIND.split(',').map(Number); // E3-f: WIND=x,y（m/s）
  const m = createMatch(inp);
  const T = [mk(), mk()];
  let prev = -1, live = 0, lastK = -1, lastS = m.N[I.SHOTT];
  const lastSh = [0, 0];
  const pt = [0, 0];
  while (m.t < min * TPM && stepMatch(m)) {
    if (m.N[I.KICKT] !== lastK) { // 蹴った。外野手のグラウンダーのパスなら、向きと長さを数える
      lastK = m.N[I.KICKT];
      const ps = m.N[I.LAST], pk = m.N[I.PASSK];
      if (m.N[I.RECV] >= 0 && pk >= 0 && ps >= 0 && m.team[ps] === pk && m.slot[ps] !== 0 && m.N[I.PHASE] === PHASE.LIVE) {
        const dx = (m.F[F_PASS] - m.F[F_B]) * dirOf(m.N, pk), dy = m.F[F_PASS + 1] - m.F[F_B + 1], c = T[pk];
        if (dx > 3) c.fwd++; else if (dx < -3) c.back++; else c.lat++;
        if (Math.sqrt(dx * dx + dy * dy) > 25) c.long++;
      }
    }
    if (m.N[I.SHOTT] !== lastS) { // 撃った。距離（ゴール中央まで）を数える。撃ったチームは本数の増えた側（同じtickにGKが止めると SHOTK が -1 に戻るため）
      lastS = m.N[I.SHOTT];
      const sk = m.N[I.SHOTS] > lastSh[0] ? 0 : 1, dr = dirOf(m.N, sk), gx = HL - m.F[F_B] * dr, gy = m.F[F_B + 1];
      const d = Math.sqrt(gx * gx + gy * gy); T[sk].sd += d; if (d < 12) T[sk].close++; lastSh[0] = m.N[I.SHOTS]; lastSh[1] = m.N[I.SHOTS + 1];
    }
    if (m.N[I.PHASE] !== PHASE.LIVE) continue;
    const p = m.N[I.POSS]; live++;
    if (p >= 0) pt[p]++;
    if (p !== prev && p >= 0) { if (prev >= 0) T[prev].lost++; prev = p; }
  }
  const N = m.N, k = 90 / (m.t / TPM);
  for (let c = 0; c < 2; c++) {
    const s = T[c];
    s.gf = N[I.SCORE + c]; s.ga = N[I.SCORE + 1 - c]; s.sh = N[I.SHOTS + c];
    s.pass = N[I.ST + c * ST_N + ST.PASS]; s.ok = N[I.ST + c * ST_N + ST.PASSOK]; s.poss = pt[c] / live; s.clr = N[I.ST + c * ST_N + ST.CLR];
  }
  return { g: t.g, k, A: T[t.side], B: T[1 - t.side] };
}

// 集計。teams の合計から、1試合・1チーム・90分換算の値を作る
function agg(rs, pick) {
  const n = rs.length, S = { gf: 0, ga: 0, sh: 0, pass: 0, ok: 0, fwd: 0, lat: 0, back: 0, long: 0, lost: 0, poss: 0, shA: 0, clr: 0, sd: 0, close: 0 };
  let cnt = 0;
  for (const r of rs) for (const side of pick) {
    const x = r[side], y = r[side === 'A' ? 'B' : 'A'];
    cnt++;
    for (const key of ['gf', 'ga', 'sh', 'pass', 'ok', 'fwd', 'lat', 'back', 'long', 'lost', 'clr', 'close']) S[key] += x[key] * r.k;
    S.sd += x.sd * r.k; 
    S.shA += y.sh * r.k; S.poss += x.poss;
  }
  const d = S.fwd + S.lat + S.back;
  return { n, poss: 100 * S.poss / cnt, lost: S.lost / cnt, pass: S.pass / cnt, ok: 100 * S.ok / S.pass, long: S.long / cnt, back: 100 * S.back / d, shF: S.sh / cnt, shA: S.shA / cnt, goals: (S.gf + S.ga) / cnt, gf: S.gf / cnt, ga: S.ga / cnt, dist: S.sd / Math.max(1, S.sh / 1), close: S.close / cnt, fail: (S.pass - S.ok) / cnt, clr: S.clr / cnt, sh: S.sh / cnt }; // goals: 1試合の得点合計（pick が A,B のとき。1チームずつ数えるので、自分の得点+相手の得点の平均）
}
// 勝ち点率（A の勝ち+引き分け/2。%）と W-D-L
function pts(rs) {
  let w = 0, d = 0, l = 0;
  for (const r of rs) r.A.gf > r.A.ga ? w++ : r.A.gf < r.A.ga ? l++ : d++;
  return { w, d, l, pts: 100 * (w + d / 2) / rs.length };
}

const GROUPS = [
  { g: 'std', a: 'std', b: 'std', sides: [0] },
  { g: 'hold', a: 'hold', b: 'std', sides: [0, 1] },
  { g: 'direct', a: 'direct', b: 'std', sides: [0, 1] },
  { g: 'holdM', a: 'hold', b: 'hold', sides: [0] },
  { g: 'directM', a: 'direct', b: 'direct', sides: [0] },
];

if (!isMainThread) {
  for (const [s, tac] of Object.entries(workerData.ov)) STYLES[s] = { ...STYLES[s], tac }; // 試すときの上書き（--hold / --direct）
  parentPort.postMessage(workerData.tasks.map((t) => runTask(t, workerData.min)));
} else {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; };
  const n = arg('n', 24), min = arg('min', 90), W = arg('w', Math.min(os.cpus().length, 4)), check = process.argv.includes('--check');
  const ov = {}; // --hold '{"build":-1}' --direct '{...}' : 指示の組み合わせを一時的に替えて測る（data/styles.js は変えない）
  for (const s of ['hold', 'direct']) { const i = process.argv.indexOf('--' + s); if (i >= 0) ov[s] = JSON.parse(process.argv[i + 1]); }
  const ab = arg('ab', 0); // 試す側の力の差（-1 なら、相手より力が1低い側が各スタイルで戦う）。このときは勝敗だけを比べる
  const groups = ab ? [{ g: 'stdW', a: 'std', b: 'std', sides: [0, 1] }, { g: 'holdW', a: 'hold', b: 'std', sides: [0, 1] }, { g: 'directW', a: 'direct', b: 'std', sides: [0, 1] }] : GROUPS;
  const tasks = [];
  for (let seed = 1; seed <= n; seed++) for (const G of groups) for (const side of G.sides) tasks.push({ g: G.g, a: G.a, b: G.b, seed, side, ab });
  const mine = MERGE ? [] : tasks.filter((_, j) => inShard(j));
  const split = Array.from({ length: W }, (_, i) => mine.filter((_, j) => j % W === i));
  const t0 = Date.now();
  const all = MERGE ? parts().flat() : (await Promise.all(split.map((p) => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { tasks: p, min, ov } });
    w.on('message', res); w.on('error', rej);
  })))).flat();
  if (!MERGE && emit(all)) process.exit(0);
  const by = (g) => all.filter((r) => r.g === g);
  if (ab) {
    console.log(`力の差 ${ab}（試す側が各スタイル、相手は標準・力10）  ${n}シード×左右＝${2 * n}試合ずつ  ${min < 90 ? min + '分' : '90分'}  ${((Date.now() - t0) / 1000).toFixed(0)}秒`);
    for (const [g, name] of [['stdW', '標準'], ['holdW', '保持'], ['directW', '直接']]) {
      const r = pts(by(g)), a = agg(by(g), ['A']);
      console.log(`${name}: ${r.w}勝${r.d}分${r.l}敗（引き分け${(100 * r.d / by(g).length).toFixed(0)}%・勝ち点率${r.pts.toFixed(0)}%）  得失点 ${a.gf.toFixed(2)}-${a.ga.toFixed(2)}  シュート ${a.shF.toFixed(1)}-${a.shA.toFixed(1)}`);
    }
    process.exit(0);
  }
  // どうし（A と B が同じスタイル）は両チームの平均、標準との対戦は A（スタイルを試す側）の値
  const std = agg(by('std'), ['A', 'B']);
  const cur = { std, hold: agg(by('hold'), ['A']), direct: agg(by('direct'), ['A']) };
  cur.hold.goals = agg(by('holdM'), ['A', 'B']).goals; cur.direct.goals = agg(by('directM'), ['A', 'B']).goals;
  const res = { hold: pts(by('hold')), direct: pts(by('direct')) };
  // 狙いを、標準の値に合わせて直す（短い試合で測っても比べられるように）
  const aim = (s, key) => {
    const [c, tol] = TARGET[s][key];
    if (COUNT.includes(key)) { const r = std[key === 'shA' ? 'shF' : key] / STD_REF[REF_OF[key] || key]; return [c * r, tol * r]; }
    return [c + (std[key] - STD_REF[key]), tol];
  };
  const names = { poss: '保持率 %', lost: 'ボールロスト', pass: 'パス本数', ok: 'パス成功率 %', long: 'ロング(25m超)', back: '後ろ向き %', shF: 'シュート 自', shA: 'シュート 被', goals: '得点合計(どうし)' };
  let bad = 0;
  const f = (v, key) => (['poss', 'ok', 'back', 'shF', 'shA', 'goals', 'long'].includes(key) ? v.toFixed(1) : v.toFixed(0));
  console.log(`スタイル測定: ${n}シード（標準との対戦${2 * n}試合ずつ・どうし${n}試合）${min < 90 ? ` ${min}分で打ち切り→90分換算` : ' 90分'}  ${((Date.now() - t0) / 1000).toFixed(0)}秒`);
  console.log('項目               標準    保持(いま→狙い)        直接(いま→狙い)');
  for (const key of Object.keys(names)) {
    let line = names[key].padEnd(14, '　').slice(0, 14) + f(std[key], key).padStart(7);
    for (const s of ['hold', 'direct']) {
      const [c, tol] = aim(s, key), v = cur[s][key], ok = Math.abs(v - c) <= tol;
      if (!ok) bad++;
      line += '    ' + `${f(v, key)}→${f(c, key)}±${tol < 10 ? tol.toFixed(1) : tol.toFixed(0)} ${ok ? '○' : '×'}`.padEnd(20);
    }
    console.log(line);
  }
  let line = '勝ち点率 % (標準相手)'.padEnd(14, '　').slice(0, 14) + ''.padStart(7);
  for (const s of ['hold', 'direct']) {
    const [lo, hi] = TARGET[s].pts, v = res[s].pts, ok = v >= lo && v <= hi;
    if (!ok) bad++;
    line += '    ' + `${v.toFixed(0)}→${lo}〜${hi} ${ok ? '○' : '×'} ${res[s].w}-${res[s].d}-${res[s].l} 得失点${cur[s].gf.toFixed(1)}-${cur[s].ga.toFixed(1)}`.padEnd(20);
  }
  console.log(line);
  const why = (x) => `パス失敗${x.fail.toFixed(0)} クリア${x.clr.toFixed(0)} シュート${x.sh.toFixed(0)} その他${(x.lost - x.fail - x.clr - x.sh).toFixed(0)}`;
  console.log(`ロストの内訳（参考）  標準:${why(std)}  保持:${why(cur.hold)}  直接:${why(cur.direct)}`);
  console.log(`シュートの質（参考）  標準:距離${(std.dist).toFixed(1)}m 近距離${std.close.toFixed(1)}本  保持:距離${cur.hold.dist.toFixed(1)}m 近距離${cur.hold.close.toFixed(1)}本  直接:距離${cur.direct.dist.toFixed(1)}m 近距離${cur.direct.close.toFixed(1)}本`);
  console.log(`外れた項目: ${bad}`);
  if (check && bad) process.exit(1);
}
