import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { ZONES } from '../data/zones.js';
import { formationShape, shapeZones } from '../data/shape.js';
import { roleZones } from '../engine/zones.js';
import { ZONE_ROWS, ZONE_COLUMNS, region } from '../sim/zoneLayout.js';
import { pitchSvg, VIEWBOX } from '../render/view2d.js';

const PHASES = [
  ['att', 0, '攻撃・自陣'], ['att', 1, '攻撃・中盤'], ['att', 2, '攻撃・敵陣'],
  ['def', 0, '守備・敵陣'], ['def', 1, '守備・中盤'], ['def', 2, '守備・自陣'],
];
const HOLD = 1.4, MOVE = 1.1, SEGMENT = HOLD + MOVE;
// 試合入力の優先順（編集済み→自由配置→陣形と役割の表）。
export function previewZones(setup) {
  return setup.zones || (setup.shape ? shapeZones(setup.shape) : roleZones(setup.formation, null, setup.roles) || ZONES[setup.formation]);
}
export function phasePoints(zones, index) {
  const [side, phase] = PHASES[index];
  return zones[side][phase].map(cells => {
    const p = region(cells);
    return [-52.5 + (p.r + .5) * 105 / ZONE_ROWS, -34 + (p.l + .5) * 68 / ZONE_COLUMNS];
  });
}
export function LibraryPhasePreview({ setup }) {
  const [phase, setPhase] = useState(0), [playing, setPlaying] = useState(false), [fraction, setFraction] = useState(0);
  const time = useRef(0), last = useRef(null);
  const zones = previewZones(setup), shape = setup.shape || formationShape(setup.formation);
  useEffect(() => {
    if (!playing) return;
    let request;
    last.current = null;
    const step = now => {
      if (last.current !== null) time.current += Math.min(.1, (now - last.current) / 1000);
      last.current = now;
      const t = time.current % (PHASES.length * SEGMENT), i = Math.floor(t / SEGMENT), r = t - i * SEGMENT;
      const x = Math.max(0, Math.min(1, (r - HOLD) / MOVE));
      setPhase(i); setFraction(x * x * (3 - 2 * x));
      request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(request); last.current = null; };
  }, [playing]);
  function select(i) { time.current = i * SEGMENT; setPhase(i); setFraction(0); }
  function stop() { setPlaying(false); select(fraction >= .5 ? (phase + 1) % PHASES.length : phase); }
  const a = phasePoints(zones, phase), b = phasePoints(zones, (phase + 1) % PHASES.length);
  const shown = fraction >= .5 ? (phase + 1) % PHASES.length : phase;
  return html`<div class="library-phase-preview">
    <svg class="library-phase-pitch" viewBox=${VIEWBOX} role="img" aria-label="6局面の立ち位置、右へ攻撃">
      <g dangerouslySetInnerHTML=${{ __html: pitchSvg() }}/>
      <circle cx=${(shape[0][0] - .5) * 105} cy=${shape[0][1] * 30.6} r="2.35" fill="#f3d06e" stroke="#233c29" stroke-width=".65"/>
      ${a.map((p, i) => html`<circle key=${i} data-slot=${i + 1} cx=${p[0] + (b[i][0] - p[0]) * fraction} cy=${p[1] + (b[i][1] - p[1]) * fraction} r="2.35" fill="#fff" stroke="#233c29" stroke-width=".65"/>`)}
    </svg>
    <div class="library-phase-controls"><strong role="status">${PHASES[shown][2]}</strong>
      <div class="library-phase-buttons" role="group" aria-label="局面を選ぶ">${PHASES.map((p, i) => html`<button type="button" aria-label=${p[2]} aria-pressed=${shown === i} onClick=${() => { setPlaying(false); select(i); }}>${i < 3 ? '攻' : '守'}${i % 3 + 1}</button>`)}</div>
      <button type="button" aria-label=${playing ? '停止' : '再生'} onClick=${() => playing ? stop() : setPlaying(true)}>${playing ? '■ 停止' : '▶ 再生'}</button>
    </div>
    <small class="library-phase-caption">局面ごとの立ち位置。実際の試合の動きとは異なります</small>
  </div>`;
}
