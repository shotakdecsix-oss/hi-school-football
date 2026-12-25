import {html} from './vendor/preact-htm.js';
import {pairKey} from '../sim/cohesion.js';

const DEPTH_BANDS = [.30, .41, .55, .65];
const MIN_SIDE_GAP = 25;

const FOUR_BACK = [[0, 2], [0, 3], [1, 2], [2, 3], [3, 4]];
const THREE_BACK = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3]];
const FIVE_BACK = [[0, 2], [0, 3], [0, 4], [1, 2], [2, 3], [3, 4], [4, 5]];

// FORMATIONS のスロット番号で、各陣形の守備・中盤・前線の隣接関係を指定する。
const NEIGHBORS = {
  '4-4-2': [...FOUR_BACK, [1, 5], [1, 6], [2, 6], [3, 7], [4, 7], [4, 8],
    [5, 6], [6, 7], [7, 8], [5, 9], [6, 9], [7, 10], [8, 10], [9, 10]],
  '4-3-3': [...FOUR_BACK, [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [4, 7],
    [5, 6], [6, 7], [5, 8], [5, 9], [7, 9], [7, 10], [8, 9], [9, 10]],
  '4-2-3-1': [...FOUR_BACK, [1, 7], [2, 5], [3, 6], [4, 9], [5, 6],
    [5, 7], [5, 8], [6, 8], [6, 9], [7, 8], [8, 9], [7, 10], [8, 10], [9, 10]],
  '3-5-2': [...THREE_BACK, [1, 5], [2, 6], [3, 7],
    [4, 5], [5, 6], [6, 7], [7, 8], [4, 9], [5, 9], [7, 10], [8, 10], [9, 10]],
  '4-4-1-1': [...FOUR_BACK, [1, 5], [1, 6], [2, 6], [3, 7], [4, 7], [4, 8],
    [5, 6], [6, 7], [7, 8], [5, 9], [6, 9], [7, 9], [8, 9], [5, 10], [8, 10], [9, 10]],
  '4-1-4-1': [...FOUR_BACK, [1, 6], [1, 7], [2, 5], [3, 5], [4, 8], [4, 9],
    [5, 7], [5, 8], [6, 7], [7, 8], [8, 9], [6, 10], [7, 10], [8, 10], [9, 10]],
  '4-3-1-2': [...FOUR_BACK, [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [4, 7],
    [5, 6], [6, 7], [5, 8], [6, 8], [7, 8], [8, 9], [8, 10], [9, 10]],
  '3-4-3': [...THREE_BACK, [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7],
    [4, 5], [5, 6], [6, 7], [4, 8], [5, 8], [5, 9], [6, 9], [6, 10], [7, 10], [8, 9], [9, 10]],
  '3-4-2-1': [...THREE_BACK, [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7],
    [4, 5], [5, 6], [6, 7], [4, 8], [5, 8], [6, 9], [7, 9], [8, 10], [9, 10]],
  '5-3-2': [...FIVE_BACK, [1, 6], [2, 6], [3, 7], [4, 8], [5, 8],
    [6, 7], [7, 8], [6, 9], [8, 10], [9, 10]],
  '5-4-1': [...FIVE_BACK, [1, 6], [1, 7], [2, 7], [3, 7], [3, 8], [4, 8], [5, 8], [5, 9],
    [6, 7], [7, 8], [8, 9], [6, 10], [7, 10], [8, 10], [9, 10]],
};

export function lineupLinks(formation, ids, links, selected) {
  const values = new Map(links.map(([a, b, value]) => [pairKey(a, b), value]));
  const pairs = ids[selected]
    ? ids.map((_, i) => [Math.min(i, selected), Math.max(i, selected)]).filter(([a, b]) => a !== b)
    : NEIGHBORS[formation];
  return pairs.filter(([a, b]) => ids[a] && ids[b])
    .map(([a, b]) => ({a, b, value: values.get(pairKey(ids[a], ids[b])) ?? 0}));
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
// 図の凡例は短い語（B116）。範囲は読み上げと title で示す。
const SHORT = ['未', '低', '中', '高'];
const linkLevel = value => value >= .67 ? 3 : value >= .33 ? 2 : value > 0 ? 1 : 0;
// 凡例の先頭の「連携」は、線をカードより手前に出す切り替え（カードの間が詰まると線が隠れる）。
export function LinkLegend({front = false, onFront}) {
  return html`<div class="lineup-link-legend" aria-label="連携線の凡例"><button type="button" class="link-front" aria-pressed=${front} title="連携線を手前に表示" aria-label="連携線を手前に表示" onClick=${onFront}>連携</button>${LEVELS.map((label, i) =>
    html`<span title=${label} aria-label=${label}><svg viewBox="0 0 22 8" aria-hidden="true"><line class=${`lineup-link level-${i}`} x1="1" y1="4" x2="21" y2="4"/></svg><span aria-hidden="true">${SHORT[i]}</span></span>`)}</div>`;
}
export function LineupLines({points, links}) {
  return html`<svg class="lineup-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${links.map(({a, b, value}) => {
    const [x1, y1] = points[a], [x2, y2] = points[b];
    return html`<line key=${`${a}:${b}`} class=${`lineup-link level-${linkLevel(value)}`} data-slots=${`${a}:${b}`} data-value=${value}
      x1=${x1} y1=${y1} x2=${x2} y2=${y2} vector-effect="non-scaling-stroke"/>`;
  })}</svg>`;
}

export function FamiliarityMeter({value,bare=false}) {
  const percent = Math.round(value * 100);
  // カードでは語と％を出さず細いバーだけ（B116）。意味は図の「？」と読み上げで示す。
  if(bare)return html`<span class="pin-familiarity bare" title=${`スタイル理解度 ${percent}%`}><meter min="0" max="1" value=${value} aria-label=${`スタイル理解度 ${percent}%`}></meter></span>`;
  return html`<span class="pin-familiarity"><span>理解</span><meter min="0" max="1" value=${value} aria-label="スタイル理解度"></meter><span>${percent}%</span></span>`;
}
