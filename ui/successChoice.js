// 試合中の選択（B29 決定的場面・B64 S-a「指示」ボタン）の画面。観戦中、主人公がボールを持ったとき、試合が止まり、ここで選ぶ。
// 1段目は種類（シュート・パス・ドリブル・おまかせ）、2段目は狙い（シュート=ゴールの6分割と種類／パス=受け手と種類／ドリブル=向き）。
// hold はエンジンの場面の情報（docs/design/b29-choice-api.md。cands・all）。cands が null の種類は出さない。
// 見込みはエンジンの choiceEval（実行と同じ式）を worker 経由で呼んで出す。純関数は DOM に触らない（試験からも使う）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { HL, HW, GOAL_HW, GOAL_H, PA_D, PA_HW, GA_D, GA_HW } from '../engine/consts.js';
import { attackSign } from '../render/attackdir.js';
import { DRAW_SHOT, DrawLayer, behindCam, aimOfPoint, passFromLine, dribbleFromLine } from './drawShot.js';

const KIND = { shot: 'シュート', pass: 'パス', dribble: 'ドリブル', other: 'クリアなど' };
const pct = (p) => `${Math.round(p * 100)}%`;
const goalDist = (x, y, gx) => Math.round(Math.sqrt((gx - x) * (gx - x) + y * y));
export const SHOT_KINDS = [['normal', 'ふつう'], ['power', '強く'], ['place', '丁寧に']];
export const PASS_KIND_NAME = { foot: '足元', space: 'スペースへ', lob: '浮き球' };
export const DRIBBLE_DIRS = ['前', '前左', '前右', '左', '右', '後左', '後右'];
// ゴールの6分割（撃つ側から見る。aim = 行×3+列。行 0=下・1=上、列 0=左・1=中・2=右）。表示は上段（3〜5）が先
export const SHOT_CELLS = [[3, '左上'], [4, '中上'], [5, '右上'], [0, '左下'], [1, '中下'], [2, '右下']];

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
// 縮図の表示範囲（攻めるゴールが入り、主人公・候補の後ろを少し余白に）
export function miniBox(scene, extra = []) {
  const xs = [scene.hero.x, ...extra.map((p) => p.x)], left = Math.max(-HL - 2, Math.min(...xs) - 10, 5 - HL), width = HL + 4 - left;
  return { x: left, y: -HW - 2, w: width, h: 2 * HW + 4 };
}
// 線を引く間の操作欄は右下に小さく（ピッチを広く使う）
const DRAW_PANEL = 'z-index:20;top:auto;bottom:4px;right:4px;left:auto;height:auto;max-height:55%;width:230px;overflow:auto;border-radius:10px;padding:6px;color:#f2f7f4';
function Mini({ box, scene, children }) {
  const line = { fill: 'none', stroke: '#ffffffaa', 'stroke-width': 0.35 };
  return html`<svg class="sx-mini" viewBox=${`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label="ピッチの縮図（右が攻める向き）" preserveAspectRatio="xMidYMid meet">
    <rect x=${-HL} y=${-HW} width=${2 * HL} height=${2 * HW} fill="#1b6b36" ...${line}/>
    <line x1="0" y1=${-HW} x2="0" y2=${HW} ...${line}/>
    <rect x=${HL - PA_D} y=${-PA_HW} width=${PA_D} height=${2 * PA_HW} ...${line}/><rect x=${HL - GA_D} y=${-GA_HW} width=${GA_D} height=${2 * GA_HW} ...${line}/>
    <rect x=${HL} y=${-GOAL_HW} width="2.4" height=${2 * GOAL_HW} fill="#fff" fill-opacity="0.85"/>
    ${scene.players.filter((p) => p.team === 0 && p.slot !== 0).map((p) => html`<circle cx=${p.x} cy=${p.y} r="1.4" fill="#cfd8dc" fill-opacity="0.7"/>`)}
    ${scene.players.filter((p) => p.team === 1).map((p) => html`<circle cx=${p.x} cy=${p.y} r="1.5" fill="#d9534f" stroke="#fff" stroke-width="0.25"/>`)}
    ${children}</svg>`;
}
// 縮図の上の目印（味方の持ち場の番号・向きの矢印）。タップ領域は見た目より大きい（r=4.5m）
function Spot({ x, y, label, on, best, disabled, onTap }) {
  return html`<g class=${`sx-spot${on ? ' on' : ''}${disabled ? ' off' : ''}`} onClick=${disabled ? null : onTap} role="button" aria-label=${label}>
    <circle cx=${x} cy=${y} r="4.5" fill="transparent"/><circle cx=${x} cy=${y} r="2.4" fill=${on ? '#ffd23f' : '#fff'} stroke="#06100c" stroke-width="0.4"/>
    <text x=${x} y=${y + 0.9} font-size="2.6" text-anchor="middle" fill="#06100c" pointer-events="none">${best ? '★' : ''}</text></g>`;
}

export function ChoicePanel({ hold, half, frame, players = [], busy, error, onPick, evaluate }) {
  const [step, setStep] = useState(null), [sel, setSel] = useState({}), [ev, setEv] = useState(null), [evErr, setEvErr] = useState('');
  const serial = useRef(0), scene = frame ? miniScene(hold, frame, half) : null;
  const targets = passTargets(hold), dirs = dribbleDirs(hold), best = hold.cands.pass?.to;
  const enter = (act) => {
    setEv(null); setEvErr('');
    if (act === 'pass') setSel({ aim: best ?? targets[0]?.to, kind: bestPassKind(hold) ?? targets[0]?.kinds[0].kind });
    else if (act === 'shot') setSel({ kind: 'normal' });
    else setSel({});
    setStep(act);
  };
  // 選んだ候補の見込みをエンジンに聞く（実行と同じ式）。シュートは6升まとめて
  useEffect(() => {
    if (!step || !evaluate) return;
    const mine = ++serial.current;
    let cands = null;
    if (step === 'shot') cands = SHOT_CELLS.map(([aim]) => ({ act: 'shot', aim, kind: sel.kind }));
    else if (step === 'pass' && sel.aim !== undefined && sel.kind) cands = [{ act: 'pass', aim: sel.aim, kind: sel.kind }];
    else if (step === 'dribble' && sel.aim !== undefined) cands = [{ act: 'dribble', aim: sel.aim }];
    if (!cands) { setEv(null); return; }
    evaluate(cands).then((r) => { if (mine === serial.current) { setEv(r); setEvErr(''); } }).catch((e) => { if (mine === serial.current) setEvErr(e.message); });
  }, [step, sel.aim, sel.kind]);
  const cur = step === 'shot' ? (sel.aim === undefined ? null : ev?.[SHOT_CELLS.findIndex(([a]) => a === sel.aim)]) : ev?.[0];
  const ready = step === 'shot' ? sel.aim !== undefined : step === 'pass' ? sel.aim !== undefined && !!sel.kind : step === 'dribble' && sel.aim !== undefined;
  const confirm = () => onPick(step === 'shot' ? { act: 'shot', aim: sel.aim, kind: sel.kind } : step === 'pass' ? { act: 'pass', aim: sel.aim, kind: sel.kind } : { act: 'dribble', aim: sel.aim });
  // ?draw=1: 試合のピッチの上で線を引く。シュート=ゴールの6分割、パス=受け手と種類、ドリブル=向き
  const gs = attackSign(half) || 1, hero = { x: hold.x, y: hold.y }, gx = gs * HL;
  const mate = (t) => ({ ...t, x: frame.xy[2 * t.to], y: frame.xy[2 * t.to + 1] });
  const camera = () => {
    const tx = gx - hero.x, ty = -hero.y, l = Math.sqrt(tx * tx + ty * ty) || 1, ux = tx / l, uy = ty / l;
    return step === 'shot' ? behindCam(hero, ux, uy, 7.5, 3.2, 10, 36) : behindCam(hero, ux, uy, 17, 18, 8, 54);
  };
  const acts = choiceOptions(hold, half, players).map((o) => o.choice);
  // 止まってすぐ引いた線でプレーを決める: 味方の近く=パス／ゴールの枠=シュート／空いた所=パスの受け手があればパス、なければドリブル
  const freeLine = (end, speed, s) => {
    const near = acts.includes('pass') && targets.map((t) => { const q = mate(t), p = s.screen(q.x, q.y, 1); return p ? { t, d: Math.sqrt((p[0] - end.x) ** 2 + (p[1] - end.y) ** 2) } : null; }).filter(Boolean).sort((a, b) => a.d - b.d)[0];
    if (near && near.d <= 50) {
      const kinds = near.t.kinds, want = speed === 'fast' ? 'lob' : 'foot';
      setSel({ aim: near.t.to, kind: kinds.some((k) => k.kind === want) ? want : kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind }); setStep('pass'); return true;
    }
    if (acts.includes('shot')) {
      const g = s.goal ? s.goal(end.x, end.y, gx) : null, p = g ? null : s.ground(end.x, end.y);
      const y = g ? g.y : p?.y, h = g ? g.h : p && Math.abs(p.x - gx) <= 4 ? ((p.x - gx) * gs > 1 ? GOAL_H * 0.75 : GOAL_H * 0.25) : -9;
      if (Math.abs(y) < GOAL_HW + 0.8 && h > -0.6 && h < GOAL_H + 0.6) {
        setSel({ aim: aimOfPoint(Math.max(-GOAL_HW, Math.min(GOAL_HW, y * gs)), -Math.max(0, Math.min(GOAL_H, h))), kind: speed === 'fast' ? 'power' : speed === 'slow' ? 'place' : 'normal' }); setStep('shot'); return true;
      }
    }
    const p = s.ground(end.x, end.y); if (!p) return false;
    const pass = acts.includes('pass') && passFromLine({ x: p.x * gs, y: -p.y * gs }, targets.map((t) => { const q = mate(t); return { ...t, ...miniPoint(gs, q.x, q.y) }; }), speed === 'fast');
    if (pass) { setSel(pass); setStep('pass'); return true; }
    const run = acts.includes('dribble') && dribbleFromLine(miniPoint(gs, hero.x, hero.y), miniPoint(gs, p.x, p.y), dirs.map((d) => ({ aim: d.aim, ...miniPoint(gs, d.x, d.y) })));
    if (run) { setSel(run); setStep('dribble'); }
    return !!run;
  };
  const onLine = (end, speed, s) => {
    if (!step) return freeLine(end, speed, s);
    if (step === 'shot') {
      let y, h;
      if (s.goal) { const p = s.goal(end.x, end.y, gx); if (!p) return false; y = p.y; h = p.h; }
      else { const p = s.ground(end.x, end.y); if (Math.abs(p.x - gx) > 6) return false; y = p.y; h = (p.x - gx) * gs > 1 ? GOAL_H * 0.75 : GOAL_H * 0.25; } // 2D: ゴールの奥まで引くと上
      const aim = aimOfPoint(Math.max(-GOAL_HW, Math.min(GOAL_HW, Math.abs(y) < GOAL_HW + 0.8 ? y * gs : 99)), -Math.max(0, Math.min(GOAL_H, h > -0.6 && h < GOAL_H + 0.6 ? h : -9))); // 枠の少し外は端の升
      if (aim === null) return false;
      setSel({ aim, kind: speed === 'fast' ? 'power' : speed === 'slow' ? 'place' : 'normal' }); return true;
    }
    const p = s.ground(end.x, end.y); if (!p) return false;
    const pick = step === 'pass' ? passFromLine({ x: p.x * gs, y: -p.y * gs }, targets.map((t) => { const q = mate(t); return { ...t, ...miniPoint(gs, q.x, q.y) }; }), speed === 'fast')
      : dribbleFromLine(miniPoint(gs, hero.x, hero.y), miniPoint(gs, p.x, p.y), dirs.map((d) => ({ aim: d.aim, ...miniPoint(gs, d.x, d.y) })));
    if (pick) setSel(pick);
    return !!pick;
  };
  const marks = (screen) => {
    if (!step) return acts.includes('pass') ? targets.map((t) => { const q = mate(t), p = screen(q.x, q.y); return p ? html`<circle cx=${p[0]} cy=${p[1]} r="12" fill="none" stroke="#fff" stroke-width="2"/>` : null; }) : null;
    if (step === 'shot') {
      const third = (2 * GOAL_HW) / 3, pt = (u, h) => screen(gx, u * gs, h), poly = (q, fill, op) => (q.every(Boolean) ? html`<polygon points=${q.join(' ')} fill=${fill} fill-opacity=${op} stroke="#fff" stroke-opacity="0.8" stroke-width="1.5"/>` : null);
      return SHOT_CELLS.map(([aim]) => { const c = aim % 3, r = aim >= 3 ? 1 : 0, u = -GOAL_HW + third * c, h = r * GOAL_H / 2; return poly([pt(u, h), pt(u + third, h), pt(u + third, h + GOAL_H / 2), pt(u, h + GOAL_H / 2)], '#ffd23f', sel.aim === aim ? 0.55 : 0.04); });
    }
    if (step === 'pass') return targets.map((t) => { const q = mate(t), p = screen(q.x, q.y); return p ? html`<g><circle cx=${p[0]} cy=${p[1]} r=${sel.aim === t.to ? 18 : 12} fill="none" stroke=${sel.aim === t.to ? '#ffd23f' : '#fff'} stroke-width=${sel.aim === t.to ? 5 : 2}/><text x=${p[0]} y=${p[1] + 30} text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" font-size="13">${players[t.to]?.name ?? `${t.to}番`}</text></g>` : null; });
    return dirs.map((d) => { const p = screen(d.x, d.y); return p ? html`<circle cx=${p[0]} cy=${p[1]} r=${sel.aim === d.aim ? 14 : 7} fill=${sel.aim === d.aim ? '#ffd23f' : '#ffffff99'}/>` : null; });
  };
  const layer = DRAW_SHOT && frame ? html`<${DrawLayer} key=${step ?? 'free'} from=${hero} camera=${camera()} marks=${marks} onEnd=${onLine}/>` : null;
  const [help, setHelp] = useState(false);
  const title = hold.push ? html`指示 <small>ゴールまで ${Math.round(hold.dist)}m</small>` : html`決定的場面 <small>${hold.n}/${hold.max}回目・ゴールまで ${Math.round(hold.dist)}m</small>`;
  const note = html`${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}${evErr ? html`<p class="sx-error" role="alert">${evErr}</p>` : null}`;
  if (!step && DRAW_SHOT && frame) {
    return html`${layer}<div class="sx-choice sx-choice2" role="dialog" aria-label=${hold.push ? '指示' : '決定的場面'} style=${DRAW_PANEL}>
      <p class="sx-who">光る丸から線を引く<br/><small>味方へ＝パス／ゴールへ＝シュート／空いた所へ＝ドリブル</small></p>${note}
      <div class="sx-aim-actions"><button disabled=${busy} onClick=${() => onPick('auto')}>おまかせ</button></div></div>`;
  }
  if (!step) {
    return html`<div class="sx-choice" role="dialog" aria-label=${hold.push ? '指示' : '決定的場面'}>
      <h2>${title}<button class="sx-help" aria-label="説明" aria-pressed=${help} onClick=${() => setHelp(!help)}>?</button></h2>
      <div class="sx-choice-list">${choiceOptions(hold, half, players).map((o) => html`<button class=${o.choice === 'auto' ? '' : 'primary'} disabled=${busy} onClick=${() => (o.choice === 'auto' ? onPick('auto') : enter(o.choice))}>
        <b>${o.label}</b><small>${o.detail}</small></button>`)}</div>
      ${note}${help ? html`<p class="muted">能力・調子で結果は変わります。選んでもうまくいくとは限りません。結果は採点と監督の評価に響きます。おまかせは評価に数えません。</p>` : null}</div>`;
  }
  const evLine = cur ? evalText(cur) : '見込みを計算しています…';
  return html`${layer}<div class="sx-choice sx-choice2" role="dialog" aria-label=${`${KIND[step]}の狙い`} style=${DRAW_SHOT ? DRAW_PANEL : null}>
    <h2>${KIND[step]} <small>${step === 'shot' ? (DRAW_SHOT ? 'ゴールへ線を引く' : '撃つ側から見た6分割') : step === 'pass' ? (DRAW_SHOT ? 'ピッチに線を引く（速いと浮き球）' : '受け手をタップ') : (DRAW_SHOT ? 'ピッチに運ぶ向きの線を引く' : '向きをタップ')}</small></h2>
    <div class="sx-aim">
      ${DRAW_SHOT ? null : step === 'shot' ? html`<div class="sx-goal" role="group" aria-label="ゴールの6分割">${SHOT_CELLS.map(([aim, name], idx) => html`<button class=${sel.aim === aim ? 'primary' : ''} aria-pressed=${sel.aim === aim} disabled=${busy} onClick=${() => setSel({ ...sel, aim })}>
          <b>${name}</b><small>${ev?.[idx] ? pct(ev[idx].pCell) : '…'}</small></button>`)}</div>` :
        scene ? html`<${Mini} box=${miniBox(scene, step === 'pass' ? scene.players.filter((p) => p.team === 0 && targets.some((t) => t.to === p.slot)) : dirs.map((d) => miniPoint(scene.dir, d.x, d.y)))} scene=${scene}>
          ${step === 'pass' ? targets.map((t) => { const p = scene.players.find((q) => q.team === 0 && q.slot === t.to); return p ? html`<${Spot} x=${p.x} y=${p.y} label=${`${players[t.to]?.name ?? `${t.to}番`} ${pct(t.p)}`} on=${sel.aim === t.to} best=${t.to === best} onTap=${() => setSel({ aim: t.to, kind: t.kinds.some((k) => k.kind === sel.kind) ? sel.kind : t.kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind })}/>` : null; }) :
            dirs.map((d) => { const q = miniPoint(scene.dir, d.x, d.y); return html`<${Spot} x=${q.x} y=${q.y} label=${`${d.name} ${pct(d.keep)}`} on=${sel.aim === d.aim} onTap=${() => setSel({ aim: d.aim })}/>`; })}
          <circle cx=${scene.hero.x} cy=${scene.hero.y} r="2.2" fill="#ffd23f" stroke="#06100c" stroke-width="0.4" pointer-events="none"/></${Mini}>` : null}
      <div class="sx-aim-side">
        ${step === 'shot' && DRAW_SHOT ? html`<p class="sx-who">${sel.aim === undefined ? '狙いは線で決めます' : `${SHOT_CELLS.find(([a]) => a === sel.aim)[1]}へ ${SHOT_KINDS.find(([k]) => k === sel.kind)[1]}`}</p>` : step === 'shot' ? html`<div class="sx-kinds" role="group" aria-label="シュートの種類">${SHOT_KINDS.map(([k, name]) => html`<button aria-pressed=${sel.kind === k} onClick=${() => setSel({ ...sel, kind: k })}>${name}</button>`)}</div>` : null}
        ${step === 'pass' ? html`<p class="sx-who">${sel.aim === undefined ? '受け手を選んでください' : `${players[sel.aim]?.name ?? `${sel.aim}番の持ち場`}（★ はおまかせの受け手）`}</p>
          <div class="sx-kinds" role="group" aria-label="パスの種類">${(targets.find((t) => t.to === sel.aim)?.kinds ?? []).map((k) => html`<button aria-pressed=${sel.kind === k.kind} onClick=${() => setSel({ ...sel, kind: k.kind })}>${k.name} ${pct(k.p)}</button>`)}</div>` : null}
        ${step === 'dribble' ? html`<p class="sx-who">${sel.aim === undefined ? '運ぶ向きを選んでください' : `${DRIBBLE_DIRS[sel.aim]}へ ${Math.round(dirs.find((d) => d.aim === sel.aim)?.dist ?? 0)}m`}</p>` : null}
        <p class="sx-eval" aria-live="polite">${ready ? evLine : '狙いを選ぶと見込みが出ます'}</p>
      </div></div>
    ${note}
    <div class="sx-aim-actions"><button disabled=${busy} onClick=${() => { setStep(null); setSel({}); setEv(null); }}>戻る</button>
      <button class="primary" disabled=${busy || !ready} onClick=${confirm}>これで決める</button></div></div>`;
}

// ?draw=1: ボールを持っていないときの動き。試合のピッチで自分から線を引く（相手ボールへ=寄せる・ほかの相手へ=マーク・空いた所へ=移動／味方ボールなら走り込む）。
export function DrawMove({ half, frame, slot, busy, error, onMove, onClose }) {
  const gs = attackSign(half) || 1, hero = { x: frame.xy[2 * slot], y: frame.xy[2 * slot + 1] }, ball = { x: frame.ball[0], y: frame.ball[1] };
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2, at = (i) => ({ i, x: frame.xy[2 * i], y: frame.xy[2 * i + 1] });
  const near = (a) => Math.min(...Array.from({ length: 11 }, (_, i) => d2(at(a * 11 + i), ball)));
  const theirs = frame.own >= 0 ? frame.own >= 11 : near(1) < near(0);
  const [plan, setPlan] = useState(null);
  const onEnd = (end, speed, s) => {
    const p = s.ground(end.x, end.y); if (!p) return false;
    const to = { x: Math.max(-HL, Math.min(HL, p.x)), y: Math.max(-HW, Math.min(HW, p.y)) };
    const foe = Array.from({ length: 11 }, (_, i) => at(11 + i)).sort((a, b) => d2(to, a) - d2(to, b))[0];
    if (!theirs) setPlan({ act: 'run', opts: { ...to, dur: 120 }, to, text: 'ここへ走り込む' });
    else if (d2(to, ball) <= 25) setPlan({ act: 'press', opts: { dur: 120 }, to: ball, text: 'ボールに寄せる' });
    else if (d2(to, foe) <= 16) setPlan({ act: 'mark', opts: { j: foe.i - 11, dur: 200 }, to: foe, text: 'この相手をマークする' });
    else setPlan({ act: 'move', opts: { ...to, dur: 160 }, to, text: 'ここへ動いて守る' });
    return true;
  };
  const marks = (screen) => { const p = plan && screen(plan.to.x, plan.to.y); return p ? html`<circle cx=${p[0]} cy=${p[1]} r="18" fill="#ffd23f" fill-opacity="0.35" stroke="#fff" stroke-width="3"/>` : null; };
  return html`<${DrawLayer} from=${hero} camera=${behindCam(hero, gs, 0, 20, 24, 8, 55)} marks=${marks} onEnd=${onEnd}/>
    <div class="sx-choice sx-choice2" role="dialog" aria-label="動きの指示" style=${DRAW_PANEL}>
    <h2>動き <small>${theirs ? '守備' : '攻撃'}・ピッチに線を引く</small></h2>
    <p class="sx-eval" aria-live="polite">${plan ? plan.text : theirs ? 'ボールへ=寄せる／相手へ=マーク／空いた所へ=移動' : '走り込みたい所まで引く'}</p>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    <div class="sx-aim-actions"><button disabled=${busy} onClick=${onClose}>やめる</button>
      <button class="primary" disabled=${busy || !plan} onClick=${() => onMove(plan.act, plan.opts)}>これで決める</button></div></div>`;
}
