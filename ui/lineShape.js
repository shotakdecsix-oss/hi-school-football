// サクセス「線を引いてプレー」段階2: 指の線 → エンジンに渡す線（engine/line.js の line.path）と、その周りの小さな決まり。DOM に触らない（試験からも使う）。
import { HL, HW, I, PHASE, EV } from '../engine/consts.js';
import { HZ } from '../sim/matchSession.js';
import { LINE_MAX, LINE_PTS, LINE_GAP, LN } from '../engine/line.js';

export const SHAPE = {
  PX: 8, M: 0.5, PXM: 1, // 手ぶれ: 直前に残した点から、ピッチで M 以内、または画面で PX 以内の点は捨てる（画面の分は PXM m まで。引いた視点では 8px が 2m になり角がつぶれるため）
  HERO: 1, // 起点（主人公）からこれより近い点は捨てる（丸のどこから引き始めても同じ線になる）
  STEP: 1, TOL: 0.3, // 並べ直す間隔 (m)・直線にまとめる幅 (m)
  MAX: LINE_MAX - 0.2, MIN: 3, // 長さの上限（0.1m に丸めても上限を超えないように手前で切る）と下限 (m)
};
export const LINE_COOL_SEC = 10; // ドリブルの線を引いたあと、次の線を引けない間（試合の中の秒。SHO 2027-01-01）
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lenOf = (p) => p.reduce((n, q, i) => (i ? n + d2(q, p[i - 1]) : 0), 0);

// 道のり step ごとの点に並べ直し、max で切る。最後の点は必ず残す
function resample(p, step, max) {
  const out = [p[0]];
  let s = 0, next = step, cut = false;
  for (let i = 1; i < p.length && !cut; i++) {
    const a = p[i - 1], b = p[i], l = d2(a, b);
    const at = (u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    while (l > 0 && next <= Math.min(s + l, max)) { out.push(at((next - s) / l)); next += step; }
    if (s + l > max + 1e-9) { cut = true; const end = at((max - s) / l); if (d2(out.at(-1), end) > 1e-6) out.push(end); }
    s += l;
  }
  if (!cut && d2(out.at(-1), p.at(-1)) > 1e-6) out.push(p.at(-1));
  return { pts: out, cut };
}
// 折れ線をまとめる（まとめた線から tol 以内の点は消す）
function simplify(p, tol) {
  if (p.length < 3) return p;
  const a = p[0], b = p.at(-1), dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let far = -1, k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[i].x - a.x) * dx + (p[i].y - a.y) * dy) / l2)) : 0;
    const e = Math.hypot(p[i].x - a.x - dx * u, p[i].y - a.y - dy * u);
    if (e > far) { far = e; k = i; }
  }
  return far > tol ? [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)] : [a, b];
}
// 画面の点列（client 座標）→ { path: 0.1m の整数の列（起点 = 主人公）, len, cut }。MIN より短ければ { short: true, len }
// ground(x, y): 画面の点 → ピッチの点（当たらなければ null）
export function shapeLine(screen, ground, hero) {
  const inX = (v) => Math.max(-HL + 0.7, Math.min(HL - 0.7, v)), inY = (v) => Math.max(-HW + 0.7, Math.min(HW - 0.7, v)); // engine が走る時に寄せるのと同じ幅
  const raw = [{ x: hero.x, y: hero.y }];
  let last = null, end = null;
  for (const s of screen) {
    const g = ground(s.x, s.y); if (!g) continue;
    const q = { x: inX(g.x), y: inY(g.y) };
    if (d2(q, raw[0]) < SHAPE.HERO) continue;
    end = q;
    if (last && (d2(q, last.q) <= SHAPE.M || (Math.hypot(s.x - last.s.x, s.y - last.s.y) <= SHAPE.PX && d2(q, last.q) <= SHAPE.PXM))) continue;
    last = { s, q }; raw.push(q);
  }
  if (end && d2(end, raw.at(-1)) > SHAPE.M) raw.push(end);
  if (raw.length < 2) return { short: true, len: 0 };
  const { pts, cut } = resample(raw, SHAPE.STEP, SHAPE.MAX);
  let p = pts;
  for (let n = 0; n < 2; n++) p = p.map((q, i) => (i && i < p.length - 1 ? { x: (p[i - 1].x + q.x + p[i + 1].x) / 3, y: (p[i - 1].y + q.y + p[i + 1].y) / 3 } : q));
  let tol = SHAPE.TOL, out = simplify(p, tol);
  while (out.length > LINE_PTS) { tol *= 1.3; out = simplify(p, tol); }
  const r = out.map((q) => ({ x: Math.round(q.x * 10), y: Math.round(q.y * 10) })), keep = [r[0]], gap = LINE_GAP * 10;
  for (let i = 1; i < r.length; i++) {
    if (d2(r[i], keep.at(-1)) >= gap) keep.push(r[i]);
    else if (i === r.length - 1 && keep.length > 1) { keep.pop(); if (d2(r[i], keep.at(-1)) >= gap) keep.push(r[i]); }
  }
  const len = lenOf(keep) / 10;
  if (keep.length < 2 || len < SHAPE.MIN) return { short: true, len };
  return { path: keep.flatMap((q) => [q.x, q.y]), len, cut };
}
export const pathPoints = (path) => Array.from({ length: path.length / 2 }, (_, i) => ({ x: path[2 * i] / 10, y: path[2 * i + 1] / 10 }));

// 直前に引いたドリブルの線から、次の線を引けるまでの残り秒（引けるなら 0）。changes は試合の入力の記録
export function lineCoolLeft(changes, t, slot) {
  const last = (changes ?? []).findLast((c) => c.type === 'choice' && c.k === 0 && c.slot === slot && c.line && c.t <= t);
  return last ? Math.max(0, Math.ceil(LINE_COOL_SEC - (t - last.t) / HZ)) : 0;
}

// 見込みの問い合わせ: gap ms に1回まで（最後の分は必ず送る）。追い越された古い答えは捨てる
export function evalQueue(send, done, gap = 150, now = () => Date.now(), later = setTimeout) {
  let wait = null, timer = null, sent = -Infinity, serial = 0, shown = 0, asked = '';
  const fire = () => {
    timer = null; if (!wait) return;
    const { key, cand } = wait, n = ++serial; wait = null; sent = now();
    Promise.resolve(send(cand)).then((v) => { if (n > shown) { shown = n; done(key, v); } }).catch(() => {});
  };
  return {
    ask(key, cand) {
      if (key === asked) return;
      asked = key; wait = { key, cand };
      if (timer === null) { const left = sent + gap - now(); if (left <= 0) fire(); else timer = later(fire, left); }
    },
    reset() { wait = null; asked = ''; shown = serial; },
  };
}

// 引いた線がどこまで運べたか（結果の言葉用）。session: change の入力で作った新しい MatchSession（ここで進める）
// 戻り { len, at（運んだ道のり m）, reached, why }。線が始まらなければ null
export function lineRunFact(session, change) {
  const i = change.k * 11 + change.slot, len = lenOf(pathPoints(change.line.path));
  session.advance(change.t);
  const from = session.match.log.length, mine = (own) => own >= 0 && (own < 11) === (i < 11);
  let s = -1;
  for (let t = change.t + 1; t <= change.t + LN.TMAX + 2; t++) {
    session.advance(t);
    const m = session.match, own = m.N[I.OWN], live = m.N[I.PHASE] === PHASE.LIVE;
    if (own === i && live && m.N[I.GOT] <= change.t && m.tgt[i] >= 0) { s = m.tgt[i] / 100; continue; }
    if (s < 0) return null;
    const ev = m.log.slice(from), has = (type) => ev.some((e) => e[1] === type);
    let why = null;
    if (has(EV.FOUL)) why = 'ファウルで止まった';
    else if (has(EV.OUT)) why = 'ボールが外へ出た';
    else if (has(EV.HALF) || has(EV.FULL)) why = '笛が鳴った';
    else if (own === i && live && m.tgt[i] < 0) { if (s >= len - 1.7) return { len, at: len, reached: true, why: '' }; why = '止まった'; }
    else if (m.N[I.STUM + i] > m.t) why = '体を当てられた';
    else {
      let next = own;
      for (let u = t + 1; next < 0 && u <= t + 40; u++) { session.advance(u); next = session.match.N[I.OWN]; }
      why = next >= 0 && !mine(next) ? '奪われた' : 'ボールがこぼれた';
    }
    return { len, at: Math.min(s, len), reached: false, why };
  }
  return null;
}
export const lineFactText = (f) => (f.reached ? '線の先まで運んだ' : `${Math.round(f.len)}m中${Math.round(f.at)}mで${f.why}`);
