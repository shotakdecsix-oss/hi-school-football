// 共通に決めた役目は「家」の部品だけに書く（docs/design/共通化_モード間.md の線引き。共通化 便0）。
//   node sim/test/roleDup.js          家の外の件数が除外一覧（roleDupAllow.json）より多ければ失敗
//   node sim/test/roleDup.js --write  一覧を縮める（古いコードを消したときだけ。増える書き込みは断る）
//
// 役目と家（ui/ の下）
//   試合ワーカーの起動・ワーカーの窓口クラス … matchClient.js
//   進行の刻み … matchTicker.js（便1で作る）
//   速度の一覧・試合の設定の保存名 … matchControls.js
//   指定分まで・最後まで … matchCalcControl.js
//   順位表 … standingsTable.js
//   対戦紹介 … vsView.js・vsArt.js・vsClub.js
// あわせて、家と共通部品（下の SHARED）にモード名での分かれ道が無いことを見る（除外なし）。
//
// この試験では見つけられないもの（レビューで見る）: ホームの構成、選手一覧・詳細、試合後の窓、試合前の準備。
// 名前や書き方を変えて書き直した重複も通る。
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const UI = new URL('../../ui/', import.meta.url), ALLOW = new URL('./roleDupAllow.json', import.meta.url);
const VS = ['vsView.js', 'vsArt.js', 'vsClub.js'];

const ROLES = [
  ['試合ワーカーの起動', ['matchClient.js'], { 'new Worker': /\bnew\s+Worker\s*\(/g }],
  ['ワーカーの窓口クラス', ['matchClient.js'], {
    'class …Client': /\bclass\s+\w*Client\b/g,
    'this.pending = new Map': /\bthis\.pending\s*=\s*new\s+Map\b/g,
  }],
  ['進行の刻み', ['matchTicker.js'], {
    "'watch' に speed": /['"]watch['"]\s*,\s*\{(?:[^{}]*[,\s])?speed\b/g,
    'speed * HZ': /\bspeed\s*\*\s*HZ\b/g,
    'until = t + speed': /\buntil\s*=\s*t\s*\+\s*speed\b/g,
  }],
  ['速度の一覧', ['matchControls.js'], { '[1,2,5,10…]': /\[\s*1\s*,\s*2\s*,\s*5\s*,\s*10\b/g }],
  ['指定分まで・最後まで', ['matchCalcControl.js'], {
    '言葉': /指定分まで計算|指定分まで飛ばす|最後まで飛ばす|終了まで計算|スキップして結果へ/g,
  }],
  ['試合の設定の保存名', ['matchControls.js'], {
    'usePreference': /\busePreference\s*\(\s*['"](?:match|success)\.(?:3d|speed|viewMode|skipDull)['"]/g,
  }],
  ['順位表', ['standingsTable.js'], {
    '順位の見出し': /<th[^<>]*>順位<\/th>\s*<th[^<>]*>(?:クラブ|国|学校|チーム)<\/th>/g,
  }],
  ['対戦紹介', VS, { 'function …Vs…': /\bfunction\s+\w*(?:Vs|Versus)\w*\s*\(/g }],
];

const SHARED = [...new Set([...ROLES.flatMap((r) => r[1]),
  'matchView.js', 'matchHud.js', 'matchStats.js', 'matchEffects.js', 'bars.js', 'playerCard.js',
  'playerDetail.js', 'resultOverlay.js', 'coachHelp.js', 'growthChart.js'])];
// モード名の文字と比べる式（case 'pro': も）
const MODE = "['\"](?:hs|highschool|school|success|pro|j|jleague|national|spectate|spectator)['\"]";
const BRANCH = new RegExp(`[!=]==?\\s*${MODE}|${MODE}\\s*[!=]==?|\\bcase\\s+${MODE}`, 'g');

// コメントを外す（coachHelp.js はヘルプの文＝日本語の文字列も外す）
export function code(file, text) {
  const out = text.replace(/(^|[\s;,{}()])\/\*[\s\S]*?\*\//g, '$1').replace(/(^|[\s;,{}()])\/\/.*$/gm, '$1');
  return file === 'coachHelp.js' ? out.replace(/'[^'\n]*[ぁ-んァ-ヶ一-龠][^'\n]*'/g, "''") : out;
}
export function scan(file, text) {
  const src = code(file, text), out = [];
  for (const [role, homes, finds] of ROLES) {
    if (homes.includes(file)) continue;
    for (const [how, re] of Object.entries(finds)) {
      for (const _ of src.matchAll(re)) out.push(`${role} | ui/${file} | ${how}`);
    }
  }
  return out;
}
export const branches = (file, text) => (SHARED.includes(file)
  ? [...code(file, text).matchAll(BRANCH)].map((m) => `ui/${file}: ${m[0]}`) : []);

const files = readdirSync(UI).filter((f) => f.endsWith('.js')).sort()
  .map((f) => [f, readFileSync(new URL(f, UI), 'utf8')]);

const forks = files.flatMap(([f, t]) => branches(f, t));
if (forks.length) throw new Error(`共通の部品にモード名での分かれ道を作らない（違いは設定か差し込み口で渡す）:\n${forks.join('\n')}`);

const found = files.flatMap(([f, t]) => scan(f, t)).sort();
const first = !existsSync(ALLOW);
// 同じ指定が複数回あるので件数で比べる
const left = new Map();
for (const k of first ? found : JSON.parse(readFileSync(ALLOW, 'utf8'))) left.set(k, (left.get(k) || 0) + 1);
const added = found.filter((k) => { const n = left.get(k) || 0; if (n) left.set(k, n - 1); return !n; });
if (added.length) throw new Error(`共通の役目は家の部品に書く（sim/test/roleDup.js の頭を見る）。除外一覧より多い ${added.length} 件:\n${added.join('\n')}`);
const gone = [...left.values()].reduce((a, b) => a + b, 0);
const write = process.argv.includes('--write') && process.argv[1]?.endsWith('roleDup.js');
if (write) writeFileSync(ALLOW, JSON.stringify(found, null, 1) + '\n');
const count = ROLES.map(([role]) => `${role}${found.filter((k) => k.startsWith(`${role} |`)).length}`).join('、');
console.log(`OK 役目の重複 除外 ${found.length} 件（${count}）${gone && !write ? `（一覧より ${gone} 件減。--write で一覧を縮める）` : ''}`);
