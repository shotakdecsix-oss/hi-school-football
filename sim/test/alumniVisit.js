import { newGame } from '../state.js';
import { recordAlumniVisit, visitView, visitRoll, respondToVisit, validVisitNotice } from '../alumniVisit.js';
import { startAlumni } from '../careers.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { calendar } from '../clock.js';
import { abilityCeiling } from '../youthAbility.js';
const ok = (v, m) => { if (!v) throw new Error(m); };
const s = newGame(19);
// 8月1日まで進めた日付にする
while (!(calendar(s.clock.day).month === 8 && calendar(s.clock.day).date === 1)) s.clock.day++;
recordAlumniVisit(s); ok(!s.inbox.some(e => e.kind === 'alumniVisit'), '卒業生がいなければ来ない');
// CB の卒業生をプロとして作る（在校生の複製）
const cb = ownPlayers(s).find(p => primaryPosition(p) === 'CB');
const old = structuredClone(cb); old.id = 'pOld'; old.play.ab = old.play.ab.map(() => 150); s.persons[old.id] = old;
startAlumni(s, old, 2025); s.archive.alumni.pOld.cur.lv = 1;
recordAlumniVisit(s);
const n = s.inbox.find(e => e.kind === 'alumniVisit'); ok(n, '来訪のお知らせ'); ok(validVisitNotice(n, s), '検査に通る');
const v = visitView(s, n); ok(v && v.pro && v.pupils.every(x => ['CB', 'LB', 'RB'].includes(primaryPosition(x.player))), '同じ系統だけ');
recordAlumniVisit(s); ok(s.inbox.filter(e => e.kind === 'alumniVisit').length === 1, '同じ月に2回来ない');
const pick = v.pupils[0].player, r = respondToVisit(s, n.id, pick.id), after = r.state.persons[pick.id];
ok(r.result.gains.length > 0, '能力が上がる');
for (const [k, g] of r.result.gains) ok(g === Math.min(visitRoll(s, n, k), abilityCeiling(pick, k) - pick.play.ab[k]) && after.play.ab[k] === pick.play.ab[k] + g && after.play.ab[k] <= abilityCeiling(pick, k), '揺れた分だけ・上限内');
ok(JSON.stringify(respondToVisit(structuredClone(s), n.id, pick.id).result.gains) === JSON.stringify(r.result.gains), '読み直しても同じ結果');
ok(v.pupils.every((x, i) => !('gains' in x) && x.now.length === 2 && x.teamRank >= 1 && x.teamRank <= v.teamCount && x.posRank <= x.posCount && /^[SABCDEFG]$/.test(x.rank) && (!i || v.pupils[i - 1].score >= x.score)), '評価と総合順。伸びの先出しはしない');
// 揺れの幅と平均（プロは+2が中心で+1〜+3）
const rolls = Array.from({ length: 4000 }, (_, i) => visitRoll({ meta: { seed: i } }, n, n.params.keys[0]));
ok(Math.min(...rolls) === 10 && Math.max(...rolls) === 30 && Math.abs(rolls.reduce((a, b) => a + b) / rolls.length - 20) < .5, '0.5〜1.5倍・平均は今まで通り');
ok(r.state.inbox.find(e => e.id === n.id).done && validVisitNotice(r.state.inbox.find(e => e.id === n.id), r.state), '応じたあと');
ok(s.persons[pick.id].play.ab.every((x, k) => x === pick.play.ab[k]), '元の状態は変えない');
console.log('OK 卒業生の来訪（弟子入り）');
