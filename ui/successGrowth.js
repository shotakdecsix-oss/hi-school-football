// 自選手の成長グラフ（B94）。総合力と能力のまとまり（8軸）を切り替える折れ線。外部のグラフ用ライブラリは使わない。
// 実線と丸 = 月の記録。白抜き = 月の記録が無い季の、季末の総合力（history の値。まとまりは記録が無いので出さない）。
import { html, useState } from './vendor/preact-htm.js';
import { GrowthChart, connectedSegments } from './growthChart.js';
import { AB } from '../engine/abil.js';
import { FIELD_AXES, GK_AXES } from '../sim/playerPresentation.js';
import { monthIndex, abilitiesOf } from '../sim/success/growth.js';

const W = 640, H = 220, L = 40, R = 12, T = 18, B = 28;
const SEASON_END = 11; // 季末の点を置く月
// 点（x は通算の月、v は表示の値）と、クラブが変わった位置
export function growthSeries(state, axis = null) {
  const rows = state.growth ?? [], axes = state.hero.play.mainPosition === 'GK' ? GK_AXES : FIELD_AXES;
  const keys = axis === null ? null : axes[axis][1];
  const months = rows.map((r) => ({ x: monthIndex(r[0], r[1]), season: r[0], month: r[1], age: r[2],
    v: (keys ? keys.reduce((n, k) => n + abilitiesOf(r)[AB[k]], 0) / keys.length : r[3]) / 10 }));
  const first = rows[0]?.[0] ?? Infinity;
  const past = keys ? [] : state.history.filter((h) => h.season < first).map((h) => ({ x: monthIndex(h.season, SEASON_END), season: h.season, month: null, age: h.age, v: h.ovr / 10 }));
  const clubs = [...state.history.map((h) => [h.season, h.club])];
  if (state.club && state.season > state.history.length) clubs.push([state.season, state.club.name]);
  const moves = clubs.slice(1).map(([season, club], i) => ({ season, from: clubs[i][1], to: club })).filter((m) => m.from !== m.to);
  return { past, months, moves, axes: axes.map(([label]) => label) };
}
const when = (p) => `${p.season}季${p.month === null ? '末' : ` ${p.month}月`}（${p.age}歳）`;

export function SuccessGrowth({ state }) {
  const [axis, setAxis] = useState(null), [picked, setPicked] = useState(null);
  const { past, months, moves, axes } = growthSeries(state, axis), points = [...past, ...months];
  const title = axis === null ? '総合力' : axes[axis];
  const tabs = html`<div class="sx-growth-tabs" role="group" aria-label="グラフの項目">${[null, ...axes.keys()].map((i) => html`
    <button key=${i ?? 'all'} aria-pressed=${axis === i} onClick=${() => { setAxis(i); setPicked(null); }}>${i === null ? '総合力' : axes[i]}</button>`)}</div>`;
  if (!points.length) return html`<div class="sx-growth"><h3>成長グラフ</h3>${tabs}<p class="muted">記録はまだありません。週を進めると月ごとに記録します。</p></div>`;
  const x0 = points[0].x, x1 = Math.max(points.at(-1).x, x0 + 11);
  const lo = Math.floor(Math.min(...points.map((p) => p.v)) - 0.5), hi = Math.max(lo + 2, Math.ceil(Math.max(...points.map((p) => p.v)) + 0.5));
  const sel = points[picked ?? points.length - 1] ?? points.at(-1);
  const ySteps = [lo, (lo + hi) / 2, hi];
  const seasons = [];
  for (let s = Math.floor(x0 / 12) + 1; (s - 1) * 12 <= x1; s++) seasons.push(s);
  const every = Math.ceil(seasons.length / 8);
  const shown = moves.map((m) => ({ ...m, x: (m.season - 1) * 12 - 0.5 })).filter((m) => m.x >= x0 - 3 && m.x <= x1);
  return html`<div class="sx-growth"><h3>成長グラフ</h3>${tabs}
    <p class="sx-growth-value" aria-live="polite">${when(sel)} ${title} <b>${sel.v.toFixed(1)}</b></p>
    <${GrowthChart} viewBox=${[W,H,L,R,T,B]} series=${[
      {name:title, points:past.map(p=>({...p,pointClass:'past'})), segments:[], showPoints:true},
      {name:title, points:months.map(p=>({...p,pointClass:'month'})), segments:connectedSegments(months,(a,b)=>b.x-a.x===1), lineClass:'line', showPoints:true}
    ]} markers=${shown.map(m=>({x:Math.max(x0,m.x),label:'移籍'}))} xDomain=${[x0,x1]} yDomain=${[lo,hi]} ticks=${ySteps} xTicks=${seasons.filter((s,i)=>i%every===0&&(s-1)*12>=x0).map(s=>({x:(s-1)*12,label:`${s}季`}))} label=${`${title}の推移`} selectable=${true} selected=${sel} onSelect=${p=>setPicked(points.findIndex(q=>q.x===p.x&&q.v===p.v))} formatY=${v=>v}/>
    <p class="muted">グラフをタップすると値が出ます。${past.length ? '白抜きは季末の総合力（月の記録が無い季）。' : ''}${axis !== null && state.history.length ? 'まとまりは、月の記録がある期間だけです。' : ''}</p>
    ${shown.length ? html`<p class="muted">移籍：${shown.map((m) => `${m.season}季から ${m.to}`).join('、')}</p>` : null}
  </div>`;
}
