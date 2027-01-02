// 試合中の選択（B29 決定的場面・B64 S-a「指示」ボタン）の画面。観戦中、主人公がボールを持ったとき、試合が止まり、ここで選ぶ。
// 1段目: 指で視点を動かして、プレーの種類を選ぶ。2段目: その視点のまま、光る丸から線を引き、指を離すと決まる。
// hold はエンジンの場面の情報（docs/design/b29-choice-api.md。cands・all）。cands が null の種類は出さない。
// 見込みはエンジンの choiceEval（実行と同じ式）を worker 経由で呼んで出す。純関数は DOM に触らない（試験からも使う）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { HL, HW, GOAL_HW, GOAL_H, PA_D, PA_HW, GA_D, GA_HW } from '../engine/consts.js';
import { attackSign } from '../render/attackdir.js';
import { DrawLayer, orbitCam, fitPassCam, aimOfLine, passFromLine } from './drawShot.js';
import { shapeLine, pathPoints, lineCoolLeft, lineFactText, evalQueue } from './lineShape.js';

const KIND = { shot: 'シュート', pass: 'パス', dribble: 'ドリブル', other: 'クリアなど' };
const pct = (p) => `${Math.round(p * 100)}%`;
const goalDist = (x, y, gx) => Math.round(Math.sqrt((gx - x) * (gx - x) + y * y));
export const SHOT_KINDS = [['normal', 'ふつう'], ['power', '強く'], ['place', '丁寧に']];
export const PASS_KIND_NAME = { foot: '足元', space: 'スペースへ', lob: '浮き球' };
// 名前は画面で見た左右（撃つ側から見て y×攻める向き が正の側が右）
export const DRIBBLE_DIRS = ['前', '前右', '前左', '右', '左', '後右', '後左'];
// ゴールの6分割（撃つ側から見る。aim = 行×3+列。行 0=下・1=上、列 0=右・1=中・2=左）。表示は上段（3〜5）が先
export const SHOT_CELLS = [[3, '右上'], [4, '中上'], [5, '左上'], [0, '右下'], [1, '中下'], [2, '左下']];
// 升の角をピッチ座標で返す。aimOfLine と同じ左右・2D の上下判定を使う。
export function shotCellPoints(aim, gs, is3d) {
  const gx = gs * HL, third = 2 * GOAL_HW / 3, c = aim % 3, r = aim >= 3 ? 1 : 0;
  const u = -GOAL_HW + third * c, h = r * GOAL_H / 2, y = (v) => -v * gs;
  if (is3d) return [[gx, y(u), h], [gx, y(u + third), h], [gx, y(u + third), h + GOAL_H / 2], [gx, y(u), h + GOAL_H / 2]];
  const a = gx + gs * (r ? 1 : -3), b = gx + gs * (r ? 4 : 1);
  return [[a, y(u), 0], [a, y(u + third), 0], [b, y(u + third), 0], [b, y(u), 0]];
}


// 選んだあとに出す結果の言葉。採点（r.out）は変えず、記録から分かる事実があればそれを書く
export function choiceResultText(r) {
  const f = r.fact ?? {};
  if (f.goals > 0) return 'ゴール！';
  if (f.ast > 0) return 'アシスト！';
  if (f.sot > 0) return f.saved ? '枠内！ GKが止めた' : '枠内！';
  if (f.line) return lineFactText(f.line); // 引いた線がどこまで運べたか
  return r.out > 0 ? '成功！' : r.out < 0 ? '失敗…' : '結果なし';
}

// 画面に出す1段目の候補の一覧（DOM に触らない。試験からも使う）。half: いまの区間（攻める向き）。players: 自チームの持ち場ごとの選手（名前）
export function choiceOptions(hold, half, players = []) {
  const out = [], c = hold.cands, gx = attackSign(half) * HL;
  if (c.shot) out.push({ choice: 'shot', label: 'シュート', detail: `決まる見込み ${pct(c.shot.xg)}` });
  if (c.pass) {
    const kind = c.pass.cross ? 'クロス' : c.pass.through ? 'スルーパス' : c.pass.lob ? '浮き球' : 'パス';
    const to = players[c.pass.to]?.name ?? `${c.pass.to}番の持ち場`;
    out.push({ choice: 'pass', label: 'パス', detail: `${kind} → ${to}・成功の見込み ${pct(c.pass.p)}` });
  }
  if (c.dribble) {
    const from = goalDist(hold.x, hold.y, gx), to = goalDist(c.dribble.x, c.dribble.y, gx);
    out.push({ choice: 'dribble', label: 'ドリブル', detail: `${Math.round(c.dribble.dist)}m 運ぶ・ゴールまで ${from}m → ${to}m` });
  }
  out.push({ choice: 'auto', label: 'おまかせ', detail: `本人の判断（${KIND[hold.auto] ?? '—'}）。評価には数えません` });
  return out;
}
// パスの受け手の一覧: hold.all.passes を受け手（持ち場）ごとにまとめる。[{ to, kinds: [{ kind, name, p, cross }], p: 最良の成功率 }]（持ち場の順）
export function passTargets(hold) {
  const by = new Map();
  for (const x of hold.all?.passes ?? []) {
    if (!by.has(x.to)) by.set(x.to, []);
    by.get(x.to).push({ kind: x.kind, name: x.kind === 'lob' && x.cross ? 'クロス' : PASS_KIND_NAME[x.kind], p: x.p, cross: x.cross });
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([to, kinds]) => ({ to, kinds, p: Math.max(...kinds.map((k) => k.p)) }));
}
// ドリブルの向き: hold.all.dribbles に名前を付ける。[{ aim, name, x, y, dist, keep }]
export const dribbleDirs = (hold) => (hold.all?.dribbles ?? []).map((d) => ({ ...d, name: DRIBBLE_DIRS[d.aim] }));
// エンジンの最良のパスの種類（受け手は cands.pass.to）。選べる種類の中で、最良の候補に合わせる
export function bestPassKind(hold) {
  const c = hold.cands.pass;
  if (!c) return null;
  const want = c.lob ? 'lob' : c.through ? 'space' : 'foot', ks = passTargets(hold).find((t) => t.to === c.to)?.kinds ?? [];
  return ks.some((k) => k.kind === want) ? want : ks[0]?.kind ?? null;
}
// 見込みの文（choiceEval の戻り値から）。approx のときは「見込み（近似）」
export function evalText(ev) {
  if (!ev) return '';
  const head = ev.approx ? '見込み（近似）' : '見込み';
  if (ev.act === 'shot') {
    const gk = ev.gk ? `／GK ${ev.gk.margin > 0 ? '届く見込み' : '届きにくい'}（届く範囲 ${ev.gk.reach.toFixed(1)}m・狙いまで ${ev.gk.dist.toFixed(1)}m）` : '';
    return `${head}：枠内 ${pct(ev.pFrame)}・この升 ${pct(ev.pCell)}${gk}`;
  }
  if (ev.act === 'pass') return `${head}：成功 ${pct(ev.p)}`;
  if (ev.act === 'dribble') return ev.keep === undefined ? '' : `${head}：運びきる ${pct(ev.keep)}`;
  return '';
}
// ピッチの縮図（上から見る。攻める向きを右、撃つ側から見て左が上）の座標。世界の座標 (x, y) → 縮図 { x, y }
export const miniPoint = (dir, x, y) => ({ x: x * dir, y: -y * dir });
// 縮図に描くもの: 主人公・味方・相手の位置（frame.xy: 0〜10 が自チーム・11〜21 が相手。ピッチの外に出ている選手は除く）
export function miniScene(hold, frame, half) {
  const dir = attackSign(half) || 1, pts = [];
  for (let i = 0; i < 22; i++) {
    const x = frame.xy[2 * i], y = frame.xy[2 * i + 1];
    if (!(Math.abs(x) <= HL + 3 && Math.abs(y) <= HW + 3)) continue;
    pts.push({ i, team: i < 11 ? 0 : 1, slot: i % 11, ...miniPoint(dir, x, y) });
  }
  return { dir, hero: miniPoint(dir, hold.x, hold.y), players: pts };
}
// 線を引く間の操作欄は右下に小さく（ピッチを広く使う）
const DRAW_PANEL = 'z-index:20;top:auto;bottom:4px;right:4px;left:auto;height:auto;max-height:60%;width:220px;overflow:auto;border-radius:10px;padding:6px;color:#f2f7f4';
const HINT = { shot: 'ゴールへ線を引く', pass: '味方か、走り込む先へ線を引く', dribble: '運ぶ道筋を線で引く', press: 'ボールへ線を引く', mark: 'マークする相手へ線を引く', move: '行き先へ線を引く' };
const AUTO_HINT = { attack: '丸から引く：ゴール＝シュート・味方＝パス・芝＝ドリブル', defense: '丸から引く：ボール＝寄せる・相手＝マーク・芝＝カバー' };
const NAME = { shot: 'シュート', pass: 'パス', dribble: 'ドリブル', press: '寄せる', mark: 'マーク', move: 'カバー' };
const MOVE_DUR = 160; // 守備の指示が効く長さ（tick。約8秒）
const NEAR = 36; // ボタンを押さずに引いた時、味方・ボール・相手の輪とみなす近さ (px)
const nearest = (list, s, end) => list.map((o) => { const p = s.screen(o.x, o.y, 1); return p ? { o, d: Math.sqrt((p[0] - end.x) ** 2 + (p[1] - end.y) ** 2) } : null; }).filter(Boolean).sort((a, b) => a.d - b.d)[0];
const bestKind = (t, want) => (t.kinds.some((k) => k.kind === want) ? want : t.kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind);

// 引いた線 → プレーの予告と選択（引いている間も離した時もこの1つ。DOM に触らない）。
// pts: 画面の点の列・speed: 'fast'|'mid'|'slow'・s: 画面の窓口（drawShot の surface）・ctx: { step（押したボタン。null=線で決まる）, defense, hero, gs, targets, foes, ball, can: { shot, pass }, cool（次のドリブルの線まで秒）, names }
// 戻り { ok, act, text, choice?, label?, aim?, kind?, path?, len?, cut?, to? }。ok でなければ text が理由
export function linePlan(pts, speed, s, ctx) {
  const { step, hero, gs, targets = [], foes = [], ball, names = [] } = ctx, gx = gs * HL, end = pts[pts.length - 1];
  const no = (text) => ({ ok: false, text });
  const p = s.ground(end.x, end.y);
  const order = (act, opts, extra = {}) => ({ ok: true, act, text: NAME[act], choice: { order: act, opts: { ...opts, dur: MOVE_DUR } }, label: NAME[act], ...extra });
  if (ctx.defense) {
    const b = step === 'press' || !step ? nearest([ball], s, end) : null, f = step === 'mark' || !step ? nearest(foes, s, end) : null;
    const onBall = b && b.d <= (step ? 70 : NEAR), onFoe = f && f.d <= (step ? 60 : NEAR);
    if (onBall && (!onFoe || b.d <= f.d)) return order('press', {});
    if (onFoe) return order('mark', { j: f.o.i - 11 }, { to: f.o.i });
    if (step === 'press' || step === 'mark' || !p) return no('そこは選べません');
    const x = Math.max(-HL, Math.min(HL, p.x)), y = Math.max(-HW, Math.min(HW, p.y));
    return order('move', { x, y }, { x, y });
  }
  const shot = (strict) => { // strict: ボタンを押していない時。2D はゴール前の芝をドリブルに残すため、光る升の中だけ
    const g = s.goal ? s.goal(end.x, end.y, gx) : null, q = g ? null : p, depth = q ? (q.x - gx) * gs : 0;
    const y = g ? g.y : q?.y, h = g ? g.h : q && (strict ? depth >= -3 && depth <= 6 : Math.abs(depth) <= 6) ? (depth > 1 ? GOAL_H * 0.75 : GOAL_H * 0.25) : -9;
    if (!(Math.abs(y) < GOAL_HW + 0.8 && h > -0.6 && h < GOAL_H + 0.6)) return null; // 枠の少し外は端の升
    const aim = aimOfLine(y, h, gs), kind = speed === 'fast' ? 'power' : speed === 'slow' ? 'place' : 'normal', cell = SHOT_CELLS.find(([i]) => i === aim)[1];
    return { ok: true, act: 'shot', aim, kind, text: `シュート：${cell}・${SHOT_KINDS.find(([k]) => k === kind)[1]}`, choice: { act: 'shot', aim, kind }, label: `シュート：${cell}` };
  };
  const pass = (aim, kind) => {
    const t = targets.find((x) => x.to === aim), k = t.kinds.find((x) => x.kind === kind);
    return { ok: true, act: 'pass', aim, kind, to: aim, text: `パス：${names[aim] ?? `${aim}番`}・${k.name} ${pct(k.p)}`, choice: { act: 'pass', aim, kind }, label: `パス：${names[aim] ?? ''}` };
  };
  const dribble = () => {
    if (ctx.cool) return no(`ドリブルの線は、あと${ctx.cool}秒引けません`);
    const line = shapeLine(pts, s.ground, hero);
    if (line.short) return no('短すぎます');
    const m = Math.round(line.len);
    return { ok: true, act: 'dribble', path: line.path, len: line.len, cut: line.cut, text: `ドリブル ${m}m${line.cut ? '（ここまで）' : ''}`, choice: { act: 'dribble', line: { path: line.path } }, label: `ドリブル ${m}m` };
  };
  if (step === 'shot') return shot(false) ?? no('そこは選べません');
  if (step === 'dribble') return dribble();
  if (step === 'pass') {
    if (!p) return no('そこは選べません');
    const near = nearest(targets, s, end);
    if (near && near.d <= 45) return pass(near.o.to, bestKind(near.o, speed === 'fast' ? 'lob' : 'foot'));
    // 画面の外の味方は、芝へ引いただけでは選ばない
    const pick = passFromLine({ x: p.x * gs, y: -p.y * gs }, targets.filter((t) => s.inView(t.x, t.y)).map((t) => ({ ...t, ...miniPoint(gs, t.x, t.y) })), speed === 'fast');
    return pick ? pass(pick.aim, pick.kind) : no('そこは選べません');
  }
  // ボタンなし: 味方の輪ならパス、ゴールならシュート、芝ならドリブル
  const near = ctx.can.pass ? nearest(targets, s, end) : null;
  if (near && near.d <= NEAR) return pass(near.o.to, bestKind(near.o, speed === 'fast' ? 'lob' : 'foot'));
  return (ctx.can.shot ? shot(true) : null) ?? (p ? dribble() : no('そこは選べません'));
}

// 予告の見込みを engine に聞くときの候補（パスは場面の一覧に % があるので聞かない）
const evalCand = (plan) => (plan?.ok && (plan.act === 'dribble' || plan.act === 'shot') ? plan.choice : null);
const evalKey = (plan) => (plan.act === 'shot' ? `shot ${plan.aim} ${plan.kind}` : `dribble ${plan.path}`);

// changes: 試合の入力の記録（引き直しの間に使う）。onEval(cand): 見込み（choiceEval の戻り値の配列）を返す Promise
export function ChoicePanel({ hold, half, frame, players = [], busy, error, onPick, onEval, changes, is3d = true }) {
  const gs = attackSign(half) || 1, hero = { x: hold.x, y: hold.y }, gx = gs * HL, defense = !!hold.defense;
  const [step, setStep] = useState(null);
  // 視点: 主人公の後ろ、攻めるゴールの方向から始める。指で回転・拡大
  const [cam, setCam] = useState(() => ({ yaw: Math.atan2(-hero.y, gx - hero.x), pitch: 0.6, dist: 22 }));
  const cool = defense ? 0 : lineCoolLeft(changes, hold.t, hold.slot);
  const acts = defense ? ['press', 'mark', 'move'] : choiceOptions(hold, half, players).map((o) => o.choice).filter((c) => c !== 'auto');
  const at = (i) => ({ i, x: frame.xy[2 * i], y: frame.xy[2 * i + 1] });
  const targets = defense ? [] : passTargets(hold).map((t) => ({ ...t, ...at(t.to) }));
  const ball = { x: frame.ball[0], y: frame.ball[1] };
  // パス: 候補の味方が2人以上画面の外なら、入るように視点を引く。選び直すと元の視点に戻す
  const back = useRef(null);
  const choose = (a) => {
    const r = a === 'pass' && is3d ? document.querySelector('.match-pitch .pitch3d canvas')?.getBoundingClientRect() : null;
    if (r?.height) { const next = fitPassCam(hero, cam, targets, r.width / r.height); if (next !== cam) { back.current = cam; setCam(next); } }
    setStep(a);
  };
  const reselect = () => { if (back.current) { setCam(back.current); back.current = null; } setStep(null); };
  const foes = defense ? Array.from({ length: 10 }, (_, k) => k + 12).filter((i) => i !== frame.own).map(at) : [];
  const ctx = { step, defense, hero, gs, targets, foes, ball, cool, can: { shot: !defense && !!hold.cands.shot, pass: !defense && !!hold.cands.pass }, names: players.map((p) => p?.name) };
  // 見込み: 0.15秒に1回まで聞き、追い越された答えは捨てる。ドリブルは引いている間は少し前の線の値を出す
  const [ev, setEv] = useState(null), evalRef = useRef(onEval), queue = useRef(null);
  evalRef.current = onEval;
  queue.current ??= evalQueue((cand) => evalRef.current?.(cand), (key, v) => setEv(v?.[0] ? { key, v: v[0] } : null));
  useEffect(() => () => queue.current.reset(), []);
  const preview = (plan) => {
    const cand = evalCand(plan);
    if (cand) queue.current.ask(evalKey(plan), cand);
    else { queue.current.reset(); setEv(null); }
  };
  const commit = (plan) => { if (!busy) onPick(plan.choice, plan.label, orbitCam(hero, cam)); };
  const ring = (p, r = 12, active = false) => (p ? html`<circle cx=${p[0]} cy=${p[1]} r=${r} fill=${active ? "#ffd23f" : "none"} fill-opacity="0.55" stroke=${active ? "#ffd23f" : "#fff"} stroke-width=${active ? "5" : "2.5"}/>` : null);
  const tag = (x, y, text, w) => html`<text x=${w ? Math.max(46, Math.min(w - 46, x)) : x} y=${y} text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" font-size="13" font-weight="700">${text}</text>`;
  const marks = (screen, plan, surface) => {
    const out = [];
    if (defense) {
      if (step === 'press' || !step && plan) out.push(ring(screen(ball.x, ball.y), 18, plan?.act === 'press'));
      if (step === 'mark' || !step && plan) out.push(...foes.map((q) => ring(screen(q.x, q.y), 12, plan?.act === 'mark' && plan.to === q.i)));
      if (plan?.act === 'move') out.push(ring(screen(plan.x, plan.y), 14, true));
      return out;
    }
    if (step === 'shot' || !step && plan && ctx.can.shot) {
      const poly = (q, active) => (q.every(Boolean) ? html`<polygon points=${q.join(' ')} fill="#ffd23f" fill-opacity=${active ? "0.6" : "0.06"} stroke=${active ? "#ffd23f" : "#fff"} stroke-opacity="0.8" stroke-width=${active ? "4" : "1.5"}/>` : null);
      out.push(...SHOT_CELLS.map(([aim]) => poly(shotCellPoints(aim, gs, surface.is3d).map(([x, y, h]) => screen(x, y, h)), plan?.act === 'shot' && plan.aim === aim)));
    }
    if (step === 'pass' || !step && plan && ctx.can.pass) out.push(...targets.map((t) => { const p = screen(t.x, t.y); return p ? html`<g>${ring(p, 12, plan?.to === t.to)}${tag(p[0], p[1] + 28, `${players[t.to]?.name ?? `${t.to}番`} ${pct(t.p)}`)}</g>` : null; }));
    if (plan?.act === 'dribble') { // 実際に通る線・ズレの幅・行き先・運びきる見込み
      const pts = pathPoints(plan.path), qs = pts.map((q) => screen(q.x, q.y)).filter(Boolean), end = pts[pts.length - 1], e = screen(end.x, end.y), side = screen(end.x, end.y + 1), side2 = screen(end.x + 1, end.y);
      const v = ev?.key.startsWith('dribble') ? ev.v : null, ppm = e && side && side2 ? Math.max(Math.hypot(side[0] - e[0], side[1] - e[1]), Math.hypot(side2[0] - e[0], side2[1] - e[1])) : 0;
      const poly = (w, color, op) => html`<polyline points=${qs.map((q) => q.join(',')).join(' ')} fill="none" stroke=${color} stroke-width=${w} stroke-opacity=${op} stroke-linecap="round" stroke-linejoin="round"/>`;
      if (v && ppm) out.push(poly(Math.max(8, 2 * v.dev * ppm), '#4fd8ff', '0.3'));
      out.push(poly(4, '#4fd8ff', '1'));
      if (e) out.push(html`<circle cx=${e[0]} cy=${e[1]} r="10" fill="#4fd8ff" fill-opacity="0.5" stroke="#fff" stroke-width="2.5"/>`, plan.cut ? html`<path d=${`M${e[0] - 9},${e[1] - 9}l18,18M${e[0] + 9},${e[1] - 9}l-18,18`} stroke="#fff" stroke-width="3"/>` : null, v ? tag(e[0], e[1] - 18, `運びきる ${pct(v.keep)}`, screen.width) : null);
    }
    if (plan?.act === 'shot' && ev?.key === evalKey(plan)) { const p = screen(gx, 0, GOAL_H + 0.6); if (p) out.push(tag(p[0], p[1] - 6, `枠内 ${pct(ev.v.pFrame)}`)); }
    return out;
  };
  const layer = html`<${DrawLayer} from=${hero} camera=${orbitCam(hero, cam)} view=${step ? null : (d) => setCam((c) => ({ yaw: c.yaw + d.dx * 0.006, pitch: Math.max(0.15, Math.min(1.3, c.pitch + d.dy * 0.004)), dist: Math.max(9, Math.min(60, c.dist / d.zoom)) }))} marks=${marks} decide=${(pts, speed, s) => linePlan(pts, speed, s, ctx)} onPreview=${preview} onCommit=${commit}/>`;
  const title = defense ? '守備の場面' : hold.push ? '指示' : `決定的場面 ${hold.n}/${hold.max}`;
  return html`${layer}<div class="sx-choice sx-choice2" role="dialog" aria-label=${title} style=${DRAW_PANEL}>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    ${step ? html`<p class="sx-who"><b>${NAME[step]}</b>：${HINT[step]}</p><div class="sx-aim-actions"><button disabled=${busy} onClick=${reselect}>選び直す</button></div>` :
      html`<p class="sx-who"><b>${title}</b><br/><small style="font-size:11px">${AUTO_HINT[defense ? 'defense' : 'attack']}<br/>${is3d ? '丸の外は視点・' : ''}${defense ? '守備は成否のみ' : '選択の採点あり'}</small></p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${acts.map((a) => html`<button class="primary" style="min-height:40px" disabled=${busy || a === 'dribble' && cool > 0} onClick=${() => choose(a)}>${NAME[a]}${a === 'dribble' && cool > 0 ? `（あと${cool}秒）` : ''}</button>`)}<button style="min-height:40px" disabled=${busy} onClick=${() => onPick('auto')}>おまかせ</button></div>`}</div>`;
}
