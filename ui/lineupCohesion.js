import {html} from './vendor/preact-htm.js';
import {pairKey} from '../sim/cohesion.js';

const NEARBY = 30 / 105;
const DEPTH_BANDS = [.30, .41, .55, .65];
const MIN_SIDE_GAP = 25;

// 近い枠を優先し、同じ線を二重に描かない。距離は配置の縦横をピッチの比率でそろえる。
export function lineupLinks(formation, ids, links, selected) {
  const values = new Map(links.map(([a, b, value]) => [pairKey(a, b), value]));
  const pairs = [];
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    if (!ids[a] || !ids[b]) continue;
    const [x, y] = formation[a], [u, v] = formation[b];
    pairs.push({a, b, value: values.get(pairKey(ids[a], ids[b])) ?? 0, distance: Math.hypot(x - u, (y - v) * 34 / 105)});
  }
  if (ids[selected]) return pairs.filter(p => p.a === selected || p.b === selected);
  const degree = Array(ids.length).fill(0);
  return pairs.sort((a, b) => a.distance - b.distance).filter(({a, b, distance}) => {
    if (distance > NEARBY || degree[a] >= 3 || degree[b] >= 3) return false;
    degree[a]++;
    degree[b]++;
    return true;
  });
}

// 枠と線で座標を共有する。奥行きが近い枠は同じ列に置き、横に密集する枠の間隔を広げる。
export function lineupPoints(formation) {
  const columns = Array.from({length: DEPTH_BANDS.length + 2}, () => []);
  formation.forEach(([depth, side], i) => {
    const column = i === 0 ? 0 : 1 + DEPTH_BANDS.filter(boundary => depth >= boundary).length;
    columns[column].push({i, side});
  });
  const occupied = columns.filter(column => column.length), points = [];
  occupied.forEach((column, col) => {
    let earliest = 0;
    column.sort((a, b) => a.side - b.side).forEach(({i, side}, row) => {
      const y = Math.max(earliest, Math.min(100 - MIN_SIDE_GAP * (column.length - row - 1), 50 + 55 * side));
      points[i] = [100 * col / (occupied.length - 1), y];
      earliest = y + MIN_SIDE_GAP;
    });
  });
  return points;
}

const LEVELS = ['未連携', '1〜32%', '33〜66%', '67〜100%'];
const linkLevel = value => value >= .67 ? 3 : value >= .33 ? 2 : value > 0 ? 1 : 0;
export function LinkLegend() {
  return html`<div class="lineup-link-legend" aria-label="連携線の凡例"><span>連携</span>${LEVELS.map((label, i) =>
    html`<span><svg viewBox="0 0 22 8" aria-hidden="true"><line class=${`lineup-link level-${i}`} x1="1" y1="4" x2="21" y2="4"/></svg>${label}</span>`)}</div>`;
}
export function LineupLines({points, links}) {
  return html`<svg class="lineup-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links.map(({a, b, value}) => {
    const [x1, y1] = points[a], [x2, y2] = points[b];
    return html`<line key=${`${a}:${b}`} class=${`lineup-link level-${linkLevel(value)}`} data-slots=${`${a}:${b}`} data-value=${value}
      x1=${x1} y1=${y1} x2=${x2} y2=${y2} vector-effect="non-scaling-stroke"/>`;
  })}</svg>`;
}

export function FamiliarityMeter({value}) {
  const percent = Math.round(value * 100);
  return html`<span class="pin-familiarity"><span>理解</span><meter min="0" max="1" value=${value} aria-label="戦術理解度"></meter><span>${percent}%</span></span>`;
}
