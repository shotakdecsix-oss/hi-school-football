import {html,useRef,useState} from './vendor/preact-htm.js';
import {checkShape,shapeName,formationShape,SH_D0,SH_D1,SH_BACK} from '../data/shape.js';
import {shapeNearest,slotPositions,stdRoleAt,roleChoicesAt,movedShapeZones,roleLikeZones} from '../sim/friendly.js';
import {ROLE_NAME} from '../data/roles.js';
import {Portrait} from './portrait.js';
import {LineIcon} from './lineIcon.js';

// 自由なフォーメーション 段2: 配置の編集（ゾーン配置 ZoneEditor と同じ作り。押し間違い対策 No.2）。
// 選手は右の「選手」欄で選ぶ。場所は図の升（9レーン×12行。段2-b）をタップ。図の選手マーカーは押せない。GK は固定。
export const SHAPE_LANES = 9, SHAPE_ROWS = 12, LANE_STEP = 1.8 / (SHAPE_LANES - 1); // 横の中心は -0.9〜+0.9 を8等分（真ん中のレーン＝横0。左右対称）
const L = 105, W = 68, LAT = 34 * .9, CW = L / SHAPE_ROWS, CH = LANE_STEP * LAT, Y0 = W / 2 - (.9 + LANE_STEP / 2) * LAT; // 横 ±1 = ±30.6m（data/shape.js の meters と同じ）。レーンの幅は横 0.225（約6.9m）
const r3 = v => Math.round(v * 1000) / 1000 || 0; // -0 を 0 に
// 升の中心の配置。奥行は全長を12等分、横の中心は -0.9・-0.675・-0.45・-0.225・0・…・0.9。最前と最後尾の行は置けない（奥行の範囲外）
export function cellPoint(r, l) {
  const d = (r + .5) / SHAPE_ROWS, lat = -.9 + LANE_STEP * l;
  if (l < 0 || l >= SHAPE_LANES || r < 0) return null;
  if (d < SH_D0 || r === SHAPE_ROWS - 1) return null;
  return [r3(Math.min(d, SH_D1)), r3(lat)];
}
// いまの場所の升（連続値なので、10レーンで保存した配置や陣形の元の位置も、最も近い升に出す）
export const cellOf = ([d, lat]) => [Math.min(SHAPE_ROWS - 1, Math.max(0, Math.floor(d * SHAPE_ROWS))), Math.min(SHAPE_LANES - 1, Math.max(0, Math.round((lat + .9) / LANE_STEP)))];
const toXY = ([d, lat]) => [d * L, W / 2 + lat * LAT];
// 置けなかった理由（短く）
export function shapeError(e) {
  const m = String(e?.message || e);
  return /m 未満/.test(m) ? '近すぎます（5m未満）' : /最低1人/.test(m) ? '後ろ（水色の線より自陣側）に1人以上必要です' : 'そこには置けません';
}
// 選んだ枠 slot を升 (r,l) へ。置けなければ {error}
export function moveSlot(shape, slot, r, l) {
  const p = cellPoint(r, l);
  if (!p || slot < 1 || slot > 10) return {error: 'そこには置けません'};
  const next = shape.map(q => q.slice()); next[slot] = p;
  try { checkShape(next); } catch (e) { return {error: shapeError(e)}; }
  return {shape: next};
}

export function ShapeEditor({state,setup,onChange,busy,onClose,head=null}) {
  const shape = setup.shape || formationShape(setup.formation), near = shapeNearest(shape);
  const origin = useRef(setup.shape ? near.name : setup.formation); // 「元の陣形」＝編集を始めたときの陣形
  const [slot,setSlot] = useState(1), [note,setNote] = useState(''), [undo,setUndo] = useState([]);
  const positions = slotPositions(setup.formation, setup.shape);
  const players = Array.from({length: 11}, (_, i) => state.persons[setup.selection[i]]);
  const label = i => players[i] ? `${players[i].play.no} ${players[i].name[0]}` : positions[i];
  const [sr, sl] = cellOf(shape[slot]);
  // 位置を動かしたら、新しい位置で選べなくなった役割（と標準に戻った役割）だけ外す（B2′。外したら小さく知らせる）
  function keepRoles(next, name) {
    if (!setup.roles) return [undefined, ''];
    const kept = {}, lost = [];
    for (const [s, r] of Object.entries(setup.roles)) {
      if (!roleChoicesAt(name, +s, next).includes(r)) lost.push(players[s] ? players[s].name[0] : positions[s]);
      else if (r !== stdRoleAt(name, +s, next)) kept[s] = r;
    }
    return [Object.keys(kept).length ? kept : undefined, lost.length ? `${lost.join('・')}の役割は、この場所では選べないので標準に戻しました` : ''];
  }
  function apply(next) {
    const n = shapeNearest(next), [roles, msg] = keepRoles(next, n.name);
    // 局面の立ち位置（表）は、動かした選手の行だけ「位置から自動」に戻す（層3 L3-2・SHO 2026-12-11）
    onChange({...setup, shape: next, formation: n.name, roles, zones: movedShapeZones(setup.zones, shape, next), zones10: undefined});
    return msg;
  }
  function tap(r, l) {
    if (busy) return;
    const res = moveSlot(shape, slot, r, l);
    if (res.error) { setNote(res.error); return; }
    setUndo([...undo.slice(-9), shape]); setNote(apply(res.shape));
  }
  function back() { const prev = undo.at(-1); if (!prev) return; setUndo(undo.slice(0, -1)); setNote(apply(prev)); }
  function reset() { setUndo([]); setNote(''); onChange({...setup, shape: undefined, formation: origin.current, roles: undefined, zones: undefined, zones10: undefined}); }
  const cells = [];
  for (let r = 0; r < SHAPE_ROWS; r++) for (let l = 0; l < SHAPE_LANES; l++) {
    const ok = !!cellPoint(r, l), here = r === sr && l === sl;
    cells.push(html`<rect x=${r * CW} y=${Y0 + l * CH} width=${CW} height=${CH} fill=${!ok ? 'url(#shape-hatch)' : (r + .5) / SHAPE_ROWS <= SH_BACK ? '#173f2b' : '#123323'} stroke="#aac5a333" stroke-width=".15"
      role=${ok ? 'button' : null} tabindex=${ok ? 0 : -1} aria-label=${ok ? `升 ${r + 1}行${l + 1}列${here ? '（いまの場所）' : ''}` : null}
      onClick=${() => ok && tap(r, l)} onKeyDown=${e => { if (ok && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(r, l); } }}/>`);
  }
  return html`<section class="zone-workspace shape-workspace">
    <div class="zone-toolbar">${head}
      <p class="shape-name" role="status"><b>${shapeName(shape)}</b><small>近い陣形 ${near.name}</small></p>
      <select aria-label="選手" value=${slot} disabled=${busy} onChange=${e => { setSlot(+e.currentTarget.value); setNote(''); }}>${positions.slice(1).map((pos, i) => html`<option value=${i + 1}>${label(i + 1)}（${pos}）</option>`)}</select>
      <button disabled=${busy || !undo.length} onClick=${back}>1つ戻す</button>
      <button disabled=${busy || !setup.shape} onClick=${reset}>元の陣形に戻す</button>
      ${onClose ? html`<button onClick=${onClose}><${LineIcon} name="check"/> 編集を終える</button>` : null}
    </div>
    <svg class="coverage-pitch shape-pitch" viewBox="-1 2.4 107 63.2" role="group" aria-label="配置の升。升をタップして選んだ選手を動かす">
      <defs><pattern id="shape-hatch" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 2 2 0" stroke="#4d5f55" stroke-width=".3"/></pattern></defs>
      <rect width="105" height="68" fill="#102b20"/>${cells}
      <line x1=${SH_BACK * L} y1="0" x2=${SH_BACK * L} y2="68" stroke="#8fddff" stroke-width=".3" stroke-dasharray="1 1" pointer-events="none"/>
      <path d="M0 0h105v68H0z M52.5 0v68 M0 14h16.5v40H0 M105 14H88.5v40H105" fill="none" stroke="#c6d9bf90" stroke-width=".3" pointer-events="none"/>
      <rect x=${sr * CW + .4} y=${Y0 + sl * CH + .4} width=${CW - .8} height=${CH - .8} fill="none" stroke="#ffcf33" stroke-width=".6" pointer-events="none"/>
      <g pointer-events="none">${shape.map((p, i) => { const [x, y] = toXY(p), sel = i === slot; return html`<g aria-label=${`配置 ${label(i)}${sel ? ' 選択中' : ''}`}>
        <circle cx=${x} cy=${y} r=${sel ? 3.6 : 3.1} fill=${sel ? '#ffcf33' : i === 0 ? '#2a3c55' : '#153928'} stroke=${sel ? '#fff' : '#b1d3b3'} stroke-width=${sel ? .7 : .4}/>
        <foreignObject x=${x - 2.6} y=${y - 2.9} width="5.2" height="5.2">${players[i] ? html`<${Portrait} player=${players[i]} size=${5.2}/>` : null}</foreignObject>
        <text x=${x} y=${y + 5} text-anchor="middle" font-size="2" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke">${label(i)}</text></g>`; })}</g>
    </svg>
    <footer class="zone-footer"><strong>${label(slot)}（${positions[slot]}）</strong><span role="alert">${note || '升をタップして動かす'}</span></footer>
  </section>`;
}

// 層3 L3-2: 配置の編集の「役割」の段。配置と同じ図で、選手を押して役割を選ぶ（役割を選んでも立ち位置は自動では変えない。
// 立ち位置は「役割らしく」で当てる。SHO 2026-12-11）。陣形のまま（配置をまだ動かしていない）でも役割は選べる
export function RoleStep({state,setup,onChange,busy,head=null}) {
  const free = setup.shape !== undefined, shape = setup.shape || formationShape(setup.formation);
  const [slot,setSlot] = useState(1), [note,setNote] = useState('');
  const positions = slotPositions(setup.formation, setup.shape);
  const players = Array.from({length: 11}, (_, i) => state.persons[setup.selection[i]]);
  const label = i => players[i] ? `${players[i].play.no} ${players[i].name[0]}` : positions[i];
  const std = i => stdRoleAt(setup.formation, i, setup.shape), roleOf = i => i >= 1 ? setup.roles?.[i] || std(i) : 'GK';
  const choices = roleChoicesAt(setup.formation, slot, setup.shape);
  function setRole(r) {
    const roles = {...(setup.roles || {})};
    if (r === std(slot)) delete roles[slot]; else roles[slot] = r;
    setNote(''); onChange({...setup, roles: Object.keys(roles).length ? roles : undefined});
  }
  function like() {
    const zones = roleLikeZones(setup.shape, setup.zones, setup.roles, [slot]);
    setNote(JSON.stringify(zones) === JSON.stringify(setup.zones) ? '立ち位置は変わりません（差が1マスより小さい）' : '立ち位置を役割らしくしました');
    onChange({...setup, zones});
  }
  return html`<section class="zone-workspace shape-workspace role-step">
    <div class="zone-toolbar">${head}
      <select aria-label="選手" value=${slot} disabled=${busy} onChange=${e => { setSlot(+e.currentTarget.value); setNote(''); }}>${positions.slice(1).map((pos, i) => html`<option value=${i + 1}>${label(i + 1)}（${roleOf(i + 1)}）</option>`)}</select>
      <div class="role-chips" role="group" aria-label="役割">${choices.length > 1 ? choices.map(r => html`<button aria-pressed=${roleOf(slot) === r} disabled=${busy} title=${ROLE_NAME[r]} aria-label=${`${ROLE_NAME[r]}${r === std(slot) ? '（標準）' : ''}`} onClick=${() => setRole(r)}>${r}${r === std(slot) ? html`<small>標準</small>` : null}</button>`) : html`<small>${roleOf(slot)}（固定）</small>`}</div>
      ${free ? html`<button disabled=${busy || choices.length < 2} onClick=${like}><${LineIcon} name="target"/> 役割らしく</button>` : null}
      <details class="role-q"><summary aria-label="役割の説明"><span aria-hidden="true">？</span></summary><div class="role-q-body"><p>役割で変わるのは、動き方と適性です。選んでも立ち位置は変わりません。</p>${free ? html`<p>「役割らしく」で、その役割に合う立ち位置（局面の段）を当てます。</p>` : html`<p>配置を動かすと「役割らしく」が使えます。</p>`}</div></details>
      ${note ? html`<small class="zone-note" role="status">${note}</small>` : null}
    </div>
    <svg class="coverage-pitch shape-pitch" viewBox="-1 2.4 107 63.2" role="group" aria-label="役割。選手を押して選ぶ">
      <rect width="105" height="68" fill="#102b20"/>
      <path d="M0 0h105v68H0z M52.5 0v68 M0 14h16.5v40H0 M105 14H88.5v40H105" fill="none" stroke="#c6d9bf90" stroke-width=".3" pointer-events="none"/>
      ${shape.map((p, i) => { const [x, y] = toXY(p), sel = i === slot, changed = i >= 1 && !!setup.roles?.[i]; return html`<g role=${i ? 'button' : 'img'} tabindex=${i ? 0 : -1} aria-label=${`${label(i)} 役割 ${ROLE_NAME[roleOf(i)] || roleOf(i)}${sel ? ' 選択中' : ''}`} style=${i ? 'cursor:pointer' : ''} onClick=${() => { if (i) { setSlot(i); setNote(''); } }} onKeyDown=${e => { if (i && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSlot(i); } }}>
        <circle cx=${x} cy=${y} r=${sel ? 3.6 : 3.1} fill=${sel ? '#ffcf33' : i === 0 ? '#2a3c55' : '#153928'} stroke=${sel ? '#fff' : '#b1d3b3'} stroke-width=${sel ? .7 : .4}/>
        <foreignObject x=${x - 2.6} y=${y - 2.9} width="5.2" height="5.2" pointer-events="none">${players[i] ? html`<${Portrait} player=${players[i]} size=${5.2}/>` : null}</foreignObject>
        <rect x=${x - 3} y=${y - 6.6} width="6" height="2.6" rx=".6" fill=${changed ? '#ffcf33' : '#0d2219'} stroke="#b1d3b3" stroke-width=".2" pointer-events="none"/>
        <text x=${x} y=${y - 4.65} text-anchor="middle" font-size="1.8" font-weight="bold" fill=${changed ? '#102219' : '#e3f0e6'} pointer-events="none">${roleOf(i)}</text>
        <text x=${x} y=${y + 5} text-anchor="middle" font-size="2" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke" pointer-events="none">${label(i)}</text></g>`; })}
    </svg>
  </section>`;
}
