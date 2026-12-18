// B23 対戦国の実在メンバー 段1（設計 docs/design/B23_対戦国の実在メンバー.md §2・§3）。手元で実行する変換（ビルドではない）。
//   node sim/tools/nationSquads.mjs          … data/nationSquads.js と data/nationSquadNames.js を書き出す
//   node sim/tools/nationSquads.mjs --check  … 書かずに、いまのファイルと同じ出力になるか確かめる
// 元: docs/research/B23_対戦国/ の CSV・メモ・clubs.csv。能力値は使わない（選手ごとの差 d と適性・身長・年齢・利き足だけ）。
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { NATIONS } from '../../data/nations.js';
import { NAME_OVERRIDES, ALT_OVERRIDES } from './nationSquadsOverrides.mjs';

const root = new URL('../../', import.meta.url), SRC = new URL('docs/research/B23_対戦国/', root);
export const NAME_MAX = 8, SQUAD_SIZE = 26;
const POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'FW'];
const FOOT = { 右: 'right', 左: 'left', 両: 'both' };
const DEG = { 主力: 2, 準主力: -4, 控え: -9 };

function parseCsv(text) { // 引用符・改行入りのセルに対応した最小の CSV
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0]);
}
const readCsv = (name) => { const [head, ...body] = parseCsv(readFileSync(new URL(name, SRC), 'utf8')); return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))); };
const files = (re) => readdirSync(SRC).filter((f) => re.test(f)).sort();

// 位置の語 → 10ポジション。「左/右」の付いた語は片側、付かないサイド系は両側（主＋併記）。
function roleToPos(word) {
  const w = word.trim(), side = w[0] === '左' ? 'L' : w[0] === '右' ? 'R' : '', base = side ? w.slice(1) : w;
  switch (base) {
    case 'GK': return ['GK'];
    case 'CB': case 'DF': return ['CB'];
    case 'SB': case 'WB': return side === 'L' ? ['LB'] : side === 'R' ? ['RB'] : ['LB', 'RB'];
    case 'ボランチ': return ['DM'];
    case 'CM': case 'MF': return side ? [side === 'L' ? 'LW' : 'RW'] : ['CM'];
    case '攻撃的MF': case 'トップ下': return ['AM'];
    case 'SH': case 'WG': return side === 'L' ? ['LW'] : side === 'R' ? ['RW'] : ['LW', 'RW'];
    case 'CF': case 'FW': return ['FW'];
    default: return null;
  }
}
const fallbackPos = { GK: 'GK', DF: 'CB', MF: 'CM', FW: 'FW' };

export function build() {
  const errors = [], report = { unknownClubs: new Set(), noId: [], holes: [], dupNames: [], noClub: [], detail: {}, counts: {} };
  const idOf = Object.fromEntries(NATIONS.map((n) => [n.name, n.id]));
  const tier = new Map(readCsv('clubs.csv').map((r) => [r.クラブ, r.段 === '' ? null : Number(r.段)]));
  const footOf = new Map();
  for (const f of files(/^B23_利き足_\d+\.csv$/)) for (const r of readCsv(f)) footOf.set(`${r.国}|${r.背番号}`, FOOT[r.利き足] ?? '');
  // 国ごとの本番の試合数: 18列の CSV は備考「本番は N試合中」の最頻値、12列の CSV はメモの「- 国: N試合」
  const games = new Map(), memo = files(/^B23_対戦国_残り_メモ(_2)?\.md$/).map((f) => readFileSync(new URL(f, SRC), 'utf8')).join('\n');
  for (const m of memo.matchAll(/^- ([^:：\n]+): (\d+)試合/gm)) games.set(m[1], Number(m[2]));
  const rowsBy = new Map();
  for (const f of files(/^B23_対戦国_.*\.csv$/)) {
    const rows = readCsv(f);
    for (const col of ['国', '背番号', '選手名', 'ポジション', '所属クラブ', '主力度']) if (!(col in (rows[0] ?? {}))) errors.push(`${f}: 列「${col}」が無い`);
    for (const r of rows) { if (!rowsBy.has(r.国)) rowsBy.set(r.国, []); rowsBy.get(r.国).push({ ...r, file: f }); }
  }
  const tally = new Map();
  for (const [c, rows] of rowsBy) for (const r of rows) { const m = /本番は(\d+)試合中/.exec(r.備考 ?? ''); if (m) { const t = tally.get(c) ?? new Map(); t.set(+m[1], (t.get(+m[1]) ?? 0) + 1); tally.set(c, t); } }
  for (const [c, t] of tally) if (!games.has(c)) games.set(c, [...t].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]);

  const squads = {}, names = {};
  for (const n of NATIONS) {
    const jp = n.name, rows = rowsBy.get(jp);
    if (!rows) continue;
    const id = n.id, g = games.get(jp);
    if (!g) { errors.push(`${jp}: 本番の試合数が分からない`); continue; }
    const used = new Set(), list = [], nm = {};
    for (const r of rows) {
      const no = Number(r.背番号), tag = `${jp} ${r.背番号}番`;
      if (!Number.isInteger(no) || no < 1) { errors.push(`${tag}: 背番号が不正`); continue; }
      if (used.has(no)) { errors.push(`${tag}: 背番号が重複`); continue; }
      used.add(no);
      const age = Number(r.年齢 || r.大会開始時の年齢), h = r.身長 === '' ? 0 : Number(r.身長), caps = Number(r.代表出場数 || r['代表出場数（大会前）'] || 0), starts = r.本番先発数 === '' ? null : Number(r.本番先発数);
      if (!(age > 0) || Number.isNaN(h) || Number.isNaN(caps)) errors.push(`${tag}: 年齢・身長・出場数が数値でない`);
      if (!(r.主力度 in DEG)) errors.push(`${tag}: 主力度「${r.主力度}」が不明`);
      // 主ポジ・併記
      const words = (r.主な役割 ?? '').split('・').filter(Boolean), pos = [];
      for (const w of words) { const p = roleToPos(w); if (!p) errors.push(`${tag}: 役割「${w}」が読めない`); else for (const x of p) if (!pos.includes(x)) pos.push(x); }
      if (!pos.length) { const p = fallbackPos[r.ポジション]; if (!p) errors.push(`${tag}: ポジション「${r.ポジション}」が読めない`); else pos.push(p); }
      let [main, ...alt] = pos;
      alt = [...new Set([...alt, ...(ALT_OVERRIDES[`${jp}|${no}`] ?? [])])].filter((x) => x !== main);
      // d
      let d = DEG[r.主力度] ?? 0;
      if (starts !== null) { const rate = starts / g; if (r.主力度 === '主力' && rate < 1 / 3) d -= 2; if (r.主力度 !== '主力' && rate >= 0.6) d += 3; }
      d += Math.min(3, Math.floor(caps / 25));
      const t = tier.get(r.所属クラブ);
      if (r.所属クラブ === '') report.noClub.push(tag);
      else if (t === undefined) errors.push(`${tag}: クラブ「${r.所属クラブ}」が clubs.csv に無い`);
      else if (t === null) report.unknownClubs.add(r.所属クラブ);
      else d += t;
      const foot = footOf.get(`${jp}|${r.背番号}`) || FOOT[r.利き足] || '';
      list.push([no, main, alt, h, foot, age, d, r.ポジション]); (report.detail[jp] ??= {})[no] = r.選手名;
      // 名札
      const surname = r.選手名.split('・').pop().trim(), key = `${jp}|${no}`;
      nm[no] = NAME_OVERRIDES[key] ?? surname;
      if ([...nm[no]].length > NAME_MAX) errors.push(`${tag}: 名札「${nm[no]}」が${NAME_MAX}文字を超える（${r.選手名}）→ NAME_OVERRIDES に足す`);
    }
    if (list.length !== SQUAD_SIZE) errors.push(`${jp}: ${list.length}人（${SQUAD_SIZE}人でない）`);
    if (list.filter((p) => p[7] === 'GK').length < 3) errors.push(`${jp}: GK が3人未満`);
    const seen = new Map();
    for (const [no, , , , , , , ] of list) { const s = nm[no]; seen.set(s, [...(seen.get(s) ?? []), no]); }
    for (const [s, nos] of seen) if (nos.length > 1) { report.dupNames.push(`${jp} ${nos.join('・')}番「${s}」`); errors.push(`${jp}: 名札「${s}」が${nos.join('・')}番で同じ → NAME_OVERRIDES に足す`); }
    for (const p of POS) if (!list.some((x) => x[1] === p || x[2].includes(p))) report.holes.push(`${jp}: ${p}`);
    list.sort((a, b) => a[0] - b[0]);
    squads[id] = list.map((x) => x.slice(0, 7)); names[id] = nm; report.counts[jp] = list.length;
  }
  for (const c of rowsBy.keys()) if (!idOf[c]) report.noId.push(c);
  const fmtSquad = (v) => `[${v[0]},'${v[1]}',[${v[2].map((x) => `'${x}'`).join(',')}],${v[3]},'${v[4]}',${v[5]},${v[6]}]`;
  report.squads = squads;
  const squadJs = `// 自動生成（node sim/tools/nationSquads.mjs）。手で編集しない。元: docs/research/B23_対戦国/（設計 docs/design/B23_対戦国の実在メンバー.md）。
// 国id → [背番号, 主ポジ, 併記[], 身長(0=不明), 利き足('right'|'left'|'both'|''), 年齢, d]。名前もクラブ名も入れない。
// d = 先発級の目標値からの差（主力度・本番の先発率・代表出場数・所属クラブの段）。能力の形は今の生成（opponent.js が組み立てる）。
export const NATION_SQUADS = {\n${Object.entries(squads).map(([id, l]) => `  ${id}: [\n${l.map((v) => `    ${fmtSquad(v)},`).join('\n')}\n  ],`).join('\n')}\n};\n`;
  const namesJs = `// 自動生成（node sim/tools/nationSquads.mjs）。手で編集しない。実名はこのファイルだけ（公開前は B39 で中身を空にし、docs/research/B23_対戦国/ を消す）。
// REAL_NAMES = false で、能力はそのまま名前だけ架空名に切り替える。国id → {背番号: 名札（8文字まで）}。
export const REAL_NAMES = true;
export const NATION_SQUAD_NAMES = {\n${Object.entries(names).map(([id, m]) => `  ${id}: {${Object.entries(m).map(([no, s]) => `${no}:${JSON.stringify(s)}`).join(',')}},`).join('\n')}\n};\n`;
  return { squadJs, namesJs, errors, report };
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) {
  const { squadJs, namesJs, errors, report } = build();
  const ids = Object.keys(report.counts).length;
  console.log(`国 ${ids}か国: ${Object.entries(report.counts).map(([k, v]) => `${k}${v}`).join(' ')}`);
  console.log(`国id が合わない（出力しない）: ${report.noId.join('、') || 'なし'}`);
  console.log(`段が不明なクラブ ${report.unknownClubs.size}件: ${[...report.unknownClubs].sort().join('｜')}`);
  console.log(`所属クラブが空（d に足さない）: ${report.noClub.join('、') || 'なし'}`);
  console.log(`適性の穴: ${report.holes.join('、') || 'なし'}`);
  if (errors.length) { console.error(`止める（${errors.length}件）:\n${errors.join('\n')}`); process.exit(1); }
  const out = [['data/nationSquads.js', squadJs], ['data/nationSquadNames.js', namesJs]];
  if (process.argv.includes('--check')) {
    for (const [p, s] of out) if (!existsSync(new URL(p, root)) || readFileSync(new URL(p, root), 'utf8') !== s) { console.error(`古い: ${p}（node sim/tools/nationSquads.mjs を実行）`); process.exit(1); }
    console.log('OK 出力は最新');
  } else { for (const [p, s] of out) writeFileSync(new URL(p, root), s); console.log('書き出し: data/nationSquads.js data/nationSquadNames.js'); }
}
