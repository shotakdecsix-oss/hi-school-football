// longplay の出力（.json と途中の .ckpt.gz）をまとめて Markdown の表にする。
// 使い方: node tools/longplay-report.mjs [DIR=longplay-out]
import fs from 'node:fs';
import zlib from 'node:zlib';

const dir = process.argv[2] || 'longplay-out';
const runs = [];
for (const f of fs.readdirSync(dir)) {
  const m = f.match(/^(weak|standard|strong)_([a-z]+)_(\d+)\.(json|ckpt\.gz)$/);
  if (!m) continue;
  const [, level, policy, seed, ext] = m;
  if (ext === 'ckpt.gz' && fs.existsSync(`${dir}/${level}_${policy}_${seed}.json`)) continue;
  const raw = fs.readFileSync(`${dir}/${f}`);
  const j = JSON.parse(ext === 'json' ? raw : zlib.gunzipSync(raw));
  runs.push({ level, policy, seed: +seed, years: j.years ?? j.yearRows, matches: j.matches, errors: j.errorCounts ?? {}, ended: j.ended ?? null });
}
const LV = { weak: '弱小', standard: '普通', strong: '強豪' }, PO = { omakase: '任せる', kodawari: 'こだわる', hochi: '放置' };
const conds = [];
for (const level of ['weak', 'standard', 'strong']) for (const policy of ['omakase', 'kodawari', 'hochi']) {
  const r = runs.filter(x => x.level === level && x.policy === policy);
  if (r.length) conds.push({ level, policy, runs: r, name: `${LV[level]}・${PO[policy]}` });
}
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const f1 = v => v == null ? '-' : v.toFixed(1);
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
const out = [];
const h = t => out.push(`\n## ${t}\n`);

h('本数と年数');
out.push(table(['条件', '本数', '年数（本ごと）', '中断', 'エラー'], conds.map(c => [c.name, c.runs.length, c.runs.map(r => r.years.length).join('/'), c.runs.filter(r => r.ended).map(r => r.ended).join(',') || 'なし', c.runs.map(r => Object.entries(r.errors).map(([k, v]) => `${k}×${v}`).join(' ')).filter(Boolean).join(' ') || 'なし'])));

h('大会（本ごとの「初めて届いた年目」。-は未到達）');
const first = (r, test) => { const i = r.years.findIndex(y => y.comps.some(test)); return i < 0 ? '-' : i + 1; };
const COLS = [
  ['インハイ出場', c => c.code === 'interhighNational' && c.played > 0],
  ['全国選手権出場', c => c.code === 'national' && c.played > 0],
  ['全国制覇', c => (c.code === 'national' || c.code === 'interhighNational') && c.champion],
  ['県予選優勝', c => (c.code === 'interhigh' || c.code === 'championship') && c.champion]
];
out.push(table(['条件', ...COLS.map(x => x[0]), '全国出場した年の割合'], conds.map(c => [c.name, ...COLS.map(([, t]) => c.runs.map(r => first(r, t)).join('/')),
  `${Math.round(100 * mean(c.runs.flatMap(r => r.years.map(y => y.comps.some(x => (x.code === 'national' || x.code === 'interhighNational') && x.played > 0) ? 1 : 0))))}%`])));

const perYear = (title, get, fmt = f1) => {
  h(title);
  const n = Math.max(...conds.flatMap(c => c.runs.map(r => r.years.length)));
  out.push(table(['条件', ...Array.from({ length: n }, (_, i) => `${i + 1}年目`)], conds.map(c => [c.name, ...Array.from({ length: n }, (_, i) => {
    const v = c.runs.map(r => r.years[i] ? get(r.years[i], r) : null).filter(x => x != null);
    return v.length ? fmt(mean(v)) : '';
  })])));
};
perYear('格（年度末・平均）', y => y.end.standing);
perYear('チーム力（年度末）', y => y.end.power);
perYear('上位11人の能力平均（年度末）', y => y.end.top11);
perYear('部員数（4月）', y => y.april.size, v => String(Math.round(v)));
perYear('県リーグの段（小さいほど上）', y => y.comps.find(c => c.code === 'league')?.tier);
perYear('A・S の人数（年度末）', y => (y.end.ranks.A || 0) + (y.end.ranks.S || 0));
perYear('能力150以上の数（チーム全体）', y => y.end.ab15, v => String(Math.round(v)));
perYear('声かけで入った人数', y => y.recruit?.joined);
perYear('新入生の能力平均', y => y.recruit?.entrantScore);
perYear('部費残高＋貯金', y => y.finance.budget + y.finance.savings, v => String(Math.round(v)));
perYear('グラウンド段階', y => y.finance.step);
perYear('怪我の通知（件）', y => y.kinds.injury || 0);
perYear('画面に割り込む通知（件）', y => y.popups, v => String(Math.round(v)));
perYear('セーブの大きさ（KB）', y => y.saveKB, v => String(Math.round(v)));
perYear('セーブ（gzip KB）', y => y.gzipKB, v => String(Math.round(v)));

h('公式戦（全年の合計）');
out.push(table(['条件', '試合', '勝-分-敗', '得点/試合', '失点/試合', '5点差以上の割合', '無得点試合の割合', 'シュート比（自:相手）', '相手より力が0.7以上弱い試合の割合'], conds.map(c => {
  const m = c.runs.flatMap(r => r.matches).filter(x => x.comp !== 'friendly');
  const pct = t => `${Math.round(100 * m.filter(t).length / m.length)}%`;
  return [c.name, m.length, `${m.filter(x => x.won).length}-${m.filter(x => !x.won && x.gf === x.ga && !x.pk).length}-${m.filter(x => !x.won && !(x.gf === x.ga && !x.pk)).length}`,
    f1(mean(m.map(x => x.gf))), f1(mean(m.map(x => x.ga))), pct(x => Math.abs(x.gf - x.ga) >= 5), pct(x => x.gf === 0 && x.ga === 0),
    `${f1(mean(m.map(x => x.shots[0])))}:${f1(mean(m.map(x => x.shots[1])))}`, pct(x => x.diff < -0.7)];
})));

h('勝率（公式戦・年ごと）');
const nY = Math.max(...conds.flatMap(c => c.runs.map(r => r.years.length)));
out.push(table(['条件', ...Array.from({ length: nY }, (_, i) => `${i + 1}年目`)], conds.map(c => [c.name, ...Array.from({ length: nY }, (_, i) => {
  const m = c.runs.flatMap(r => { const y = r.years[i]?.year; return y == null ? [] : r.matches.filter(x => x.year === y && x.comp !== 'friendly'); });
  return m.length ? `${Math.round(100 * m.filter(x => x.won).length / m.length)}%` : '';
})])));

h('会話（部員の話）の内訳（1年あたり）');
out.push(table(['条件', '話題の上位'], conds.map(c => {
  const t = {}; let n = 0;
  for (const r of c.runs) for (const y of r.years) { n++; for (const [k, v] of Object.entries(y.topics)) t[k] = (t[k] || 0) + v; }
  return [c.name, Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${f1(v / n)}`).join('、')];
})));

console.log(out.join('\n'));
