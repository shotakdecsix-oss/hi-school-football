// J1〜J3 の実名名簿の取り込み（SHO 2026-12-25: 実名のまま公開 repo に入れてよい）。手元で実行する変換（ビルドではない）。
//   node sim/tools/jleague.mjs          … data/jleaguePlayers.js と data/jleagueFaces.js を書き出す
//   node sim/tools/jleague.mjs --check  … 書かずに、いまのファイルと同じ出力になるか確かめる
// 元: docs/research/J/。能力は20点制を ×10 して整数にするだけ（計算での補正はしない）。
//   J?_能力.csv・J?_生年月日.csv は必須。顔_*.csv・特性_*.csv・プロフィール_*.csv は届いた分を何本でも足せる（キーは クラブ・背番号・選手名）。
//   顔・特性の行が無い（空欄の）選手は顔の種で決まる顔・特性なし。プロフィールからは体重を使う（身長・利き足は能力の CSV と同じことを確かめる。出身地は使わない）。
//   性格_*.csv（未着）は置くだけで取り込む。列は PERS_COLUMNS の名前（1〜100）と 逆足（1〜10）。どれも無くてよく、空欄はゲームの標準値。
//   利き足は FotMob を根拠にした値もそのまま使う（SHO 2026-12-25）。空欄は埋めない。
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { PRO_DIVISIONS, PRO_TABLE } from '../../data/proClubs.js';
import { TRAITS, MAX_TRAITS } from '../../data/traits.js';
import { faceFeatures } from '../../data/faceparts.js';
import { ABILITY_COLUMNS, POS, FOOT, TIER } from './nationAbility.mjs';

const root = new URL('../../', import.meta.url), SRC = new URL('docs/research/J/', root);
export const FACE_KEYS = ['shape', 'hair', 'tone', 'skin', 'eyes', 'brow', 'nose', 'mouth', 'spacing', 'mark', 'beard'];
// 性格の列（名前の並びは sim/realRoster.js の PERS_KEYS と同じ）
export const PERS_COLUMNS = ['野心', '協調性', '地元志向', '学業', '勤勉', '勝負強さ', '安定感', '怪我しやすさ'];
const CLUB = new Map(PRO_DIVISIONS.flat().map((n) => [n.normalize('NFKC'), n]));
const TRAIT_ID = new Map(TRAITS.map((t) => [t.name, t.id]));

function parseCsv(text) {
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
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  head[0] = head[0].replace(/^\uFEFF/, '');
  return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]))) };
}
const read = (f) => parseCsv(readFileSync(new URL(f, SRC), 'utf8'));
const keyOf = (r) => `${r.クラブ.normalize('NFKC')}|${r.背番号}|${r.選手名}`;
// 後から足す名簿や移籍の記録が指す id。行の順番や能力の直しで変わらないよう、生年月日と名前だけから作る
function playerKey(born, name) {
  let h = 0x811c9dc5;
  for (const c of name.normalize('NFKC').replace(/\s/g, '')) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return `j${born}-${h.toString(36)}`;
}

export function build() {
  const errors = [], files = readdirSync(SRC);
  const extra = (prefix) => files.filter((f) => f.startsWith(prefix) && f.endsWith('.csv')).sort();
  const born = new Map();
  for (const l of ['J1', 'J2', 'J3']) for (const r of read(`${l}_生年月日.csv`).rows) born.set(keyOf(r), r.生年月日);
  const extras = (prefix, value) => {
    const map = new Map();
    for (const f of extra(prefix)) for (const r of read(f).rows) {
      const v = value(r, `${f} ${r.クラブ} ${r.背番号}`);
      if (v === null) continue;
      if (map.has(keyOf(r))) errors.push(`${f}: ${keyOf(r)} が重複`);
      map.set(keyOf(r), v);
    }
    return map;
  };
  const faces = extras('顔_', (r, tag) => {
    if (FACE_KEYS.every((k) => r[k] === '')) return null;
    const parts = Object.fromEntries(FACE_KEYS.filter((k) => r[k] !== '').map((k) => [k, Number(r[k])]));
    try { faceFeatures(0, parts); } catch (e) { errors.push(`${tag}: ${e.message}`); }
    return FACE_KEYS.map((k) => parts[k] ?? -1);
  });
  // 特性の行があって全部空欄なら「特性なし」（行が無い選手と区別して数える）
  const traits = extras('特性_', (r, tag) => {
    const list = [1, 2, 3, 4].map((i) => r[`特性${i}`]).filter(Boolean).map((n) => TRAIT_ID.get(n) ?? errors.push(`${tag}: 特性「${n}」が無い`));
    return [...new Set(list)].slice(0, MAX_TRAITS);
  });
  const profiles = extras('プロフィール_', (r) => r);
  // [性格8つ（0=空欄）, 逆足（0=空欄）]。全部空欄の行は無いのと同じ
  const personas = extras('性格_', (r, tag) => {
    const num = (col, lo, hi) => {
      if ((r[col] ?? '') === '') return 0;
      const v = Number(r[col]);
      if (!Number.isInteger(v) || v < lo || v > hi) errors.push(`${tag}: ${col} が ${lo}〜${hi} の整数でない`);
      return v;
    };
    const pers = PERS_COLUMNS.map((c) => num(c, 1, 100)), weak = num('逆足', 1, 10);
    return weak || pers.some(Boolean) ? [pers, weak] : null;
  });
  const squads = Object.fromEntries([...CLUB.values()].map((n) => [n, []])), keys = new Set(), used = new Set(), faceRows = [];
  let weights = 0;
  for (const l of ['J1', 'J2', 'J3']) {
    const { head, rows } = read(`${l}_能力.csv`);
    for (const col of ['クラブ', '背番号', '選手名', '主ポジ', '利き足', '身長', '主力度', '先発11', ...POS, ...ABILITY_COLUMNS.map(([c]) => c)]) if (!head.includes(col)) errors.push(`${l}: 列「${col}」が無い`);
    for (const r of rows) {
      const tag = `${r.クラブ} ${r.背番号} ${r.選手名}`, id = keyOf(r), club = CLUB.get(r.クラブ.normalize('NFKC'));
      if (!club) { errors.push(`${tag}: クラブが proClubs.js に無い`); continue; }
      const date = born.get(id);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) { errors.push(`${tag}: 生年月日が無い`); continue; }
      const no = r.背番号 === '' ? 0 : Number(r.背番号), ymd = Number(date.replaceAll('-', '')), key = playerKey(ymd, r.選手名);
      const apt = POS.map((p) => Number(r[p])), ab = ABILITY_COLUMNS.map(([c]) => Number(r[c])), h = Number(r.身長);
      if (keys.has(key)) errors.push(`${tag}: id が重複`);
      if (!Number.isInteger(no) || no < 0 || no > 99) errors.push(`${tag}: 背番号が不正`);
      if (!POS.includes(r.主ポジ)) errors.push(`${tag}: 主ポジが不正`);
      if (!(r.主力度 in TIER)) errors.push(`${tag}: 主力度が不明`);
      if (apt.some((v) => !Number.isInteger(v) || v < 0 || v > 20)) errors.push(`${tag}: 適性が 0〜20 の整数でない`);
      if (ab.some((v) => !(v >= 1 && v <= 20))) errors.push(`${tag}: 能力が 1.0〜20.0 の外`);
      if (!(h > 0)) errors.push(`${tag}: 身長が無い`);
      const profile = profiles.get(id), w = Number(profile?.体重 || 0);
      if (profile && profile.身長 !== '' && Number(profile.身長) !== h) errors.push(`${tag}: プロフィールの身長が能力の CSV と違う`);
      if (profile && profile.利き足 !== '' && profile.利き足 !== r.利き足) errors.push(`${tag}: プロフィールの利き足が能力の CSV と違う`);
      if (w && !(w >= 40 && w <= 130)) errors.push(`${tag}: 体重が不正`);
      if (w) weights++;
      keys.add(key); used.add(id);
      const [first, ...rest] = r.選手名.split(/\s+/);
      squads[club].push([key, no, first, rest.join(' '), ymd, r.主ポジ, apt, ab.map((v) => Math.round(v * 10)), h, FOOT[r.利き足] ?? '', TIER[r.主力度], r.先発11 === '○' ? 1 : 0, traits.get(id) ?? [], w, ...(personas.get(id) ?? [])]);
      if (faces.has(id)) faceRows.push([key, faces.get(id)]);
    }
  }
  for (const [label, map] of [['顔', faces], ['特性', traits], ['生年月日', born], ['プロフィール', profiles], ['性格', personas]]) for (const k of map.keys()) if (!used.has(k)) errors.push(`${label}: 名簿にいない ${k}`);
  for (const [club, list] of Object.entries(squads)) {
    if (list.length < 28) errors.push(`${club}: 28人未満`);
    if (list.filter((p) => p[5] === 'GK').length < 3) errors.push(`${club}: GK が3人未満`);
    if (list.filter((p) => p[11]).length !== 11) errors.push(`${club}: 先発11が11人でない`);
  }
  const total = keys.size, coverage = { total, face: faceRows.length, trait: [...traits.keys()].filter((k) => used.has(k)).length, weight: weights };
  const head = '// 自動生成（node sim/tools/jleague.mjs）。手で編集しない。元: docs/research/J/。\n';
  const playersJs = `${head}// J1〜J3 の実名名簿（公開前の置き換え対象。B39）。クラブ名 → [id, 背番号(0=空欄), 名1, 名2, 生年月日, 主ポジ, 適性10, 能力32(内部値), 身長, 利き足(''=空欄), 主力度, 先発11, 特性, 体重(0=空欄), 性格8(省略可), 逆足(省略可)]。
export const REAL_ID = '${PRO_TABLE}';
export const REAL_COVERAGE = ${JSON.stringify(coverage)};
export const REAL_SQUADS = {
${Object.entries(squads).map(([club, list]) => `${JSON.stringify(club)}: [\n${list.map((p) => `${JSON.stringify(p)},`).join('\n')}\n],`).join('\n')}
};
`;
  const facesJs = `${head}// 実名選手の顔の部品 [${FACE_KEYS.join(', ')}]（-1 は顔の種で決まる）。
const KEYS = ${JSON.stringify(FACE_KEYS)};
const FACES = new Map([
${faceRows.map((r) => `${JSON.stringify(r)},`).join('\n')}
]);
// id は 'j…'（サクセス）か 'pro:j…'（Jリーグモード）。無ければ undefined
export function jleagueFaceParts(id) {
  const row = typeof id === 'string' ? FACES.get(id.startsWith('pro:') ? id.slice(4) : id) : undefined;
  return row && Object.fromEntries(KEYS.map((k, i) => [k, row[i]]).filter(([, v]) => v >= 0));
}
`;
  return { errors, coverage, files: { 'data/jleaguePlayers.js': playersJs, 'data/jleagueFaces.js': facesJs } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { errors, coverage, files } = build();
  if (errors.length) { console.error(errors.slice(0, 40).join('\n')); console.error(`${errors.length}件`); process.exit(1); }
  let same = true;
  for (const [path, text] of Object.entries(files)) {
    const url = new URL(path, root);
    if (process.argv.includes('--check')) { if (!existsSync(url) || readFileSync(url, 'utf8') !== text) { console.error(`違う: ${path}`); same = false; } }
    else writeFileSync(url, text);
  }
  console.log(JSON.stringify(coverage));
  if (!same) process.exit(1);
}
