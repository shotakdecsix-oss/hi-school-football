// 3Dモーションの調査（描画のための道具。エンジンは読むだけ・試合の結果に影響しない）。
// 試合のコマ（frameLite）と出来事の記録から、描画で表したい場面（GK・空中のボール・全般）の頻度を数え、確認ページ用の例を出す。
// あわせて、render/view3d.js の先読み（lookKick・lookTrap・lookGK・lookTackle・lookAir・lookBump）と同じ閾値で
// 「いまの描画がどの動きを出すか」を数え、記録から分かる本当の出来事と並べる（描画の判定を変えたら、ここも合わせる）。
// 使い方: node tools/motionscan.js [試合数=10] [最初の種=1] [--out 例.json]
//   例.json は tools/motionlab.html（確認ページ）と tools/motionshots.mjs（連続コマの撮影）が読む場面の一覧。
import { createMatch, stepMatch, frameLite } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV, SP, HL, DT } from '../engine/consts.js';
import { predictShot } from '../render/gkdive.js';
import { AP, airTouch, planAir } from '../render/airplay.js';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2), outAt = args.indexOf('--out');
const OUT = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
const NM = +args[0] || 10, S0 = +args[1] || 1;
const GKS = [0, 11], isGK = (i) => i === 0 || i === 11, teamOf = (i) => (i < 11 ? 0 : 1);
const cnt = {}, add = (k, v = 1) => { cnt[k] = (cnt[k] || 0) + v; };
const ex = {}, keep = (k, o, n = 6) => { (ex[k] ||= []); if (ex[k].length < n) ex[k].push(o); };
const hist = {}, put = (k, v) => { (hist[k] ||= []).push(v); };

function capture(seed) {
  const m = createMatch(sampleInput(seed, {})), cap = 130000;
  const X = new Float32Array(cap * 44), B = new Float32Array(cap * 3), O = new Int8Array(cap), DN = new Uint8Array(cap * 22), FC = new Float32Array(cap * 22);
  let T = 0;
  const rec = (f) => { const t = f.t; X.set(f.xy, t * 44); B.set(f.ball, t * 3); O[t] = f.own; DN.set(f.dn, t * 22); if (f.face) FC.set(f.face, t * 22); T = t + 1; };
  rec(frameLite(m));
  while (stepMatch(m)) rec(frameLite(m));
  return { T, X, B, O, DN, FC, log: m.log };
}

function scan(seed) {
  const { T, X, B, O, DN, FC, log } = capture(seed);
  const px = (t, i) => X[t * 44 + 2 * i], py = (t, i) => X[t * 44 + 2 * i + 1];
  const bx = (t) => B[t * 3], by = (t) => B[t * 3 + 1], bz = (t) => B[t * 3 + 2];
  const vel = (t) => [(bx(t) - bx(t - 1)) / DT, (by(t) - by(t - 1)) / DT, (bz(t) - bz(t - 1)) / DT];
  const dB = (t, i) => Math.hypot(px(t, i) - bx(t), py(t, i) - by(t));
  const nearest = (t, r, skip = -1) => { let bi = -1, bd = r; for (let i = 0; i < 22; i++) { if (i === skip) continue; const d = dB(t, i); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };
  const evAt = new Map(); for (const e of log) { if (!evAt.has(e[0])) evAt.set(e[0], []); evAt.get(e[0]).push(e); }
  const near = (t0, t1, f) => { for (let t = t0; t <= t1; t++) for (const e of evAt.get(t) || []) if (f(e)) return e; return null; };
  const spd = (t, i) => Math.hypot(px(t, i) - px(t - 1, i), py(t, i) - py(t - 1, i)) / DT;
  const frm = (t) => ({ t, ball: B.subarray(t * 3, t * 3 + 3), own: O[t], xy: X.subarray(t * 44, t * 44 + 44) }); // render/airplay.js へ渡すコマ
  const restartAt = new Set(); for (const e of log) if (e[1] === EV.RESTART || e[1] === EV.GOAL || e[1] === EV.HALF) for (let d = -1; d <= 2; d++) restartAt.add(e[0] + d);
  // ---- 1. ボールの速さが急に変わった瞬間（描画の lookKick・lookTouch と同じ量）を、記録の上の本当の出来事に分ける ----
  let lastTeam = -1; // 最後に触ったチーム（保持・触った人から）。GKの手・足の区別に使う
  const lastTeamAt = new Int8Array(T).fill(-1);
  const kicks = []; // 本当の蹴り（保持者が離した・自由なボールを蹴り返した）
  const kickEnd = new Float32Array(22).fill(-1e9); // 描画の蹴りの動きが続く間（同じ選手には重ねない）
  for (let E = 2; E < T; E++) {
    if (O[E] >= 0) lastTeam = teamOf(O[E]);
    lastTeamAt[E] = lastTeam;
    if (restartAt.has(E)) continue;
    const v1 = vel(E - 1), v2 = vel(E), s1 = Math.hypot(v1[0], v1[1]), s2 = Math.hypot(v2[0], v2[1]);
    if (s1 > 45 || s2 > 45) continue; // 置き直し（再開・前後半）
    const dv = Math.hypot(v2[0] - v1[0], v2[1] - v1[1]), h1 = bz(E - 1), holder = O[E - 1];
    // 保持者が離したか（エンジンは蹴った tick に保持を外し、球は次の tick から動く）
    const rel = holder >= 0 && O[E] < 0 ? holder : holder < 0 && O[E - 2] >= 0 && dB(E - 1, O[E - 2]) < 1.0 ? O[E - 2] : -1;
    let kind;
    if (holder >= 0 && O[E] === holder) kind = 'carry';
    else if (holder >= 0 && O[E] >= 0) kind = 'steal';
    else if (holder < 0 && O[E] >= 0) kind = 'control';
    else if (rel >= 0) kind = 'release';
    else if (h1 < 0.6 && v1[2] < 0 && v2[2] > 0 && v1[0] * v2[0] + v1[1] * v2[1] > 0.9 * s1 * s2) kind = 'bounce';
    else kind = 'loose';
    if (kind === 'carry') { const a0 = bx(E - 1) - px(E - 1, holder), a1 = by(E - 1) - py(E - 1, holder), b0 = bx(E) - px(E, holder), b1 = by(E) - py(E, holder), j = Math.hypot(b0 - a0, b1 - a1); add('carryTicks'); if (j > 0.15) { add('carryJump'); put('carryJump.m', j); if (j > 0.6) keep('carry_jump', { seed, t: E, who: holder, j: +j.toFixed(2) }); } }
    // 描画の判定（view3d.js）: 蹴り = dv>3.5・高さ0.85以下（腰の高さ H_CHEST までは、空中の競り合いでなければ高いボレー）・保持者（いれば）か最寄りが 1.6m 以内
    let bi = -1;
    if (holder >= 0) bi = dB(E - 1, holder) < 1.6 ? holder : -1; else bi = nearest(E - 1, 1.6)[0];
    if (dv > 3.5 && (h1 <= 0.85 || (h1 <= AP.H_CHEST && !airTouch(frm(E - 2), frm(E - 1), frm(E)))) && bi >= 0 && E > kickEnd[bi] && O[E] < 0) { // 保持が続く・受ける・奪う瞬間は蹴りにしない（2026-12-01 の①から）
      const short = s2 < 14 && v2[2] < 2.5; kickEnd[bi] = E + 3 + (short ? 3.2 : 4.8);
      add('drawKick'); add('drawKick.' + kind); if (kind === 'control') add('drawKick.control.' + (bi === O[E] ? 'receiver' : 'other'));
    } // ドリブルのタッチは、球の速さの変化からでなく歩調から作る（render/ballview.js。数は tools/ballcheck.js）
    if (dv > 3.5) add('impulse.' + kind);
    // 本当の蹴り: 保持者が離した（release）・自由なボールを触って向きが変わった（loose）
    if (dv > 3.5 && (kind === 'release' || kind === 'loose')) {
      const [ni, nd] = rel >= 0 ? [rel, dB(E - 1, rel)] : nearest(E - 1, 2.4);
      if (ni < 0) add('kick.noToucher');
      else {
        const shot = near(E - 2, E + 1, (e) => e[1] === EV.SHOT && e[3] === ni);
        kicks.push({ E, who: ni, d: nd, h1, s1, s2, vz: v2[2], hold: rel >= 0, shot: !!shot, drawKick: dv > 3.5 && h1 <= 0.85 && bi === ni, team: teamOf(ni) });
      }
    }
    if (kind === 'steal') add('steal');
  }
  // 受ける（自由なボール → 保持）。描画が出す動き（蹴り・トラップ）と、球の高さ・吸い付き（1tickで足元へ移る距離）
  for (let E = 2; E < T; E++) {
    if (O[E] < 0 || O[E - 1] >= 0 || restartAt.has(E)) continue;
    const r = O[E], v1 = vel(E - 1), v2 = vel(E), s1 = Math.hypot(v1[0], v1[1]); if (s1 > 45) continue;
    const dv = Math.hypot(v2[0] - v1[0], v2[1] - v1[1]), h1 = bz(E - 1), hh = Math.max(h1, bz(E));
    const snap = Math.hypot(bx(E) - bx(E - 1), by(E) - by(E - 1)), drop = h1 - bz(E);
    const cls = hh > 1.5 ? 'head' : hh > 0.9 ? 'chest' : hh > 0.3 ? 'thigh' : 'foot';
    if (isGK(r)) {
      const hands = lastTeamAt[E - 1] !== teamOf(r) || !!near(E - 2, E + 1, (e) => e[1] === EV.SAVE && e[3] === r);
      add('gk.receive.' + (hands ? 'hands' : 'feet')); if (hands) { add('gk.catch.' + cls); keep('gk_catch_' + cls, { seed, t: E, who: r, h: +hh.toFixed(2), s1: +s1.toFixed(1) }); }
      continue;
    }
    add('recv'); add('recv.' + (s1 > 3 ? 'moving' : 'slow'));
    if (s1 <= 3) continue; // 描画の lookTrap は飛んできた球（3m/s 超）だけ
    add('recv.' + cls); put('recv.snap.' + cls, snap); if (drop > 0.3) add('recv.drop>0.3.' + cls);
    const bi = nearest(E - 1, 1.6)[0], kicked = dv > 3.5 && h1 <= 0.85 && bi >= 0;
    const shown = kicked ? (bi === r ? 'kick(receiver)' : 'kick(other)') : 'trap';
    add('recvShown.' + cls + '.' + shown);
    keep('recv_' + cls, { seed, t: E, who: r, h: +hh.toFixed(2), s1: +s1.toFixed(1), shown });
  }
  // 蹴りの種類（高さ・浮き球・GK・再開）
  for (const k of kicks) {
    const cls = k.h1 > 1.5 ? 'head' : k.h1 > 0.85 ? 'chest' : k.h1 > 0.45 ? 'volley' : k.h1 > 0.2 ? 'half' : 'ground';
    const lofted = k.vz > 3, fast = k.s2 > 20;
    add('kick.' + cls); if (lofted) add('kick.' + cls + '.lofted'); if (k.shot) add('kick.' + cls + '.shot');
    if (!k.drawKick) add('kick.' + cls + '.noDraw');
    if (cls === 'volley' || cls === 'half') keep('kick_' + cls, { seed, t: k.E, who: k.who, h: +k.h1.toFixed(2), s2: +k.s2.toFixed(1), shot: k.shot });
    if (cls === 'head') keep('kick_head', { seed, t: k.E, who: k.who, h: +k.h1.toFixed(2), shot: k.shot });
    if (cls === 'chest') keep('kick_chest', { seed, t: k.E, who: k.who, h: +k.h1.toFixed(2), s2: +k.s2.toFixed(1), shot: k.shot });
    if (cls === 'ground' && lofted && k.hold && !isGK(k.who)) keep('kick_lofted', { seed, t: k.E, who: k.who, vz: +k.vz.toFixed(1), s2: +k.s2.toFixed(1) });
    if (cls === 'ground' && k.shot && fast) keep('kick_shot', { seed, t: k.E, who: k.who, s2: +k.s2.toFixed(1) });
    if (isGK(k.who)) {
      const rs = near(k.E - 400, k.E, (e) => e[1] === EV.RESTART && e[3] === k.who && e[2] === SP.GKICK);
      const gkick = rs && !kicks.some((o) => o.E > rs[0] && o.E < k.E);
      add('gk.kick.' + (gkick ? 'goalkick' : k.hold ? 'fromHold' : 'firstTime') + (lofted ? '.lofted' : '.ground'));
    }
  }
  // ---- 2. 空中の球の動き（view3d.js の lookAir＝render/airplay.js の airTouch。2026-12-02 の③）: 本当に触った（速さが変わった・頭で受けた）ときだけ ----
  // 役: hit＝触った・duel＝空中の競り合い（両チームの1人ずつ。勝者はコマに無い）・trap＝頭で受けた・rival＝受けた選手と競った相手。種類: head・chest
  for (let E = 2; E < T; E++) {
    if (restartAt.has(E)) continue;
    const o = airTouch(frm(E - 2), frm(E - 1), frm(E)); if (!o) continue;
    for (const r of o.list) {
      const kind = o.h > AP.H_HEAD ? 'head' : 'chest', t1 = o.trap ? E : E - 1, A = planAir(o, r, { x: px(t1, r.i), z: py(t1, r.i), h: FC[t1 * 22 + r.i], sy: 1, sx: 1 }, o.tc - 0.2);
      add('air.' + r.role + '.' + kind); if (kind === 'head') put('air.jump.' + r.role, A.J);
      keep('air_' + r.role + '_' + kind, { seed, t: E, who: r.i, h: +o.h.toFixed(2) });
    }
  }
  // 空中の競り合い（頭・胸の高さの自由なボールに、両チームの選手が 1.8m 以内）
  for (const k of kicks) if (k.h1 > 0.9) { let opp = 0; for (let i = 0; i < 22; i++) if (teamOf(i) !== k.team && dB(k.E - 1, i) < 1.8) opp++; if (opp) { add('aerialContest'); keep('aerial_contest', { seed, t: k.E, who: k.who, h: +k.h1.toFixed(2) }); } }
  // ---- 3. タックル（lookTackle）・体のぶつかり（lookBump）・倒れ ----
  for (let E = 3; E < T; E++) {
    const a = O[E]; if (a < 0) continue;
    let b = -1; for (let t = E - 1; t >= E - 3 && b < 0; t--) if (O[t] >= 0) b = O[t];
    if (b < 0 || teamOf(a) === teamOf(b) || O[E - 1] === a) continue;
    const d = Math.hypot(px(E, a) - px(E, b), py(E, a) - py(E, b));
    if (d < 1.8) { add('drawSlide'); add('drawSlide.' + (O[E - 1] === b ? 'steal' : 'loose')); keep('slide', { seed, t: E, who: a, d: +d.toFixed(2) }); }
  }
  for (let E = 2; E < T; E += 1) {
    for (let i = 1; i < 11; i++) for (let j = 12; j < 22; j++) {
      const d2 = Math.hypot(px(E, i) - px(E, j), py(E, i) - py(E, j)); if (d2 > 0.75) continue;
      const d1 = Math.hypot(px(E - 1, i) - px(E - 1, j), py(E - 1, i) - py(E - 1, j));
      if ((d1 - d2) / DT >= 1.5) add('drawBump');
    }
  }
  for (let t = 1; t < T; t++) for (let i = 0; i < 22; i++) if (DN[t * 22 + i] && !DN[(t - 1) * 22 + i]) { add('down'); keep('down', { seed, t, who: i }); }
  // ---- 4. GK: シュート・保持・飛び出し ----
  for (const e of log) {
    if (e[1] !== EV.SHOT) continue;
    const t0 = e[0]; if (t0 + 6 >= T) continue;
    const a = [bx(t0 + 2), by(t0 + 2), bz(t0 + 2)], b = [bx(t0 + 6), by(t0 + 6), bz(t0 + 6)];
    const g0 = predictShot(a, b, t0 + 2, t0 + 6, 0); if (!g0 || !g0.onTarget) { add('shot.offTarget'); continue; }
    const gi = (1 - e[2]) * 11, pr = predictShot(a, b, t0 + 2, t0 + 6, px(t0 + 2, gi)); if (!pr) continue;
    const h = FC[(t0 + 2) * 22 + gi], P = pr.pass, lat = -(P.x - px(t0 + 2, gi)) * Math.sin(h) + (P.z - py(t0 + 2, gi)) * Math.cos(h);
    const tA = Math.min(T - 1, t0 + 2 + Math.round(pr.tg / DT)), moved = Math.hypot(px(tA, gi) - px(t0, gi), py(tA, gi) - py(t0, gi));
    const goal = near(t0, t0 + 80, (x) => x[1] === EV.GOAL && x[2] === e[2]), save = near(t0, t0 + 80, (x) => x[1] === EV.SAVE && x[3] === gi);
    let res = goal ? 'goal' : save ? 'save' : 'other';
    if (save && !goal) { const ts = save[0]; const own = [0, 1, 2, 3].some((d) => O[ts + d] === gi); const corner = near(ts, ts + 60, (x) => x[1] === EV.RESTART && x[2] === SP.CORNER); res = own ? 'catch' : corner ? 'corner' : 'parry'; }
    const side = Math.abs(lat) >= 1 ? 'lateral' : 'front', hc = P.h > 1.5 ? 'high' : P.h > 0.6 ? 'mid' : 'low';
    add('shotOn'); add('shotOn.' + res); add('shotOn.' + side); add('shotOn.' + side + '.' + hc); put('shotOn.gkMoved', moved);
    keep('gk_' + res + '_' + side, { seed, t: t0, who: gi, lat: +lat.toFixed(2), h: +P.h.toFixed(2), tt: +pr.tg.toFixed(2) }, 4);
    // 触ったが止めきれない（記録なし）: GK のそばで向きが変わった
    if (!save) { for (let E = t0 + 2; E < Math.min(T, t0 + 40); E++) { const v1 = vel(E - 1), v2 = vel(E), dv = Math.hypot(v2[0] - v1[0], v2[1] - v1[1]); if (dv > 3.5 && dB(E - 1, gi) < 2.2) { add('shotOn.gkTouchNoSave'); break; } } }
  }
  for (const gi of GKS) { // 保持の区間
    let t = 1;
    while (t < T) {
      if (O[t] !== gi) { t++; continue; }
      const t0 = t; while (t < T && O[t] === gi) t++;
      const dur = (t - t0) * DT, rs = near(t0 - 1, t0 + 1, (e) => e[1] === EV.RESTART && e[3] === gi);
      const hands = !rs && (lastTeamAt[t0 - 1] !== teamOf(gi) || !!near(t0 - 3, t0 + 1, (e) => e[1] === EV.SAVE && e[3] === gi));
      const how = rs ? (rs[2] === SP.GKICK ? 'goalkick' : 'restart') : hands ? 'hands' : 'feet';
      add('gk.hold.' + how); add('gk.holdSec.' + how, dur); put('gk.holdSec.' + how, dur);
      if (how === 'hands') { const rel = kicks.find((k) => k.who === gi && k.E >= t && k.E <= t + 2); add('gk.handsRelease.' + (rel ? (rel.vz > 3 ? 'lofted' : 'ground') : 'lost')); keep('gk_hands', { seed, t: t0, who: gi, sec: +dur.toFixed(1), out: rel ? (rel.vz > 3 ? 'lofted' : 'ground') : 'lost', end: t }); }
      if (how === 'goalkick') keep('gk_goalkick', { seed, t: t0, who: gi, end: t });
    }
  }
  // 自由なボールを、GKが触って向きを変えた（シュート以外＝パンチ・はじく）
  for (const k of kicks) if (isGK(k.who) && !k.hold && !near(k.E - 3, k.E + 1, (e) => e[1] === EV.SAVE)) { add('gk.deflect.' + (k.h1 > 0.9 ? 'high' : 'low')); keep('gk_deflect', { seed, t: k.E, who: k.who, h: +k.h1.toFixed(2) }); }
  // GKが構える場面（相手が保持して、ボールが自陣ゴールから 30m 以内）・1対1（相手の保持者がゴールから 16m 以内で、最も近い守備がGK）
  for (const gi of GKS) {
    let in11 = false;
    for (let t = 1; t < T; t += 2) {
      const o = O[t]; if (o < 0 || teamOf(o) === teamOf(gi)) { in11 = false; continue; }
      const goalX = Math.sign(px(t, gi)) * HL || HL, d = Math.hypot(bx(t) - goalX, by(t));
      if (d < 30) { add('gk.readyTicks', 2); put('gk.readySpeed', spd(t, gi)); }
      let nd = 1e9, ni = -1; for (let j = 0; j < 22; j++) { if (teamOf(j) !== teamOf(gi)) continue; const dd = Math.hypot(px(t, j) - px(t, o), py(t, j) - py(t, o)); if (dd < nd) { nd = dd; ni = j; } }
      const one = d < 16 && ni === gi;
      if (one && !in11) { add('gk.oneOnOne'); keep('gk_1v1', { seed, t, who: gi, att: o }); }
      in11 = one;
    }
  }
  // ---- 5. 再開（投げ入れ・CK・FK・ゴールキック）: 再開の記録から蹴るまで ----
  for (const e of log) {
    if (e[1] !== EV.RESTART) continue;
    let t = e[0] + 2; while (t < T && Math.hypot(...vel(t).slice(0, 2)) < 1 && t < e[0] + 600) t++;
    const tOut = log.filter((x) => x[0] <= e[0] && x[0] > e[0] - 400 && (x[1] === EV.OUT || x[1] === EV.FOUL || x[1] === EV.OFFSIDE || x[1] === EV.GOAL)).pop();
    if (tOut) put('restartPause.' + ['', 'throw', 'goalkick', 'corner', 'ifk', 'dfk', 'pen'][e[2]], (e[0] - tOut[0]) * DT);
    const name = ['', 'throw', 'goalkick', 'corner', 'ifk', 'dfk', 'pen'][e[2]];
    add('restart.' + name); put('restartWait.' + name, (t - e[0]) * DT); keep('restart_' + name, { seed, t: e[0], who: e[3], kickAt: t }, 3);
  }
  // ---- 6. 走り（外野手）: 速さの帯・急な加減速・切り返し・後ろ向き・横向き・止まっている時間 ----
  for (let t = 11; t < T; t += 4) {
    for (let i = 0; i < 22; i++) {
      if (isGK(i)) continue;
      const vx = (px(t, i) - px(t - 1, i)) / DT, vy = (py(t, i) - py(t - 1, i)) / DT, s = Math.hypot(vx, vy);
      if (s > 15) continue;
      add('run.n'); add('run.' + (s < 0.3 ? 'stand' : s < 2 ? 'walk' : s < 4 ? 'jog' : s < 6 ? 'run' : 'sprint'));
      const ux = (px(t - 10, i) - px(t - 11, i)) / DT, uy = (py(t - 10, i) - py(t - 11, i)) / DT, u = Math.hypot(ux, uy);
      if (Math.abs(s - u) / 0.5 > 4) add('run.hardAccel'); // 0.5秒で 2m/s 超の加減速
      if (s > 2 && u > 2 && (vx * ux + vy * uy) / (s * u) < 0) add('run.turn180'); // 0.5秒で向きが 90° 超変わる
      const f = FC[t * 22 + i]; if (s > 1.5) { const c = (vx * Math.cos(f) + vy * Math.sin(f)) / s; add(c < -0.5 ? 'run.back' : c < 0.5 ? 'run.side' : 'run.fwd'); }
    }
  }
  for (const e of log) if (e[1] === EV.GOAL) add('goal');
  add('matches'); add('minutes', T * DT / 60);
}

const t0 = Date.now();
for (let s = S0; s < S0 + NM; s++) scan(s);
const per = (k) => (cnt[k] || 0) / NM, f1 = (x) => (Math.round(x * 10) / 10).toString();
const q = (a, p) => { if (!a || !a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const keys = Object.keys(cnt).sort();
console.log(`試合 ${NM}（種 ${S0}〜）・1試合 平均 ${f1(per('minutes'))} 分・${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
console.log('項目\t1試合あたり');
for (const k of keys) if (k !== 'matches' && k !== 'minutes') console.log(`${k}\t${f1(per(k))}`);
console.log('\n分布（中央値・90%）');
for (const k of Object.keys(hist).sort()) console.log(`${k}\tn=${hist[k].length}\t${f1(q(hist[k], 0.5))}\t${f1(q(hist[k], 0.9))}`);
if (OUT) { writeFileSync(OUT, JSON.stringify(ex, null, 1)); console.log('例: ' + OUT); }
