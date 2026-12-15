// B23 H-4 の測定: 歴代カードと殿堂に入りうる選手（高校の代表経験者の最高時）の総合の分布、卒業生が代表に選ばれる頻度。
// 使い方: node tools/hallStats.mjs [種の数=30]。初期の名簿の全員を2026年度の卒業生として22年進める（高校3年の育成は入らないので、頻度は低めに出る）。
import { newGame } from '../sim/state.js';
import { ownPlayers, roleAbilityAverage, primaryPosition } from '../sim/players.js';
import { startAlumni, advanceAlumni } from '../sim/careers.js';
import { newNational, squadPool } from '../sim/national/save.js';
const N = +process.argv[2] || 30, YEARS = Array.from({ length: 22 }, (_, i) => 2027 + i);
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
const stat = (name, xs) => { const a = [...xs].sort((x, y) => x - y); console.log(`${name} n=${a.length} 最小${a[0].toFixed(1)} 中央${q(a, .5).toFixed(1)} 上位10%${q(a, .9).toFixed(1)} 最大${a.at(-1).toFixed(1)}`); };
const ov = (ab, pos) => roleAbilityAverage(ab, pos) / 10;
stat('歴代カード（189枚）', squadPool(newNational(5, { mode: 'history' })).map((p) => ov(p.play.ab, p.play.mainPosition)));
for (const level of ['strong', 'weak']) {
  let grads = 0, picked = 0, peaks = [], gk = 0, multi = 0;
  for (let seed = 1; seed <= N; seed++) {
    const s = newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level });
    const ps = ownPlayers(s).map((p) => p.id);
    for (const id of ps) {
      const p = s.persons[id]; startAlumni(s, p, 2026);
      p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role: s.archive.alumni[id].grad.role };
    }
    s.schools[s.ownSchool].roster = [];
    for (const y of YEARS) advanceAlumni(s, y);
    for (const id of ps) {
      const a = s.archive.alumni[id]; grads++;
      const years = a.log.filter((l) => l[2]).length;
      if (years) { picked++; if (years > 1) multi++; const p = s.persons[id], pos = primaryPosition(p); if (pos === 'GK') gk++; if (a.peak) peaks.push(ov(a.peak.ab, pos)); }
    }
  }
  console.log(`[${level}] 卒業生 ${grads}人（${N}校）のうち代表に選ばれた ${picked}人（${(picked / grads * 100).toFixed(2)}%）・2年以上 ${multi}人・GK ${gk}人 ／ 1校あたり ${(picked / N).toFixed(2)}人`);
  if (peaks.length) stat(`[${level}] 代表時の最高（殿堂に入る能力）`, peaks);
}
