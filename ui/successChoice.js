// 試合中の選択（B29 決定的場面・B64 S-a「指示」ボタン）の画面。観戦中、主人公がボールを持ったとき、試合が止まり、ここで選ぶ。
// 1段目: 指で視点を動かして、プレーの種類を選ぶ。2段目: その視点のまま、光る丸から線を引き、指を離すと決まる。
// hold はエンジンの場面の情報（docs/design/b29-choice-api.md。cands・all）。cands が null の種類は出さない。
// 見込みはエンジンの choiceEval（実行と同じ式）を worker 経由で呼んで出す。純関数は DOM に触らない（試験からも使う）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { HL, HW, GOAL_HW, GOAL_H, PA_D, PA_HW, GA_D, GA_HW } from '../engine/consts.js';
import { attackSign } from '../render/attackdir.js';
import { DrawLayer, orbitCam, fitPassCam, aimOfLine, passFromLine, dribbleFromLine } from './drawShot.js';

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
const HINT = { shot: 'ゴールへ線を引く', pass: '味方か、走り込む先へ線を引く', dribble: '運ぶ向きへ線を引く', press: 'ボールへ線を引く', mark: 'マークする相手へ線を引く', move: '行き先へ線を引く' };
const NAME = { shot: 'シュート', pass: 'パス', dribble: 'ドリブル', press: '寄せる', mark: 'マーク', move: 'カバー' };
const MOVE_DUR = 160; // 守備の指示が効く長さ（tick。約8秒）
const nearest = (list, s, end) => list.map((o) => { const p = s.screen(o.x, o.y, 1); return p ? { o, d: Math.sqrt((p[0] - end.x) ** 2 + (p[1] - end.y) ** 2) } : null; }).filter(Boolean).sort((a, b) => a.d - b.d)[0];

export function ChoicePanel({ hold, half, frame, players = [], busy, error, onPick, is3d = true }) {
  const gs = attackSign(half) || 1, hero = { x: hold.x, y: hold.y }, gx = gs * HL, defense = !!hold.defense;
  const [step, setStep] = useState(null);
  // 視点: 主人公の後ろ、攻めるゴールの方向から始める。指で回転・拡大
  const [cam, setCam] = useState(() => ({ yaw: Math.atan2(-hero.y, gx - hero.x), pitch: 0.6, dist: 22 }));
  const acts = defense ? ['press', 'mark', 'move'] : choiceOptions(hold, half, players).map((o) => o.choice).filter((c) => c !== 'auto');
  const at = (i) => ({ i, x: frame.xy[2 * i], y: frame.xy[2 * i + 1] });
  const targets = defense ? [] : passTargets(hold).map((t) => ({ ...t, ...at(t.to) })), dirs = defense ? [] : dribbleDirs(hold);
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
  const bestKind = (t, want) => (t.kinds.some((k) => k.kind === want) ? want : t.kinds.reduce((a, b) => (b.p > a.p ? b : a)).kind);
  // 線の終点 → プレー。決められなければ false（引き直し）
  const onLine = (end, speed, s, preview = false) => {
    if (busy) return false;
    const done = (c) => { if (preview) return c; const detail = c.act === 'shot' ? SHOT_CELLS.find(([i]) => i === c.aim)?.[1] : c.act === 'pass' ? (players[c.aim]?.name ?? '') : c.act === 'dribble' ? DRIBBLE_DIRS[c.aim] : ''; onPick(c, `${NAME[step]}${detail ? '：' + detail : ''}`, orbitCam(hero, cam)); return true; };
    if (step === 'shot') {
      const g = s.goal ? s.goal(end.x, end.y, gx) : null, p = g ? null : s.ground(end.x, end.y);
      const y = g ? g.y : p?.y, h = g ? g.h : p && Math.abs(p.x - gx) <= 6 ? ((p.x - gx) * gs > 1 ? GOAL_H * 0.75 : GOAL_H * 0.25) : -9;
      if (!(Math.abs(y) < GOAL_HW + 0.8 && h > -0.6 && h < GOAL_H + 0.6)) return false; // 枠の少し外は端の升
      return done({ act: 'shot', aim: aimOfLine(y, h, gs), kind: speed === 'fast' ? 'power' : speed === 'slow' ? 'place' : 'normal' });
    }
    const p = s.ground(end.x, end.y); if (!p) return false;
    if (step === 'pass') {
      const near = nearest(targets, s, end);
      if (near && near.d <= 45) return done({ act: 'pass', aim: near.o.to, kind: bestKind(near.o, speed === 'fast' ? 'lob' : 'foot') });
      // 画面の外の味方は、芝へ引いただけでは選ばない
      const pick = passFromLine({ x: p.x * gs, y: -p.y * gs }, targets.filter((t) => s.inView(t.x, t.y)).map((t) => ({ ...t, ...miniPoint(gs, t.x, t.y) })), speed === 'fast');
      return pick ? done({ act: 'pass', ...pick }) : false;
    }
    if (step === 'dribble') {
      const pick = dribbleFromLine(miniPoint(gs, hero.x, hero.y), miniPoint(gs, p.x, p.y), dirs.map((d) => ({ aim: d.aim, ...miniPoint(gs, d.x, d.y) })));
      return pick ? done({ act: 'dribble', ...pick }) : false;
    }
    if (step === 'press') { const near = nearest([ball], s, end); return near && near.d <= 70 ? done({ order: 'press', opts: { dur: MOVE_DUR } }) : false; }
    if (step === 'mark') { const near = nearest(foes, s, end); return near && near.d <= 60 ? done({ order: 'mark', opts: { j: near.o.i - 11, dur: MOVE_DUR } }) : false; }
    return done({ order: 'move', opts: { x: Math.max(-HL, Math.min(HL, p.x)), y: Math.max(-HW, Math.min(HW, p.y)), dur: MOVE_DUR } });
  };
  const ring = (p, r = 12, active = false) => (p ? html`<circle cx=${p[0]} cy=${p[1]} r=${r} fill=${active ? "#ffd23f" : "none"} fill-opacity="0.55" stroke=${active ? "#ffd23f" : "#fff"} stroke-width=${active ? "5" : "2.5"}/>` : null);
  const marks = (screen, end, speed, surface) => {
    const selected = end && surface ? onLine(end, speed, surface, true) : null;
    if (step === 'shot') {
      const poly = (q, active) => (q.every(Boolean) ? html`<polygon points=${q.join(' ')} fill="#ffd23f" fill-opacity=${active ? "0.6" : "0.06"} stroke=${active ? "#ffd23f" : "#fff"} stroke-opacity="0.8" stroke-width=${active ? "4" : "1.5"}/>` : null);
      return SHOT_CELLS.map(([aim]) => poly(shotCellPoints(aim, gs, surface.is3d).map(([x, y, h]) => screen(x, y, h)), selected?.aim === aim));
    }
    if (step === 'pass') return targets.map((t) => { const p = screen(t.x, t.y); return p ? html`<g>${ring(p, 12, selected?.aim === t.to)}<text x=${p[0]} y=${p[1] + 28} text-anchor="middle" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke" font-size="12">${players[t.to]?.name ?? `${t.to}番`} ${pct(t.p)}</text></g>` : null; });
    if (step === 'press') return ring(screen(ball.x, ball.y), 18, !!selected);
    if (step === 'mark') return foes.map((q) => ring(screen(q.x, q.y), 12, selected?.opts?.j === q.i - 11));
    return null;
  };
  const layer = html`<${DrawLayer} from=${hero} camera=${orbitCam(hero, cam)} view=${step ? null : (d) => setCam((c) => ({ yaw: c.yaw + d.dx * 0.006, pitch: Math.max(0.15, Math.min(1.3, c.pitch + d.dy * 0.004)), dist: Math.max(9, Math.min(60, c.dist / d.zoom)) }))} marks=${step ? marks : null} onEnd=${onLine}/>`;
  const title = defense ? '守備の場面' : hold.push ? '指示' : `決定的場面 ${hold.n}/${hold.max}`;
  return html`${layer}<div class="sx-choice sx-choice2" role="dialog" aria-label=${title} style=${DRAW_PANEL}>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    ${step ? html`<p class="sx-who"><b>${NAME[step]}</b>：${HINT[step]}</p><div class="sx-aim-actions"><button disabled=${busy} onClick=${reselect}>選び直す</button></div>` :
      html`<p class="sx-who"><b>${title}</b><br/><small>${is3d ? '指で視点を動かせます・' : ''}${defense ? '守備は成否のみ（選択の採点は攻撃のみ）' : '選択の採点あり'}</small></p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${acts.map((a) => html`<button class="primary" disabled=${busy} onClick=${() => choose(a)}>${NAME[a]}</button>`)}<button disabled=${busy} onClick=${() => onPick('auto')}>おまかせ</button></div>`}</div>`;
}
