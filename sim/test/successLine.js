// サクセス「線を引いてプレー」段階2（画面側）: 線の処理・線で決まる選択・予告と結果の一致・取り消し・見込みの問い合わせ・引き直しの間・結果の言葉
import assert from 'node:assert/strict';
import { shapeLine, pathPoints, lineCoolLeft, evalQueue, lineRunFact, lineFactText, LINE_COOL_SEC, SHAPE } from '../../ui/lineShape.js';
import { lineGesture, orbitCam, RING } from '../../ui/drawShot.js';
import { linePlan, choiceResultText } from '../../ui/successChoice.js';
import { lineBad, LINE_MAX } from '../../engine/line.js';
import { HL, HW } from '../../engine/consts.js';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch, createMatchRunner, choiceOutcomes } from '../success/match.js';
import { MatchSession, HZ } from '../matchSession.js';
import { seedWhere } from './seedSearch.js';

const ok = (name) => console.log(`OK successLine: ${name}`);
let r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;

// 2D（真上から）と 3D（主人公の後ろのカメラ）の画面。screen(ピッチ)→client、ground(client)→ピッチ
const view2d = (ppm) => ({ screen: (x, y) => [x * ppm + 500, y * ppm + 300], ground: (x, y) => ({ x: (x - 500) / ppm, y: (y - 300) / ppm }) });
function view3d(cam, w, h) {
  const norm = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const o = [cam.px, cam.py, cam.pz], f = norm([cam.lx - cam.px, cam.ly - cam.py, cam.lz - cam.pz]), right = norm(cross(f, [0, 1, 0])), up = cross(right, f);
  const t = Math.tan((cam.fov * Math.PI) / 360);
  return {
    screen(x, y, z = 0) { const d = [x - o[0], z - o[1], y - o[2]], n = dot(d, f); return n > 0 ? [w / 2 + dot(d, right) / n / t * (h / 2), h / 2 - dot(d, up) / n / t * (h / 2)] : null; },
    ground(sx, sy) { const a = (sx - w / 2) / (h / 2) * t, b = (h / 2 - sy) / (h / 2) * t, d = f.map((v, i) => v + right[i] * a + up[i] * b), k = -o[1] / d[1]; return k > 0 ? { x: o[0] + d[0] * k, y: o[2] + d[2] * k } : null; },
  };
}
const along = (pts, step = 0.25) => pts.slice(1).flatMap((b, i) => { const a = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n]); });
// 指の点列: ピッチの道筋を画面へ写し、画面で 3px ごと（pointermove の間隔の代わり）に並べる。noise は手ぶれ (px)
function finger(view, hero, pts, noise = 0) {
  const p = along([[0, 0], ...pts]).map(([x, y]) => view.screen(hero.x + x, hero.y + y)), out = [p[0] ?? view.screen(hero.x, hero.y)];
  for (const q of [view.screen(hero.x, hero.y), ...p]) { const l = out.at(-1); const n = Math.max(1, Math.ceil(Math.hypot(q[0] - l[0], q[1] - l[1]) / 3)); for (let k = 1; k <= n; k++) out.push([l[0] + (q[0] - l[0]) * k / n, l[1] + (q[1] - l[1]) * k / n]); }
  return out.map(([x, y], i) => ({ x: x + (noise && i < out.length - 1 ? (rnd() * 2 - 1) * noise : 0), y: y + (noise && i < out.length - 1 ? (rnd() * 2 - 1) * noise : 0), t: i * 12 }));
}
const toLine = (pts) => pts.map((p) => ({ x: p[0], y: p[1] }));
const distTo = (p, line) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - dx * u, p.y - a.y - dy * u); }));
const dense = (line) => along(line.map((p) => [p.x, p.y]), 0.2).map(([x, y]) => ({ x, y }));
const gap = (a, b) => Math.max(...dense(a).map((p) => distTo(p, b)), ...dense(b).map((p) => distTo(p, a)), Math.hypot(a.at(-1).x - b.at(-1).x, a.at(-1).y - b.at(-1).y));

const SHAPES = { straight: [[9, 0]], side: [[0, 8]], angle: [[6, 0], [6, 5]], s: [[3, 2], [6, -2], [9, 0]], long: [[20, 3]] };
{ // 同じ道筋なら、画面の大きさ・2D/3D・攻める向きが違っても、ピッチ上の線の差は 0.5m 以内
  let worst = 0;
  for (const [name, shape] of Object.entries(SHAPES)) {
    const base = [];
    for (const gs of [1, -1]) {
      const hero = { x: gs * 10, y: gs * 4 }, pts = shape.map(([x, y]) => [x * gs, y * gs]);
      const cam = orbitCam(hero, { yaw: Math.atan2(0, gs), pitch: 0.6, dist: 22 }), top = orbitCam(hero, { yaw: Math.atan2(0, gs), pitch: 1.1, dist: 35 });
      for (const view of [view2d(7.6), view2d(3.6), view2d(16), view3d(cam, 844, 390), view3d(cam, 390, 753), view3d(top, 844, 390)]) {
        const line = shapeLine(finger(view, hero, pts), view.ground, hero);
        assert.ok(line.path, `${name}: ${JSON.stringify(line)}`);
        assert.equal(lineBad('dribble', { path: line.path }, hero.x, hero.y), null, name);
        const p = pathPoints(line.path).map((q) => ({ x: q.x * gs, y: q.y * gs }));
        for (const other of base) worst = Math.max(worst, gap(p, other));
        base.push(p);
      }
    }
    assert.ok(worst <= 0.5, `${name}: ${worst.toFixed(2)}m`);
  }
  ok(`画面の大きさ・2D/3D・攻める向きが違っても線の差 ${worst.toFixed(2)}m（0.5m 以内）`);
}
{ // 手ぶれを混ぜたまっすぐな線は、まっすぐのまま
  const hero = { x: 0, y: 0 }, cam = orbitCam(hero, { yaw: 0, pitch: 0.6, dist: 22 });
  let worst = 0, n = 0;
  for (const view of [view2d(7.6), view3d(cam, 844, 390), view3d(cam, 390, 753)]) for (const end of [[9, 0], [0, 8], [7, 6], [10, -3]]) for (let k = 0; k < 10; k++) {
    const line = shapeLine(finger(view, hero, [end], 3), view.ground, hero), p = pathPoints(line.path), ideal = toLine([[0, 0], end]);
    worst = Math.max(worst, ...dense(p).map((q) => distTo(q, ideal))); n = Math.max(n, p.length);
  }
  assert.ok(worst <= 0.5 && n <= 4, `${worst.toFixed(2)}m ${n}点`);
  ok(`手ぶれ ±3px のまっすぐな線はずれ ${worst.toFixed(2)}m・${n}点以内`);
}
{ // でたらめな指の動き（ピッチの端・外を含む）でも、出す線は engine の検査を通る。短ければ「短い」、長ければ上限で切る
  const view = view2d(8);
  let cut = 0, short = 0;
  for (let k = 0; k < 400; k++) {
    const hero = { x: (rnd() * 2 - 1) * HL, y: (rnd() * 2 - 1) * HW }, pts = [];
    let x = 0, y = 0, a = rnd() * 7;
    for (let i = 0, n = 1 + Math.floor(rnd() * 14); i < n; i++) { a += (rnd() - 0.5) * 2.5; x += Math.cos(a) * 2 * rnd(); y += Math.sin(a) * 2 * rnd(); pts.push([x, y]); }
    const line = shapeLine(finger(view, hero, pts, 2), view.ground, hero);
    if (line.short) { short++; assert.ok(line.len < SHAPE.MIN); continue; }
    assert.equal(lineBad('dribble', { path: line.path }, hero.x, hero.y), null);
    assert.ok(line.len >= SHAPE.MIN && line.len <= LINE_MAX);
    if (line.cut) cut++;
  }
  assert.ok(cut > 10 && short > 10);
  ok(`でたらめな線 400本が engine の検査を通る（短すぎ ${short}・上限で切る ${cut}）`);
}

// 線で決まる選択。窓口は 2D と 3D の代わり（goal は 3D だけ）
const surfaceOf = (view, hero) => ({ is3d: false, ground: view.ground, screen: (x, y, h) => view.screen(x, y, h), goal: null, inView: () => true, cam: () => {} });
const HERO = { x: 30, y: 0 }, V = view2d(8), S = surfaceOf(V, HERO);
const mate = { to: 5, x: 38, y: 12, kinds: [{ kind: 'foot', name: '足元', p: 0.8 }, { kind: 'lob', name: '浮き球', p: 0.4 }] };
const CTX = { step: null, defense: false, hero: HERO, gs: 1, targets: [mate], foes: [{ i: 14, x: 22, y: -8 }], ball: { x: 22, y: 8 }, cool: 0, can: { shot: true, pass: true }, names: [] };
const sp = (x, y, t = 500) => { const [a, b] = V.screen(x, y); return { x: a, y: b, t }; };
const drag = (ctx, to, speed = 'mid') => linePlan([sp(HERO.x, HERO.y, 0), sp((HERO.x + to[0]) / 2, (HERO.y + to[1]) / 2, 250), sp(...to)], speed, S, ctx);
{
  assert.deepEqual(drag(CTX, [38.5, 12]).choice, { act: 'pass', aim: 5, kind: 'foot' });
  assert.equal(drag(CTX, [38, 12], 'fast').kind, 'lob');
  assert.equal(drag(CTX, [53, 1]).act, 'shot');
  assert.equal(drag(CTX, [40, -3]).act, 'dribble');
  assert.equal(drag(CTX, [47, 0]).act, 'dribble', 'ゴール前の芝はドリブル');
  assert.equal(drag(CTX, [32, 0]).text, '短すぎます');
  assert.equal(drag({ ...CTX, can: { shot: false, pass: false } }, [38, 12]).act, 'dribble');
  assert.equal(drag({ ...CTX, cool: 4 }, [40, -3]).ok, false);
  assert.equal(drag({ ...CTX, cool: 4 }, [38, 12]).act, 'pass', '引き直しの間はドリブルの線だけ');
  assert.equal(drag({ ...CTX, step: 'dribble' }, [38, 12]).act, 'dribble', 'ボタンで種類を固定');
  assert.equal(drag({ ...CTX, step: 'shot' }, [40, 0]).ok, false);
  const def = { ...CTX, defense: true };
  assert.equal(drag(def, [22, 8]).choice.order, 'press');
  assert.deepEqual([drag(def, [22, -8]).choice.order, drag(def, [22, -8]).choice.opts.j], ['mark', 3]);
  assert.equal(drag(def, [35, 5]).choice.order, 'move');
  ok('丸から引くと、味方の輪=パス・ゴール=シュート・芝=ドリブル（守備は 寄せる・マーク・カバー）');
}
{ // 予告に出た選択と、離した後の選択は同じ。丸に戻して離すと取り消し
  const start = sp(HERO.x, HERO.y), st = { x: start.x, y: start.y };
  let picks = 0, cancels = 0;
  for (let k = 0; k < 600; k++) {
    const ctx = { ...CTX, step: [null, null, null, 'shot', 'pass', 'dribble'][k % 6], defense: k % 7 === 0 };
    if (ctx.defense) ctx.step = null;
    const g = lineGesture((pts, speed) => linePlan(pts, speed, S, ctx), { start: st, width: 844 });
    let x = st.x, y = st.y, t = 0, preview = g.down({ x, y, t });
    assert.deepEqual(preview, { cancel: true, back: false });
    const tx = (rnd() - 0.3) * 300, ty = (rnd() - 0.5) * 300;
    for (let i = 1; i <= 20; i++) { x = st.x + tx * i / 20 + rnd() * 4; y = st.y + ty * i / 20 + rnd() * 4; t += 5 + rnd() * 60; preview = g.move({ x, y, t }); }
    const done = g.up({ x: x + rnd() * 2, y: y + rnd() * 2, t: t + rnd() * 900 });
    assert.strictEqual(done, preview);
    if (done.ok) picks++;
    if (k % 3 === 0) { // そのあと丸へ戻して離す
      g.move({ x: st.x + 200, y: st.y, t: t + 50 }); g.move({ x: st.x + RING - 2, y: st.y, t: t + 100 });
      const back = g.up({ x: st.x + RING - 2, y: st.y, t: t + 120 });
      assert.deepEqual(back, { cancel: true, back: true }); cancels++;
    }
  }
  assert.ok(picks > 100 && cancels === 200);
  ok(`予告と結果が同じ（選べた ${picks}本）・丸に戻すと取り消し`);
}
{ // 見込みの問い合わせは 150ms に1回まで。最後の分は送る。追い越された答えは捨てる
  let now = 1000, timer = null; const sent = [], got = [], waits = [];
  const q = evalQueue((c) => { sent.push([c, now]); return new Promise((res) => waits.push(res)); }, (k, v) => got.push(k), 150, () => now, (f, ms) => { timer = { f, at: now + ms }; return 1; });
  for (let i = 0; i < 40; i++) { q.ask('k' + i, i); now += 10; if (timer && now >= timer.at) { const f = timer.f; timer = null; f(); } }
  now += 200; if (timer) { const f = timer.f; timer = null; f(); }
  assert.ok(sent.every((s, i) => !i || s[1] - sent[i - 1][1] >= 150) && sent.length <= 5 && sent.at(-1)[0] === 39);
  waits.at(-1)('new'); await null; waits[0]('old'); await null; await null;
  assert.deepEqual(got, ['k39']);
  ok('見込みの問い合わせは 0.15秒に1回まで・古い答えは捨てる');
}
{ // 引き直しの間（ドリブルの線だけ）
  const changes = [{ t: 1000, k: 0, type: 'choice', slot: 9, choice: 'dribble', line: { path: [0, 0, 50, 0] } }, { t: 1200, k: 0, type: 'choice', slot: 9, choice: 'pass' }];
  assert.equal(lineCoolLeft(changes, 1000 + 2 * HZ, 9), LINE_COOL_SEC - 2);
  assert.equal(lineCoolLeft(changes, 1000 + LINE_COOL_SEC * HZ, 9), 0);
  assert.equal(lineCoolLeft(changes, 1000, 8), 0);
  ok(`ドリブルの線のあと ${LINE_COOL_SEC}秒は次の線を引けない`);
}
{ // 本物の試合: 画面の線 → 選択の記録 → engine の見込み → 結果の言葉
  assert.equal(lineFactText({ len: 12.1, at: 7.2, reached: false, why: '体を当てられた' }), '12m中7mで体を当てられた');
  assert.equal(choiceResultText({ out: 1, fact: { line: { reached: true } } }), '線の先まで運んだ');
  assert.equal(choiceResultText({ out: 1, fact: { goals: 1, line: { reached: true } } }), 'ゴール！');
  const joined = (sd) => { const s = newSuccess(sd); return joinClub(s, s.offers[0].id); };
  const holdOf = (p) => { const runner = createMatchRunner(p, { choice: true }); let v; do v = runner.advance(); while (!v.choice && !v.finished); return { runner, hold: v.choice }; };
  let seed = 0, reached = 0, lost = 0;
  for (let n = 0; n < 40 && (reached < 1 || lost < 1); n++) {
    seed = seedWhere(seed + 1, (sd) => { const p = prepareMatch(joined(sd)); return p.status === 'start' && !!holdOf(p).hold; }, { max: 80, label: '決定的場面' });
    const p = prepareMatch(joined(seed)), { runner, hold } = holdOf(p), dir = hold.x > 0 ? 1 : -1;
    const view = view2d(8), line = shapeLine(finger(view, hold, [[dir * 10, n % 2 ? 4 : -4]]), view.ground, hold);
    assert.ok(line.path);
    const e = runner.evalChoice({ act: 'dribble', line: { path: line.path } });
    assert.ok(e.keep > 0 && e.keep <= 1 && e.dev > 0);
    const change = runner.choose({ act: 'dribble', line: { path: line.path } });
    assert.deepEqual(change.line.path, line.path);
    const input = { ...p.input, changes: [...p.input.changes, change] };
    const f = lineRunFact(new MatchSession(input, { day: p.day }), change);
    assert.ok(f && f.at >= 0 && f.at <= f.len + 1e-9, JSON.stringify(f));
    if (f.reached) reached++; else { lost++; assert.ok(f.why); }
    assert.match(lineFactText(f), /運んだ|m中\d+mで/);
    assert.equal(choiceOutcomes(input, p.day).length, 1);
  }
  assert.ok(reached && lost, `${reached} ${lost}`);
  ok(`本物の試合で線を選べて、結果の言葉が出る（運びきり ${reached}・途中 ${lost}）`);
}
