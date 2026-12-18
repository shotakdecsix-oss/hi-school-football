// 能力の表示尺度の調査（読み取りのみ。data/・engine/・sim/ の値と処理は変えない）。
// 使い方: node tools/abilityScale.mjs [survey|dist|convert|color|all] [--nat DIR] [--seeds N] [--json]
//   survey  … ui/ の 20点制の表示箇所（abilityValueClass の呼び出しと、通らない表示）
//   dist    … 変換前の分布（日本代表189・対戦国・高校・Jリーグ）
//   convert … 変換式 f の検査（単調・上限・10付近）と、変換後の分布
//   color   … 色の割合（現状／案a 代表画面だけ境目を上げる／案b 同じ境目＋特別色）
// 対戦国の能力は B23_対戦国能力_*.csv（20点制）。--nat で置き場所を指す（既定: docs/research/B23_対戦国。
//   まだ repo に無いとき（PR 637 のマージ前）は環境変数 NAT_DIR か --nat）。
// 値の単位: 内部値＝表示値の10倍。ここでは「表示値（20点制）」にそろえて数える。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const mode = args.find(a => !a.startsWith('--')) || 'all';
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const SEEDS = Number(opt('seeds', 200));
const NAT_DIR = opt('nat', process.env.NAT_DIR || path.join(ROOT, 'docs/research/B23_対戦国'));

const { AB, NAB } = await import(ROOT + '/engine/abil.js');
const { roleAbilityAverage, ownPlayers, primaryPosition } = await import(ROOT + '/sim/players.js');
const { WC_CARD_BALANCE } = await import(ROOT + '/data/japanWcCardBalance.js');

// ───────── 変換式 ─────────
// f1: SHO 案A の参考式。x≤10 そのまま、10<x≤15 は ×1.6、x>15 は ×0.4（x=20 で 20）。
export const f1 = x => x <= 10 ? x : x <= 15 ? 10 + 1.6 * (x - 10) : Math.min(20, 18 + 0.4 * (x - 15));
// f2: 控えめ版（×1.5。15 で 17.5、x=20 で 20）
export const f2 = x => x <= 10 ? x : x <= 15 ? 10 + 1.5 * (x - 10) : Math.min(20, 17.5 + 0.5 * (x - 15));
// f3: f1 の 10 の折れ目を 9〜11 の二次曲線でなだらかにした版（傾きが 1→1.6 へ連続。9 と 11 では f1 と一致。10 では x より 0.15 高い）
export const f3 = x => x <= 9 ? x : x < 11 ? 9 + (x - 9) + 0.15 * (x - 9) ** 2 : f1(x);
const F = { f1, f2, f3 };

// ───────── 小物 ─────────
const sum = a => a.reduce((s, x) => s + x, 0);
const maxOf = a => a.reduce((m, x) => x > m ? x : m, -Infinity);
const minOf = a => a.reduce((m, x) => x < m ? x : m, Infinity);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 1e-9))] : NaN; };
const fx = (x, n = 2) => Number.isFinite(x) ? x.toFixed(n) : '-';
const row = cells => '| ' + cells.join(' | ') + ' |';
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
function parseCsv(text) {
  const out = []; let cur = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { cur.push(f); f = ''; }
    else if (c === '\n') { cur.push(f.replace(/\r$/, '')); out.push(cur); cur = []; f = ''; }
    else f += c;
  }
  if (f || cur.length) { cur.push(f); out.push(cur); }
  return out.filter(r => r.length > 1);
}

// ───────── 1. 表示箇所 ─────────
// ファイルごとの「画面・何の値か・内部値/表示値」（目視で読んだ分類。呼び出し行は自動で数える）
const SCREEN = {
  'players.js': ['選手（一覧・詳細）', '個別能力／8軸の平均／総合', '内部/10（表示値）'],
  'feel.js': ['練習の体感（成長）', '個別能力 前→後', '表示値'],
  'successFeel.js': ['サクセス 成長の体感', '個別能力 前→後', '内部/10'],
  'successReport.js': ['サクセス 報告', '個別能力 前→後', '内部/10'],
  'successCamp.js': ['サクセス 合宿', '個別能力 前→後', '内部/10'],
  'successYear.js': ['サクセス 年間まとめ', '個別能力 前→後', '内部/10'],
  'campResult.js': ['高校 合宿の結果', '個別能力 前→後', '内部/10'],
  'successTeam.js': ['サクセス チーム', '選手の総合', '内部/10'],
  'successMatch.js': ['サクセス 試合', '選手の総合／チーム平均', '内部/10'],
  'successTitle.js': ['サクセス タイトル', '主人公の総合／個別能力', '内部/10'],
  'successWeek.js': ['サクセス 週', '主人公の総合／個別能力', '内部/10'],
  'substitutions.js': ['交代（比較）', '個別能力／軸の値', '表示値'],
  'tactics.js': ['戦術（スタメン）', 'スタメンの平均（チーム力）', '表示値の平均'],
  'depth.js': ['選手層', 'ポジション別の層の得点（別の境目 4・8 を持つ）', '表示値'],
  'matchStrength.js': ['試合前の強さ比較', '自校・相手の戦力（チーム力）', '表示値'],
};
function survey() {
  const dir = path.join(ROOT, 'ui');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  const sites = [];
  for (const f of files) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lines.forEach((l, i) => { if (f !== 'abilityLabels.js') for (const m of l.matchAll(/abilityValueClass\(([^)]*\)?[^)]*)\)/g)) sites.push([f, i + 1, m[1].trim()]); });
  }
  const byFile = {};
  for (const [f, n, a] of sites) (byFile[f] ??= []).push(`${n}:${a.length > 28 ? a.slice(0, 28) + '…' : a}`);
  const rows = Object.entries(byFile).sort().map(([f, v]) => [`ui/${f}`, String(v.length), ...(SCREEN[f] || ['（未分類）', '', '']), v.join(' / ')]);
  console.log(`## 1-a abilityValueClass を通る表示（呼び出し ${sites.length} 行・${rows.length} ファイル）`);
  console.log(table(['ファイル', '行数', '画面', '何の値', '内部/表示', '行:引数'], rows));
  // 通らない表示: 能力・総合を 小数1桁で出す箇所
  const other = [];
  for (const f of files) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (/abilityValueClass/.test(l)) return;
      if (/\/ ?10\)\.toFixed\(1\)|score ?\/ ?10|\.toFixed\(1\)/.test(l) && /(能力|総合|戦力|強さ|level|overall|score|roleScore|rank|厚さ|平均|ability|AB\[)/i.test(l)) other.push([f, i + 1, l.trim().replace(/\s+/g, ' ').slice(0, 90)]);
    });
  }
  console.log(`\n## 1-b abilityValueClass を通らない 20点制らしい数字（候補 ${other.length} 行。目視で除外/分類する）`);
  console.log(table(['ファイル:行', '抜粋'], other.map(([f, n, t]) => [`ui/${f}:${n}`, '`' + t.replace(/\|/g, '/') + '`'])));
  console.log('\n注: 「適性 N/20」（ポジション適性）と「採点」（試合評価）は能力の20点制ではないので変換の対象外。');
}

// ───────── 2. 集団 ─────────
const GK_IDX = ['GKR', 'GKC', 'GK1', 'GKH', 'GKD'].map(k => AB[k]);
// 個別能力（表示値）: 外野手は GK専用5項目を除く27、GKは32全部。
const indiv = (ab10, pos) => { const v = []; for (let k = 0; k < NAB; k++) { if (pos !== 'GK' && GK_IDX.includes(k)) continue; v.push(ab10[k] / 10); } return v; };
const overall = (ab10, pos) => roleAbilityAverage(ab10, pos) / 10;
const person = (name, pos, ab10, extra = {}) => ({ name, pos, ab: ab10, indiv: indiv(ab10, pos), overall: overall(ab10, pos), ...extra });

function groups() {
  const G = {};
  // 日本代表189
  G['日本代表189'] = Object.entries(WC_CARD_BALANCE).map(([id, [pos, , ab]]) => person(id, pos, ab, { cup: id.slice(0, 6) }));
  // 対戦国（CSV）
  const files = fs.existsSync(NAT_DIR) ? fs.readdirSync(NAT_DIR).filter(f => /能力_(アジア|欧州南米|残り)_\d\.csv$/.test(f)) : [];
  if (files.length) {
    const nat = [];
    for (const f of files.sort()) {
      const rows = parseCsv(fs.readFileSync(path.join(NAT_DIR, f), 'utf8'));
      const h = rows[0], ci = n => h.indexOf(n);
      const i0 = ci('パス');
      for (const r of rows.slice(1)) {
        const ab = r.slice(i0, i0 + NAB).map(Number);
        if (ab.length < NAB || ab.some(Number.isNaN)) continue;
        nat.push(person(r[ci('選手名')], r[ci('主ポジ')], ab.map(x => Math.round(x * 10)), { nation: r[ci('国')], starter: r[ci('先発11')] === '○', csvOverall: Number(r[ci('総合')]) }));
      }
    }
    G['対戦国'] = nat;
    G['対戦国の先発11'] = nat.filter(p => p.starter);
  }
  // 高校（newGame の生成。弱小・標準・強豪 × 種）
  return import(ROOT + '/sim/state.js').then(async ({ newGame }) => {
    const hs1 = [], hsAll = [], hs3 = [];
    for (const level of ['weak', 'standard', 'strong']) for (let s = 1; s <= SEEDS; s++) {
      const st = newGame(1000 + s, { pref: 'kanagawa', schoolKind: s % 2 ? 'public' : 'private', level });
      for (const p of ownPlayers(st)) {
        const pos = primaryPosition(p), x = person(p.id, pos, Array.from(p.play.ab), { level });
        hsAll.push(x); if (p.grade === 1) hs1.push(x); if (p.grade === 3) hs3.push(x);
      }
    }
    G['高校 新入生（1年・生成）'] = hs1; G['高校 3年（生成）'] = hs3; G['高校 全学年（生成）'] = hsAll;
    for (const lv of ['weak', 'standard', 'strong']) G[`高校 新入生・${{ weak: '弱小', standard: '標準', strong: '強豪' }[lv]}`] = hs1.filter(p => p.level === lv);
    // Jリーグ（プロモードの名簿生成。J3・J2・J1。J1〜J3 の実選手の能力値データは repo に無い）
    try {
      const { buildRoster } = await import(ROOT + '/sim/pro/roster.js');
      const j = [];
      for (const level of [1, 2, 3]) for (let s = 1; s <= Math.min(SEEDS, 60); s++) {
        const ro = buildRoster(2000 + s, null, [], level);
        for (const p of (ro.players || ro)) if (p?.play?.ab) j.push(person(p.id, p.play.mainPosition, Array.from(p.play.ab), { level }));
      }
      if (j.length) { G['Jリーグ 名簿生成 J3'] = j.filter(p => p.level === 1); G['Jリーグ 名簿生成 J2'] = j.filter(p => p.level === 2); G['Jリーグ 名簿生成 J1'] = j.filter(p => p.level === 3); }
    } catch (e) { G.__jleague_error = e.message; }
    return G;
  });
}

const TH = [14, 15, 16, 17, 18];
function distTable(G, map = x => x, title) {
  const rows = [];
  for (const [name, ps] of Object.entries(G)) {
    if (name.startsWith('__') || !ps.length) continue;
    const v = ps.flatMap(p => p.indiv.map(map)), n = v.length;
    const cell = t => { const c = v.filter(x => x > t + 1e-9).length; return `${c} (${fx(100 * c / n, 1)}%)`; };
    const c20 = v.filter(x => x >= 19.95).length;
    rows.push([name, String(ps.length), String(n), ...TH.map(cell), `${c20} (${fx(100 * c20 / n, 2)}%)`, fx(pct(v, .5), 1), fx(maxOf(v), 1)]);
  }
  console.log(`### ${title} 個別能力 が しきい値を超える数（>）と割合`);
  console.log(table(['集団', '人数', '能力数', '>14', '>15', '>16', '>17', '>18', '20.0到達', '個別の中央値', '個別の最大'], rows));
  const rows2 = [];
  for (const [name, ps] of Object.entries(G)) {
    if (name.startsWith('__') || !ps.length) continue;
    const v = ps.map(p => map(p.overall));
    rows2.push([name, fx(minOf(v)), fx(pct(v, .1)), fx(pct(v, .5)), fx(pct(v, .9)), fx(maxOf(v)), String(v.filter(x => x >= 14).length)]);
  }
  console.log(`\n### ${title} 総合力（主ポジの主要能力の平均）`);
  console.log(table(['集団', '最小', '10%', '中央', '90%', '最大', '14以上の人数'], rows2));
}
const dist = G => { console.log('## 2 分布の実測（変換前。表示値）'); distTable(G, x => x, '変換前'); if (G.__jleague_error) console.log('\nJリーグ名簿生成: 取得できず（' + G.__jleague_error + '）'); if (!G['対戦国']) console.log('\n対戦国: CSV が見つからない（--nat で指定）'); };

// ───────── 3. 変換 ─────────
function convert(G) {
  console.log('## 3-a 変換式の検査（0〜20 を 0.001 刻み）');
  const rows = [];
  for (const [n, f] of Object.entries(F)) {
    let mono = true, prev = -1, maxv = 0, jump = 0, minSlope = 9, maxSlope = 0;
    for (let x = 0; x <= 20.0001; x += .001) {
      const y = f(x); if (y < prev - 1e-9) mono = false; prev = y; maxv = Math.max(maxv, y);
      if (x > 0.001) { const s = (y - f(x - .001)) / .001; minSlope = Math.min(minSlope, s); maxSlope = Math.max(maxSlope, s); }
    }
    jump = Math.abs(f(10.0005) - f(9.9995));
    // 丸め後に順序が逆転しない（x が増えても round(f(x)) は減らない）
    rows.push([n, mono ? '単調増加' : '逆転あり', fx(maxv), `f(10)=${fx(f(10))}`, `10±0.0005 の差 ${fx(jump, 4)}`, `傾き ${fx(minSlope)}〜${fx(maxSlope)}`, `f(14.65)=${fx(f(14.65))} f(15.2)=${fx(f(15.2))} f(16)=${fx(f(16))} f(18)=${fx(f(18))}`]);
  }
  console.log(table(['式', '順序', '最大', '10の値', '10での段差', '傾きの範囲', '代表値'], rows));
  console.log('\n式: f1 = x（x≤10）／ 10+1.6(x−10)（10<x≤15）／ 18+0.4(x−15)（x>15、x=20 で 20）');
  console.log('    f2 = x／ 10+1.5(x−10)（≤15）／ 17.5+0.5(x−15)（x=20 で 20）');
  console.log('    f3 = f1 の 10 の折れ目を 9〜11 の二次曲線でなだらかに（傾きが連続）');
  const names = ['ロドリ', 'キリアン・エンバペ'];
  const nat = G['対戦国'] || [];
  console.log('\n## 3-b 名指しの選手と日本代表の上位（総合力。変換前 → f1 / f2 / f3）');
  const hit = [];
  for (const nm of names) { const p = nat.find(q => q.name === nm); if (p) hit.push([nm + '（対戦国）', p.overall]); }
  const jp = [...G['日本代表189']].sort((a, b) => b.overall - a.overall);
  for (const p of jp.slice(0, 5)) hit.push([`日本 ${p.name}`, p.overall]);
  // 日本の各大会の先発11（sim/national/roster.js squadStrength と同じ選び方: GK1＋総合上位のフィールド10）の平均。「日本T1」の定義は未確認
  const byCup = {};
  for (const p of G['日本代表189']) (byCup[p.cup] ??= []).push(p);
  for (const [c, a] of Object.entries(byCup)) {
    const sorted = [...a].sort((x, y) => y.overall - x.overall), gk = sorted.find(p => p.pos === 'GK');
    const xi = [...(gk ? [gk] : []), ...sorted.filter(p => p.pos !== 'GK').slice(0, gk ? 10 : 11)];
    hit.push([`日本 ${c} 先発11の平均`, sum(xi.map(p => p.overall)) / xi.length]);
  }
  console.log(table(['対象', '変換前', 'f1', 'f2', 'f3'], hit.map(([n, v]) => [n, fx(v), fx(f1(v)), fx(f2(v)), fx(f3(v))])));
  console.log('\n## 3-c 変換後（f1）の分布');
  distTable(G, f1, 'f1 変換後');
  console.log('\n## 3-d 変換後（f2）の分布（総合のみ見る）');
  distTable(G, f2, 'f2 変換後');
  // 高校の境目: 総合の境目 S≥10.5・A≥9.2… は変えない（高校の値は大半が10未満）
  const hs = G['高校 全学年（生成）'] || [];
  const v = hs.flatMap(p => p.indiv), changed = v.filter(x => Math.round(f1(x)) !== Math.round(x)).length;
  console.log(`\n## 3-e 高校（全学年・生成）の個別能力のうち、f1 で四捨五入した表示が変わる割合: ${changed}/${v.length} = ${fx(100 * changed / v.length, 2)}%（10超の分だけ）`);
  const ov = hs.map(p => p.overall), oc = ov.filter(x => Math.round(f1(x)) !== Math.round(x)).length;
  console.log(`   総合力では ${oc}/${ov.length} = ${fx(100 * oc / ov.length, 2)}%（最大 ${fx(maxOf(ov), 2)} → ${fx(f1(maxOf(ov)), 2)}）`);
}

// ───────── 4. 色 ─────────
// 表示は四捨五入した整数で判定する（abilityValueClass と同じ）。
const SCHEMES = {
  '現状（変換なし）': { f: x => x, caution: 6, good: 14 },
  '現状の境目のまま f1 を掛ける': { f: f1, caution: 6, good: 14 },
  '案a 代表画面だけ 良い=16（高校は現状）': { f: f1, caution: 6, good: 16, gold: 18, rainbow: 20 },
  '案b 全画面 6/14のまま＋金18・虹20': { f: f1, caution: 6, good: 14, gold: 18, rainbow: 20 },
  "案a' 代表画面だけ 良い=16＋金17・虹19": { f: f1, caution: 6, good: 16, gold: 17, rainbow: 19 },
  "案b' 全画面 6/14のまま＋金17・虹19": { f: f1, caution: 6, good: 14, gold: 17, rainbow: 19 },
};
const classify = (v, s) => { const n = Math.round(s.f(v)); return s.rainbow && n >= s.rainbow ? '虹' : s.gold && n >= s.gold ? '金' : n >= s.good ? '良い' : n <= s.caution ? '注意' : '通常'; };
function color(G) {
  console.log('## 4 色の割合（表示値を四捨五入した整数で判定。虹=表示が20、金=表示が18〜19）');
  console.log('※ 案aは代表画面（日本代表・対戦国）の数字。高校の画面は現状の境目（6/14）のまま＝高校の欄は「現状（変換なし）」と同じ。');
  const cats = ['注意', '通常', '良い', '金', '虹'];
  for (const unit of ['個別能力', '総合力']) {
    console.log(`\n### ${unit}`);
    const rows = [];
    for (const [gname, ps] of Object.entries(G)) {
      if (gname.startsWith('__') || !ps.length || /^高校 新入生・/.test(gname) || /^Jリーグ/.test(gname) && !/J1/.test(gname)) continue;
      const v = unit === '個別能力' ? ps.flatMap(p => p.indiv) : ps.map(p => p.overall);
      const isHs = /^高校/.test(gname);
      for (const [sn, s] of Object.entries(SCHEMES)) {
        if (isHs && /^案a/.test(sn)) continue;
        const c = Object.fromEntries(cats.map(k => [k, 0])); for (const x of v) c[classify(x, s)]++;
        rows.push([gname, sn, ...cats.map(k => `${fx(100 * c[k] / v.length, 1)}%`)]);
      }
    }
    console.log(table(['集団', '案', ...cats], rows));
  }
}

if (mode === 'survey' || mode === 'all') survey();
if (mode !== 'survey') {
  const G = await groups();
  if (mode === 'dist' || mode === 'all') { console.log(); dist(G); }
  if (mode === 'convert' || mode === 'all') { console.log(); convert(G); }
  if (mode === 'color' || mode === 'all') { console.log(); color(G); }
}
