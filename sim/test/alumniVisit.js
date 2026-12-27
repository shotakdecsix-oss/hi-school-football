import { newGame } from '../state.js';
import { recordAlumniVisit, visitView, respondToVisit, validVisitNotice } from '../alumniVisit.js';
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
for (const [k, g] of r.result.gains) ok(g <= 20 && after.play.ab[k] === pick.play.ab[k] + g && after.play.ab[k] <= abilityCeiling(pick, k), 'プロは+2まで・上限内');
ok(r.state.inbox.find(e => e.id === n.id).done && validVisitNotice(r.state.inbox.find(e => e.id === n.id), r.state), '応じたあと');
ok(s.persons[pick.id].play.ab.every((x, k) => x === pick.play.ab[k]), '元の状態は変えない');
console.log('OK 卒業生の来訪（弟子入り）');
