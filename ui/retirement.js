// 引退の日のアニメーション（docs/design/gemini/15）。引退の日の一覧（B207）の前に1回だけ流す。
// 見せるだけで、状態も保存も変えない。タップで最後の絵へ飛び、「飛ばす」「一覧へ」で一覧に移る。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { japanWcFaceParts } from '../data/japanWcFaceParts.js';
import { schoolKit, matchKits, similarColors, lum } from '../data/kits.js';
import { primaryPosition } from '../sim/players.js';
import { faceFeatures } from './portrait.js';
import { LineIcon } from './lineIcon.js';
import { DURATION_MS, ROW_END_Y, CAPTAIN_STEP_Y, svgEl, createPlayerSVG, buildBackground, renderFrame } from './retirementArt.js';

// 横画面の1段の間隔と大きさ（人数 1〜12。見本の表）
const WIDE = [[0, 1.10], [128, 1.06], [114, 1.04], [104, 1.00], [96, .98], [90, .96], [84, .94], [78, .91], [74, .89], [70, .86], [67, .84], [64, .81]];

// 立ち位置。横は1段（13人以上は段を増やす）、縦は人を大きく見せるために寄せて何段かに分ける。
// slots は後ろの段から前の段の順。captain は前の段の中央。width は縦画面で映す幅。
export function retirementLayout(n, portrait) {
  const cols = portrait ? (n <= 3 ? Math.max(1, n) : n === 4 ? 2 : n <= 9 ? 3 : n <= 24 ? 4 : 6) : 12;
  const rows = Math.max(1, Math.ceil(n / cols));
  const sizes = Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r >= rows - n % rows ? 1 : 0));
  const widest = Math.max(...sizes);
  const [spacing, scale] = portrait ? [72, 1] : WIDE[Math.max(1, widest) - 1];
  // 横で段を分けるとき（13人以上）は画面の下に収まるように詰める
  const gap = portrait ? 100 : rows > 1 ? 66 : 0;
  const front = portrait ? Math.max(ROW_END_Y, 262 + (rows - 1) * gap) : rows > 1 ? 358 : ROW_END_Y;
  const slots = [];
  for (let r = 0; r < rows; r++) for (let i = 0; i < sizes[r]; i++) {
    slots.push({ x: 422 + (i - (sizes[r] - 1) / 2) * spacing, y: front - (rows - 1 - r) * gap, scale });
  }
  const captain = n - sizes[rows - 1] + Math.floor((sizes[rows - 1] - 1) / 2);
  return { slots, captain, width: Math.max(260, widest * spacing + 24), top: front - (rows - 1) * gap - 140, bottom: front + CAPTAIN_STEP_Y };
}

// 3年生の見た目。顔はゲームの顔、服は自校のホーム（GKはGKの色）、背番号と主将は引退時の記録。
export function retirementCast(state, report) {
  const own = state.ownSchool, kit = schoolKit(state.schools[own], own);
  const record = state.archive.retired?.[report.params.year];
  const nos = new Map(Object.entries(record?.nos || {}).map(([no, id]) => [id, Number(no)]));
  const gk = matchKits([kit, { main: '#3b7bf0', alt: '#ffffff' }], 0)[0].gk;
  const accent = main => similarColors(kit.alt, main) ? (lum(main) > .6 ? '#151d2b' : '#ffffff') : kit.alt;
  return report.params.players.map(id => state.persons[id]).filter(Boolean).map(player => {
    const goalie = primaryPosition(player) === 'GK', shirt = goalie ? gk.shirt : kit.main;
    return {
      id: player.id, no: nos.get(player.id) ?? '', captain: record?.captain === player.id, height: player.play.body.h,
      features: faceFeatures(player.face.seed, japanWcFaceParts(player.id)),
      shirt, alt: accent(shirt),
      pattern: !goalie && kit.mainSub ? kit.mainPat || '' : '', sub: kit.mainSub || kit.alt,
      shorts: goalie ? gk.shorts : kit.mainShorts || (lum(kit.main) > .6 ? '#222222' : '#f2f2f2'),
      socks: goalie ? gk.socks : kit.mainSocks || kit.main,
    };
  }).sort((a, b) => (a.no || 999) - (b.no || 999));
}

const emotion = (i, n, captain) => n === 1 || captain ? 'crySmile' : n === 2 ? 'smile' : ['cry', 'smile', 'cry', 'smile', 'crySmile'][i % 5];
const LAYERS = ['sky', 'hills', 'buildings', 'trees', 'flag', 'fence', 'ground', 'shadows', 'players', 'foreground', 'atmosphere'];

// svg の中身を作る。返り値の draw(ms) で1コマ、fit() で画面の形に合わせる。
function buildScene(svg, cast, flagKit) {
  const layers = { defs: svgEl('defs', null, svg) };
  for (const name of LAYERS) layers[name] = svgEl('g', null, svg);
  const scene = buildBackground(layers, flagKit.main, similarColors(flagKit.alt, flagKit.main) ? '#f8fafc' : flagKit.alt);
  let instances = [], portrait = null, last = 0;

  function place(tall) {
    portrait = tall;
    layers.shadows.replaceChildren(); layers.players.replaceChildren();
    const n = cast.length, layout = retirementLayout(n, tall);
    // 主将（記録が無ければ番号順の中央の人が一歩出る。腕章は付けない）を前の段の中央へ
    const lead = cast.find(p => p.captain) || cast[Math.floor((n - 1) / 2)];
    const order = cast.filter(p => p !== lead);
    order.splice(layout.captain, 0, lead);
    const entries = order.map((p, i) => {
      const slot = layout.slots[i], isCap = p === lead;
      return {
        data: { ...p, isCaptain: isCap }, player: p,
        targetX: slot.x, targetY: slot.y, targetScale: slot.scale * (.94 + Math.max(0, Math.min(1, (p.height - 160) / 29)) * .12),
        walkDelay: Math.min(.4, Math.abs(i - layout.captain) * .045) + ((i * 37) % 10) * .008,
        walkPhase: (i * 1.37) % (Math.PI * 2), startOffsetY: -6 - ((i * 23) % 12), index: i,
      };
    });
    // 後ろの段から描く。同じ段では主将を最後に
    entries.sort((a, b) => a.targetY - b.targetY || a.data.isCaptain - b.data.isCaptain);
    instances = entries.map(entry => {
      const shadowG = svgEl('g', null, layers.shadows);
      const longShadow = svgEl('ellipse', { cx: 0, cy: 0, rx: 24, ry: 7.5, fill: '#1b2419', opacity: .25 }, shadowG);
      const contactShadow = svgEl('ellipse', { cx: 0, cy: 0, rx: 20, ry: 5.5, fill: '#151c16', opacity: .42 }, shadowG);
      const built = createPlayerSVG({ ...entry.player, isCaptain: entry.player.captain, number: entry.player.no, finalEmotion: emotion(entry.index, n, entry.data.isCaptain), id: `ret${entry.index}` });
      layers.players.appendChild(built.group);
      return { entry, shadowG, longShadow, contactShadow, group: built.group, parts: built.parts };
    });
    // ボールは列に重ならないように置く（段を分けたときは前の段の下か、横画面なら列の外へ）
    const many = layout.slots.some(s => s.y !== layout.slots[layout.captain].y);
    layers.foreground.firstChild.setAttribute('transform', tall ? `translate(384, ${layout.bottom + (many ? 36 : 22)})` : `translate(${many ? 40 : 384}, 366)`);
    layers.foreground.style.display = tall && n > 12 ? 'none' : ''; // 縦で13人以上は置く場所がない
    return layout;
  }
  let layout = null;
  return {
    draw(ms) { last = ms; renderFrame(scene, instances, ms); },
    fit() {
      const { width: w, height: h } = svg.getBoundingClientRect();
      if (!w || !h) return;
      const tall = h > w;
      if (tall !== portrait) { layout = place(tall); renderFrame(scene, instances, last); }
      const aspect = w / h;
      let box;
      if (tall) {
        // 人数が多いときは題とボタンに重ならない大きさまで引く
        const vw = Math.max(layout.width, (layout.bottom - layout.top) / .7 * aspect), vh = vw / aspect;
        box = [422 - vw / 2, (layout.top + layout.bottom) / 2 - vh * .52, vw, vh];
      } else {
        const vw = Math.max(844, 390 * aspect), vh = vw / aspect;
        box = [422 - vw / 2, (390 - vh) * .52, vw, vh];
      }
      svg.setAttribute('viewBox', box.map(v => v.toFixed(1)).join(' '));
    },
  };
}

export function RetirementScene({ state, report, onDone }) {
  const svg = useRef(), api = useRef(), button = useRef();
  const [finished, setFinished] = useState(false);
  const [{ cast, kit }] = useState(() => ({ cast: retirementCast(state, report), kit: schoolKit(state.schools[state.ownSchool], state.ownSchool) }));
  const opened = useRef(Date.now());
  useEffect(() => {
    const scene = buildScene(svg.current, cast, kit);
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let frame = 0, elapsed = 0, previous = null, done = false;
    const stop = () => { cancelAnimationFrame(frame); frame = 0; previous = null; };
    const finish = () => { stop(); done = true; elapsed = DURATION_MS; scene.draw(DURATION_MS); setFinished(true); };
    const tick = now => {
      if (previous !== null) elapsed += Math.min(100, now - previous);
      previous = now;
      if (elapsed >= DURATION_MS) return finish();
      scene.draw(elapsed);
      frame = requestAnimationFrame(tick);
    };
    const play = () => { if (!done && !frame && !document.hidden) frame = requestAnimationFrame(tick); };
    const visibility = () => { if (document.hidden) stop(); else play(); };
    const motion = () => { if (media.matches) finish(); };
    const resize = () => scene.fit();
    scene.fit();
    api.current = { finish, done: () => done };
    if (media?.matches) finish(); else { scene.draw(0); play(); }
    button.current?.focus({ preventScroll: true });
    document.addEventListener('visibilitychange', visibility);
    media?.addEventListener?.('change', motion);
    window.addEventListener('resize', resize);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', visibility);
      media?.removeEventListener?.('change', motion);
      window.removeEventListener('resize', resize);
    };
  }, []);
  // 開いた直後の連打では飛ばさない
  const tap = () => {
    if (Date.now() - opened.current < 450) return;
    if (api.current.done()) onDone(); else api.current.finish();
  };
  return html`<div class="retirement-scene" role="dialog" aria-modal="true" aria-label="引退の日の場面" onClick=${tap}>
    <svg ref=${svg} preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>
    <h2><${LineIcon} name="team"/> 引退の日 <small>3年生 ${cast.length}人</small></h2>
    <button ref=${button} onClick=${e => { e.stopPropagation(); onDone(); }}>${finished ? '一覧へ' : '飛ばす'}</button>
  </div>`;
}

// アプリを開いている間は同じ引退の日を二度流さない（保存しない）。
const seen = new Set();
export function RetirementIntro({ state, report, children }) {
  const key = `${state.meta.seed}:${report.id}`;
  const [open, setOpen] = useState(() => !seen.has(key) && report.params.players.some(id => state.persons[id]));
  return open ? html`<${RetirementScene} state=${state} report=${report} onDone=${() => { seen.add(key); setOpen(false); }}/>` : children;
}
