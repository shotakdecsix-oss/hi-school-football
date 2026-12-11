// B92 N6 7回目〜: 県データの強さ（power）を「全参加校」＋「ベスト8以上の5年間の成績」から決める（SHO 2026-12-11）。
// ゲームの結果は変えない（県データを作るときに使う道具。engine/・sim/ からは読まない）。
//   1大会の点: 優勝4・準優勝3・ベスト4 2・ベスト8 1・ベスト8外 0、全国出場 +1。
//   年度の重み: R7 1.0・R6 0.8・R5 0.6・R4 0.4・R3 0.2（選手権・総体とも）。
//   power = 6.6 + 0.1 × 合計点（小数1桁、上限 9.8）。
//   ベスト8以上の csv に無い学校: 6.5〜4.5 を等間隔（私立が先、同じ区分は全参加校の csv の順）。
//   cls: 上位から ◎2・○6・△7、残り '-'（既存の秋田・山形・富山と同じ数）。
// 使い方: node tools/prefPower.js 全参加校.csv ベスト8以上.csv [地域名] → SCHOOLS の行と点数の内訳を出す。
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const RESULT_PTS = {'優勝': 4, '準優勝': 3, 'ベスト4': 2, 'ベスト8': 1, 'ベスト8外': 0, '': 0};
export const YEAR_W = {R7: 1.0, R6: 0.8, R5: 0.6, R4: 0.4, R3: 0.2};
export const BASE = 6.6, PER_PT = 0.1, CAP = 9.8, LOW_TOP = 6.5, LOW_BOTTOM = 4.5;
export const CLS = [['◎', 2], ['○', 6], ['△', 7]];
// SHO の決定で除く学校（高専・特別支援学校）。
export const EXCLUDE = /高等専門学校|高専|養護学校|特別支援学校/;
const GENERIC = new Set(['工業', '商業', '農業', '水産', '高校', '大学附属', '']); // 県名を外すと意味が無くなる名前
// SHO の決定で表示名を変える学校（正式名 → 表示名。N6 11回目 2026-12-11）
export const RENAME = {'神村学園高等部': '神村学園', '志學館高等部': '志學館'};

const r1 = x => Math.round(x * 10) / 10;

// csv（引用符の中のカンマ・改行に対応）
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(x => x.trim() !== ''));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

// 正式名 → ゲームの表記（「〇〇県立」「高等学校」を外す。外すと工業などだけになる名前は県立を残す）
// 北海道の道立は正式名が「北海道〇〇高等学校」なので、公立だけ頭の「北海道」を外す（N6 11回目）。
export function shortName(full, kind) {
  if (RENAME[full]) return RENAME[full];
  const noHs = full.replace(/高等学校/g, '').trim();
  const d = kind === 'public' && noHs.match(/^北海道(.+)$/);
  if (d && !GENERIC.has(d[1])) return d[1];
  const m = noHs.match(/^(.{2,3}[都道府県])立(.*)$/);
  if (!m) return noHs;
  return GENERIC.has(m[2]) ? noHs : m[2];
}

// ベスト8以上の1校の合計点と内訳
export function scoreRow(row) {
  let total = 0; const parts = [];
  for (const [y, w] of Object.entries(YEAR_W)) for (const cup of ['選手権', '総体']) {
    const res = row[`${y}_${cup}_県予選成績`] ?? '', nat = row[`${y}_${cup}_全国出場`] ?? '';
    if (!(res in RESULT_PTS)) throw new Error(`${row['校名']}: ${y} ${cup} の成績「${res}」が読めない`);
    if (!['あり', 'なし', ''].includes(nat)) throw new Error(`${row['校名']}: ${y} ${cup} の全国出場「${nat}」が読めない`);
    const p = RESULT_PTS[res] + (nat === 'あり' ? 1 : 0);
    if (p) { total += w * p; parts.push(`${y}${cup}${res}${nat === 'あり' ? '+全国' : ''}`); }
  }
  return {total: r1(total), parts};
}

export const powerOf = total => Math.min(CAP, r1(BASE + PER_PT * total));

export function lowBand(n) {
  if (n <= 0) return [];
  if (n === 1) return [LOW_TOP];
  return Array.from({length: n}, (_, i) => r1(LOW_TOP - (LOW_TOP - LOW_BOTTOM) * i / (n - 1)));
}

// all: 全参加校の行（校名・所在地・公私）、best: ベスト8以上の行。area: 地域の列に入れる名前。
// 返り値 rows: [校名, 地域, 公私, power, cls]（power の高い順）。excluded・unmatched は報告用。
export function buildSchools(all, best, {area} = {}) {
  const excluded = all.filter(r => EXCLUDE.test(r['校名'])).map(r => r['校名']);
  const list = all.filter(r => !EXCLUDE.test(r['校名']));
  const names = new Set(list.map(r => r['校名']));
  if (names.size !== list.length) throw new Error('全参加校の校名が重複');
  const scored = new Map();
  for (const b of best) if (names.has(b['校名'])) scored.set(b['校名'], scoreRow(b));
  const unmatched = best.map(b => b['校名']).filter(n => !names.has(n) && !EXCLUDE.test(n));
  for (const r of list) if (!['public', 'private'].includes(r['公私'])) throw new Error(`${r['校名']}: 公私「${r['公私']}」`);
  const top = list.filter(r => scored.has(r['校名'])).map((r, i) => ({r, i, ...scored.get(r['校名'])}))
    .sort((a, b) => b.total - a.total || a.i - b.i).map(x => ({r: x.r, power: powerOf(x.total), total: x.total, parts: x.parts}));
  const rest = list.filter(r => !scored.has(r['校名'])).map((r, i) => ({r, i}))
    .sort((a, b) => (a.r['公私'] === 'private' ? 0 : 1) - (b.r['公私'] === 'private' ? 0 : 1) || a.i - b.i);
  const band = lowBand(rest.length);
  const ordered = [...top, ...rest.map((x, k) => ({r: x.r, power: band[k], total: null, parts: []}))];
  const clsAt = k => { let n = 0; for (const [c, m] of CLS) { n += m; if (k < n) return c; } return '-'; };
  const rows = ordered.map((x, k) => [shortName(x.r['校名'], x.r['公私']), area ?? x.r['所在地'], x.r['公私'], x.power, clsAt(k)]);
  const short = new Set(rows.map(r => r[0]));
  if (short.size !== rows.length) throw new Error('短い校名が重複');
  return {rows, detail: ordered.map((x, k) => ({name: rows[k][0], full: x.r['校名'], total: x.total, parts: x.parts})), excluded, unmatched};
}

// 分布の要約（既存県との比較用）
export function summarize(powers) {
  const p = [...powers].sort((a, b) => b - a), at = k => p[Math.min(p.length - 1, k)];
  return {n: p.length, top3: p.slice(0, 3), no8: at(7), no16: at(15), min: p.at(-1),
    ge8: p.filter(x => x >= 8).length, ge7: p.filter(x => x >= 7).length};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [allPath, bestPath, area] = process.argv.slice(2);
  if (!allPath || !bestPath) { console.error('node tools/prefPower.js 全参加校.csv ベスト8以上.csv [地域名]'); process.exit(1); }
  const res = buildSchools(parseCsv(readFileSync(allPath, 'utf8')), parseCsv(readFileSync(bestPath, 'utf8')), {area});
  for (const r of res.rows) console.log(`  ${JSON.stringify(r).replace(/"/g, "'").replace(/,/g, ', ')},`);
  console.log('// 点数', res.detail.filter(d => d.total !== null).map(d => `${d.name}=${d.total}`).join(' '));
  console.log('// 除外', res.excluded.join('・') || 'なし', '／ベスト8以上にあって全参加校に無い', res.unmatched.join('・') || 'なし');
  console.log('// 分布', JSON.stringify(summarize(res.rows.map(r => r[3]))));
}
