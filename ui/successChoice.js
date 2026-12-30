// 試合中の選択（B29 決定的場面・B64 S-a「指示」ボタン）の画面。観戦中、主人公がボールを持ったとき、試合が止まり、ここで選ぶ。
// 1段目は種類（シュート・パス・ドリブル・おまかせ）、2段目は狙い（シュート=ゴールの6分割と種類／パス=受け手と種類／ドリブル=向き）。
// hold はエンジンの場面の情報（docs/design/b29-choice-api.md。cands・all）。cands が null の種類は出さない。
// 見込みはエンジンの choiceEval（実行と同じ式）を worker 経由で呼んで出す。純関数は DOM に触らない（試験からも使う）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { HL, HW, GOAL_HW, PA_D, PA_HW, GA_D, GA_HW } from '../engine/consts.js';
import { attackSign } from '../render/attackdir.js';
import { DRAW_SHOT, DrawShot, useDraw, passFromLine, dribbleFromLine } from './drawShot.js';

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
function Mini({ box, scene, children, draw }) {
  const line = { fill: 'none', stroke: '#ffffffaa', 'stroke-width': 0.35 };
  return html`<svg class="sx-mini" viewBox=${`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label="ピッチの縮図（右が攻める向き）" preserveAspectRatio="xMidYMid meet" style=${draw?.handlers ? 'touch-action:none;user-select:none;max-height:52vh' : null} ...${draw?.handlers ?? {}}>
    <rect x=${-HL} y=${-HW} width=${2 * HL} height=${2 * HW} fill="#1b6b36" ...${line}/>
    <line x1="0" y1=${-HW} x2="0" y2=${HW} ...${line}/>
    <rect x=${HL - PA_D} y=${-PA_HW} width=${PA_D} height=${2 * PA_HW} ...${line}/><rect x=${HL - GA_D} y=${-GA_HW} width=${GA_D} height=${2 * GA_HW} ...${line}/>
    <rect x=${HL} y=${-GOAL_HW} width="2.4" height=${2 * GOAL_HW} fill="#fff" fill-opacity="0.85"/>
    ${scene.players.filter((p) => p.team === 0 && p.slot !== 0).map((p) => html`<circle cx=${p.x} cy=${p.y} r="1.4" fill="#cfd8dc" fill-opacity="0.7"/>`)}
    ${scene.players.filter((p) => p.team === 1).map((p) => html`<circle cx=${p.x} cy=${p.y} r="1.5" fill="#d9534f" stroke="#fff" stroke-width="0.25"/>`)}
    ${children}
    ${draw?.line.length > 1 ? html`<polyline points=${draw.line.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#ffd23f" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>` : null}</svg>`;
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
  // ?draw=1: 縮図の上で線を引いて、パス（受け手と種類）・ドリブル（向き）を選ぶ。タップでの選択も残す
  const field = scene && (step === 'pass' || step === 'dribble') ? miniBox(scene, step === 'pass' ? scene.players.filter((p) => p.team === 0 && targets.some((t) => t.to === p.slot)) : dirs.map((d) => miniPoint(scene.dir, d.x, d.y))) : null;
  const draw = useDraw(scene?.hero, field?.w ?? 60, (end, fast) => {
    const pick = step === 'pass' ? passFromLine(end, targets.flatMap((t) => { const p = scene.players.find((q) => q.team === 0 && q.slot === t.to); return p ? [{ ...t, x: p.x, y: p.y }] : []; }), fast)
      : dribbleFromLine(scene.hero, end, dirs.map((d) => ({ aim: d.aim, ...miniPoint(scene.dir, d.x, d.y) })));
    if (pick) setSel(pick);
    return !!pick;
  });
  useEffect(() => { draw.line.length = 0; }, [step]);
  const [help, setHelp] = useState(false);
  const title = hold.push ? html`指示 <small>ゴールまで ${Math.round(hold.dist)}m</small>` : html`決定的場面 <small>${hold.n}/${hold.max}回目・ゴールまで ${Math.round(hold.dist)}m</small>`;
  const note = html`${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}${evErr ? html`<p class="sx-error" role="alert">${evErr}</p>` : null}`;
  if (!step) {
    return html`<div class="sx-choice" role="dialog" aria-label=${hold.push ? '指示' : '決定的場面'}>
      <h2>${title}<button class="sx-help" aria-label="説明" aria-pressed=${help} onClick=${() => setHelp(!help)}>?</button></h2>
      <div class="sx-choice-list">${choiceOptions(hold, half, players).map((o) => html`<button class=${o.choice === 'auto' ? '' : 'primary'} disabled=${busy} onClick=${() => (o.choice === 'auto' ? onPick('auto') : enter(o.choice))}>
        <b>${o.label}</b><small>${o.detail}</small></button>`)}</div>
      ${note}${help ? html`<p class="muted">能力・調子で結果は変わります。選んでもうまくいくとは限りません。結果は採点と監督の評価に響きます。おまかせは評価に数えません。</p>` : null}</div>`;
  }
  const evLine = cur ? evalText(cur) : '見込みを計算しています…';
  return html`<div class="sx-choice sx-choice2" role="dialog" aria-label=${`${KIND[step]}の狙い`} style=${DRAW_SHOT ? 'position:fixed;inset:0;z-index:60;width:auto;max-width:none;max-height:none;overflow:auto;padding:6px 12px;background:#24322b;color:#f2f7f4' : null}>
    <h2>${KIND[step]} <small>${step === 'shot' ? '撃つ側から見た6分割' : step === 'pass' ? (DRAW_SHOT ? '自分から線を引く（速く引くと浮き球）' : '受け手をタップ') : (DRAW_SHOT ? '自分から運ぶ向きへ線を引く' : '向きをタップ')}</small></h2>
    <div class="sx-aim">
      ${step === 'shot' && DRAW_SHOT ? html`<${DrawShot} disabled=${busy} sel=${sel} onShot=${(x) => setSel((c) => (x ? { ...c, ...x } : { kind: c.kind }))}/>` : step === 'shot' ? html`<div class="sx-goal" role="group" aria-label="ゴールの6分割">${SHOT_CELLS.map(([aim, name], idx) => html`<button class=${sel.aim === aim ? 'primary' : ''} aria-pressed=${sel.aim === aim} disabled=${busy} onClick=${() => setSel({ ...sel, aim })}>
          <b>${name}</b><small>${ev?.[idx] ? pct(ev[idx].pCell) : '…'}</small></button>`)}</div>` :
        scene ? html`<${Mini} box=${field} scene=${scene} draw=${draw}>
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

// ?draw=1: ボールを持っていないときの動き。自分から線を引く（相手のボール保持者へ=寄せる・ほかの相手へ=マーク・空いた所へ=移動／味方ボールなら走り込む）。
export function DrawMove({ half, frame, slot, busy, error, onMove, onClose }) {
  const scene = miniScene({ x: frame.xy[2 * slot], y: frame.xy[2 * slot + 1] }, frame, half);
  const theirs = frame.own >= 0 ? frame.own >= 11 : (() => { const near = (a) => Math.min(...scene.players.filter((p) => p.team === a).map((p) => (p.x - frame.ball[0] * scene.dir) ** 2 + (p.y + frame.ball[1] * scene.dir) ** 2)); return near(1) < near(0); })();
  const ball = miniPoint(scene.dir, frame.ball[0], frame.ball[1]);
  const [plan, setPlan] = useState(null);
  const box = { x: -HL - 3, y: -HW - 2, w: 2 * HL + 6, h: 2 * HW + 4 };
  const draw = useDraw(scene.hero, box.w, (end) => {
    const d = (p) => Math.sqrt((end.x - p.x) ** 2 + (end.y - p.y) ** 2);
    const at = { x: Math.max(-HL, Math.min(HL, end.x * scene.dir)), y: Math.max(-HW, Math.min(HW, -end.y * scene.dir)) };
    const foe = scene.players.filter((p) => p.team === 1).sort((a, b) => d(a) - d(b))[0];
    if (!theirs) setPlan({ act: 'run', opts: { ...at, dur: 120 }, text: 'ここへ走り込む' });
    else if (d(ball) <= 5) setPlan({ act: 'press', opts: { dur: 120 }, text: 'ボールに寄せる' });
    else if (foe && d(foe) <= 4) setPlan({ act: 'mark', opts: { j: foe.slot, dur: 200 }, text: 'この相手をマークする' });
    else setPlan({ act: 'move', opts: { ...at, dur: 160 }, text: 'ここへ動いて守る' });
    return true;
  });
  return html`<div class="sx-choice sx-choice2" role="dialog" aria-label="動きの指示" style="position:fixed;inset:0;z-index:60;width:auto;max-width:none;max-height:none;overflow:auto;padding:6px 12px;background:#24322b;color:#f2f7f4">
    <h2>動き <small>${theirs ? '守備：相手ボール' : '攻撃：味方ボール'}・自分（黄）から線を引く</small></h2>
    <${Mini} box=${box} scene=${scene} draw=${draw}>
      <circle cx=${ball.x} cy=${ball.y} r="0.9" fill="#fff" pointer-events="none"/>
      <circle cx=${scene.hero.x} cy=${scene.hero.y} r="2" fill="#ffd23f" stroke="#06100c" stroke-width="0.4" pointer-events="none"/></${Mini}>
    <p class="sx-eval" aria-live="polite">${plan ? plan.text : theirs ? 'ボールへ=寄せる／相手へ=マーク／空いた所へ=移動' : '走り込みたい所まで引く'}</p>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    <div class="sx-aim-actions"><button disabled=${busy} onClick=${onClose}>やめる</button>
      <button class="primary" disabled=${busy || !plan} onClick=${() => onMove(plan.act, plan.opts)}>これで決める</button></div></div>`;
}
