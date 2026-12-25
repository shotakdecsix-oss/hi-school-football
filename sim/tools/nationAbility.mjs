// B23 対戦国の能力値 段1（取り込みと変換のみ。設計 docs/design/B23_対戦国の実在メンバー.md の §3・§4。§2 の d の式は使わない）。
// 手元で実行する変換（ビルドではない）。
//   node sim/tools/nationAbility.mjs          … data/nationSquads.js と data/nationSquadNames.js を書き出す
//   node sim/tools/nationAbility.mjs --check  … 書かずに、いまのファイルと同じ出力になるか確かめる
// 元: docs/research/B23_対戦国/B23_対戦国能力_*.csv（適性10列・能力32列は20点制。×10 して整数＝内部値 10〜200）。
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { NATIONS } from '../../data/nations.js';
import { AB, NAB } from '../../engine/abil.js';
import { NAME_OVERRIDES } from './nationAbilityOverrides.mjs';

const root = new URL('../../', import.meta.url), SRC = new URL('docs/research/B23_対戦国/', root);
export const NAME_MAX = 8, FOOT = { 右: 'right', 左: 'left', 両: 'both' }, TIER = { 主力: 2, 準主力: 1, 控え: 0 };
export const POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'FW'];
// CSV の能力32列 → engine/abil.js の AB のキー。この並びが AB の並び（0〜31）と一致しなければ止める。
export const ABILITY_COLUMNS = [['パス', 'PAS'], ['ロング', 'LNG'], ['トラップ', 'TRP'], ['ドリ', 'DRI'], ['シュ', 'SHT'], ['クロス', 'CRS'], ['ヘッド', 'HED'], ['タックル', 'TCK'], ['マーク', 'MRK'], ['セット', 'SET'],
  ['判断', 'DEC'], ['視野', 'VIS'], ['オフザ', 'OFF'], ['ポジ取', 'POS'], ['予測', 'ANT'], ['冷静', 'CMP'], ['集中', 'CON'], ['運動量', 'WRK'], ['闘争心', 'AGG'], ['統率', 'LDR'],
  ['速度', 'SPD'], ['加速', 'ACC'], ['敏捷', 'AGI'], ['スタミナ', 'STM'], ['筋力', 'STR'], ['跳躍', 'JMP'], ['バランス', 'BAL'], ['反応', 'GKR'], ['キャッチ', 'GKC'], ['1対1', 'GK1'], ['ハイ球', 'GKH'], ['配球', 'GKD']];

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
const readCsv = (name) => { const [head, ...body] = parseCsv(readFileSync(new URL(name, SRC), 'utf8')); return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) }; };
const files = () => readdirSync(SRC).filter((f) => /^B23_対戦国能力_(?!検算).*\.csv$/.test(f)).sort();

export function build() {
  const errors = [], report = { counts: {}, noValue: [], nameOverridesUsed: 0, strength: {} };
  const checkOrder = ABILITY_COLUMNS.every(([, k], i) => AB[k] === i) && ABILITY_COLUMNS.length === NAB;
  if (!checkOrder) errors.push('能力32列の並びが engine/abil.js の AB の並びと合わない');
  const idOf = Object.fromEntries(NATIONS.map((n) => [n.name, n.id])), rowsBy = new Map();
  for (const f of files()) {
    const { head, rows } = readCsv(f);
    for (const col of ['国', '背番号', '選手名', '主ポジ', '利き足', '身長', '主力度', '先発11', ...POS, ...ABILITY_COLUMNS.map(([c]) => c)]) if (!head.includes(col)) errors.push(`${f}: 列「${col}」が無い`);
    for (const r of rows) { if (!rowsBy.has(r.国)) rowsBy.set(r.国, []); rowsBy.get(r.国).push(r); }
  }
  const squads = {}, names = {}, used = new Set();
  for (const n of NATIONS) {
    const rows = rowsBy.get(n.name);
    if (!rows) { if (n.id !== 'jpn') report.noValue.push(n.name); continue; }
    const nos = new Set(), list = [], nm = {};
    for (const r of rows) {
      const no = Number(r.背番号), tag = `${n.name} ${r.背番号}番`;
      if (!Number.isInteger(no) || no < 1) { errors.push(`${tag}: 背番号が不正`); continue; }
      if (nos.has(no)) { errors.push(`${tag}: 背番号が重複`); continue; }
      nos.add(no);
      if (!POS.includes(r.主ポジ)) errors.push(`${tag}: 主ポジ「${r.主ポジ}」が不正`);
      if (!(r.主力度 in TIER)) errors.push(`${tag}: 主力度「${r.主力度}」が不明`);
      const apt = POS.map((p) => Number(r[p])), ab = ABILITY_COLUMNS.map(([c]) => Number(r[c]));
      if (apt.some((v) => !Number.isInteger(v) || v < 0 || v > 20)) errors.push(`${tag}: 適性が 0〜20 の整数でない`);
      if (ab.some((v) => !(v >= 1 && v <= 20))) errors.push(`${tag}: 能力が 1.0〜20.0 の外`);
      const h = r.身長 === '' ? 0 : Number(r.身長);
      if (Number.isNaN(h)) errors.push(`${tag}: 身長が数値でない`);
      list.push({ no, tag, main: r.主ポジ, apt, ab: ab.map((v) => Math.round(v * 10)), h, foot: FOOT[r.利き足] ?? '', tier: TIER[r.主力度], xi: r.先発11 === '○' ? 1 : 0, full: r.選手名 });
      const key = `${n.name}|${no}`, surname = r.選手名.split('・').pop().trim();
      if (NAME_OVERRIDES[key]) { nm[no] = NAME_OVERRIDES[key]; used.add(key); report.nameOverridesUsed++; } else nm[no] = surname;
      nm[no] = nm[no].replace(/[（）()]/g, '').replace(/[.＝]/g, '・'); // 名札はカタカナと・だけ（sim/test/ntNames.js）
      if ([...nm[no]].length > NAME_MAX) errors.push(`${tag}: 名札「${nm[no]}」が${NAME_MAX}文字を超える（${r.選手名}）→ NAME_OVERRIDES に足す`);
    }
    if (list.filter((p) => p.main === 'GK').length < 3) errors.push(`${n.name}: GK が3人未満`);
    if (list.filter((p) => p.xi).length !== 11) errors.push(`${n.name}: 先発11が${list.filter((p) => p.xi).length}人`);
    const seen = new Map();
    for (const p of list) seen.set(nm[p.no], [...(seen.get(nm[p.no]) ?? []), p.no]);
    for (const [s, ns] of seen) if (ns.length > 1) errors.push(`${n.name}: 名札「${s}」が${ns.join('・')}番で同じ → NAME_OVERRIDES に足す`);
    list.sort((a, b) => a.no - b.no);
    squads[n.id] = list; names[n.id] = nm; report.counts[n.name] = list.length;
  }
  for (const c of rowsBy.keys()) if (!idOf[c]) report.noValue.push(`${c}（国idが無い）`);
  for (const k of Object.keys(NAME_OVERRIDES)) if (!used.has(k)) errors.push(`NAME_OVERRIDES「${k}」が使われていない（背番号・国名の違い）`);
  report.squads = squads;
  const fmt = (p) => `[${p.no},'${p.main}',[${p.apt}],[${p.ab}],${p.h},'${p.foot}',${p.tier},${p.xi}]`;
  const squadJs = `// 自動生成（node sim/tools/nationAbility.mjs）。手で編集しない。元: docs/research/B23_対戦国/B23_対戦国能力_*.csv（設計 docs/design/B23_対戦国の実在メンバー.md）。
// 国id → 選手の配列 [背番号, 主ポジ, 適性10（GK,CB,LB,RB,DM,CM,AM,LW,RW,FW。0〜20）, 能力32（engine/abil.js の AB の並び。内部値 10〜200）, 身長(cm。0=不明), 利き足('right'|'left'|'both'|''。エンジンへは渡さない), 主力度(2=主力 1=準主力 0=控え), 先発11(1=先発)]。
// 名前もクラブ名も入れない。年齢は無い（今の生成を使う）。
export const NATION_SQUADS = {\n${Object.entries(squads).map(([id, l]) => `  ${id}: [\n${l.map((p) => `    ${fmt(p)},`).join('\n')}\n  ],`).join('\n')}\n};\n`;
  const namesJs = `// 自動生成（node sim/tools/nationAbility.mjs）。手で編集しない。実名はこのファイルだけ（公開前は B39 で中身を空にし、docs/research/B23_対戦国/ を消す）。
// REAL_NAMES = false で、能力はそのまま名前だけ架空名に切り替える。国id → {背番号: 名札（8文字まで）}。
export const REAL_NAMES = true;
export const NATION_SQUAD_NAMES = {\n${Object.entries(names).map(([id, m]) => `  ${id}: {${Object.entries(m).map(([no, s]) => `${no}:${JSON.stringify(s)}`).join(',')}},`).join('\n')}\n};\n`;
  return { squadJs, namesJs, errors, report };
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) {
  const { squadJs, namesJs, errors, report } = build();
  console.log(`国 ${Object.keys(report.counts).length}か国: ${Object.entries(report.counts).map(([k, v]) => `${k}${v}`).join(' ')}`);
  console.log(`値が無い・国idが合わない（出力しない）: ${report.noValue.join('、') || 'なし'}`);
  console.log(`名札の上書き表: ${Object.keys(NAME_OVERRIDES).length}行（使用 ${report.nameOverridesUsed}）`);
  if (errors.length) { console.error(`止める（${errors.length}件）:\n${errors.join('\n')}`); process.exit(1); }
  const out = [['data/nationSquads.js', squadJs], ['data/nationSquadNames.js', namesJs]];
  if (process.argv.includes('--check')) {
    for (const [p, s] of out) if (!existsSync(new URL(p, root)) || readFileSync(new URL(p, root), 'utf8') !== s) { console.error(`古い: ${p}（node sim/tools/nationAbility.mjs を実行）`); process.exit(1); }
    console.log('OK 出力は最新');
  } else { for (const [p, s] of out) writeFileSync(new URL(p, root), s); console.log('書き出し: data/nationSquads.js data/nationSquadNames.js'); }
}
