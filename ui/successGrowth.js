// 自選手の成長グラフ（B94）。総合力と能力のまとまり（8軸）を切り替える折れ線。外部のグラフ用ライブラリは使わない。
// 実線と丸 = 月の記録。点線と白抜き = 月の記録が無い季の、季末の総合力（history の値。まとまりは記録が無いので出さない）。
import { html, useState } from './vendor/preact-htm.js';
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

export function GrowthChart({ state }) {
  const [axis, setAxis] = useState(null), [picked, setPicked] = useState(null);
  const { past, months, moves, axes } = growthSeries(state, axis), points = [...past, ...months];
  const title = axis === null ? '総合力' : axes[axis];
  const tabs = html`<div class="sx-growth-tabs" role="group" aria-label="グラフの項目">${[null, ...axes.keys()].map((i) => html`
    <button key=${i ?? 'all'} aria-pressed=${axis === i} onClick=${() => { setAxis(i); setPicked(null); }}>${i === null ? '総合力' : axes[i]}</button>`)}</div>`;
  if (!points.length) return html`<div class="sx-growth"><h3>成長グラフ</h3>${tabs}<p class="muted">記録はまだありません。週を進めると月ごとに記録します。</p></div>`;
  const x0 = points[0].x, x1 = Math.max(points.at(-1).x, x0 + 11);
  const lo = Math.floor(Math.min(...points.map((p) => p.v)) - 0.5), hi = Math.max(lo + 2, Math.ceil(Math.max(...points.map((p) => p.v)) + 0.5));
  const px = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), py = (v) => H - B - (v - lo) / (hi - lo) * (H - T - B);
  const path = (list) => list.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.v).toFixed(1)}`).join(' ');
  const sel = points[picked ?? points.length - 1] ?? points.at(-1);
  // タップした位置に一番近い点を選ぶ
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(px(p.x) - x) < Math.abs(px(points[best].x) - x)) best = i; });
    setPicked(best);
  };
  const ySteps = [lo, (lo + hi) / 2, hi];
  const seasons = [];
  for (let s = Math.floor(x0 / 12) + 1; (s - 1) * 12 <= x1; s++) seasons.push(s);
  const every = Math.ceil(seasons.length / 8);
  const shown = moves.map((m) => ({ ...m, x: (m.season - 1) * 12 - 0.5 })).filter((m) => m.x >= x0 - 3 && m.x <= x1);
  return html`<div class="sx-growth"><h3>成長グラフ</h3>${tabs}
    <p class="sx-growth-value" aria-live="polite">${when(sel)} ${title} <b>${sel.v.toFixed(1)}</b></p>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${title}の推移`} onClick=${pick}>
      ${ySteps.map((v) => html`<line class="grid" x1=${L} x2=${W - R} y1=${py(v)} y2=${py(v)}/><text x=${L - 6} y=${py(v) + 4} text-anchor="end">${v}</text>`)}
      ${seasons.filter((s, i) => i % every === 0 && (s - 1) * 12 >= x0).map((s) => html`<text x=${px((s - 1) * 12)} y=${H - 8} text-anchor="middle">${s}季</text>`)}
      ${shown.map((m) => { const x = px(Math.max(x0, m.x)); return html`<line class="move" x1=${x} x2=${x} y1=${T} y2=${H - B}/><text class="move" x=${x} y=${T - 5} text-anchor="middle">移籍</text>`; })}
      ${past.length ? html`<path class="past" d=${path(months.length ? [...past, months[0]] : past)}/>` : null}
      ${months.length ? html`<path class="line" d=${path(months)}/>` : null}
      ${points.map((p) => html`<circle class=${p.month === null ? 'past' : 'month'} cx=${px(p.x)} cy=${py(p.v)} r="3"/>`)}
      <circle class="picked" cx=${px(sel.x)} cy=${py(sel.v)} r="6"/>
    </svg>
    <p class="muted">グラフをタップすると値が出ます。${past.length ? '点線と白抜きは季末の総合力（月の記録が無い季）。' : ''}${axis !== null && state.history.length ? 'まとまりは、月の記録がある期間だけです。' : ''}</p>
    ${shown.length ? html`<p class="muted">移籍：${shown.map((m) => `${m.season}季から ${m.to}`).join('、')}</p>` : null}
  </div>`;
}
