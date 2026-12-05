import assert from 'node:assert/strict';
import {matchPeriodName,matchClockLabel,matchClockLong,pkKicks,periodBreaks} from '../matchClock.js';
import {readFileSync} from 'node:fs';

// 区間の名前（SHO指摘14）。4=区間の切り替え 7=延長開始 8=PK戦開始
const rules={half:45,et:15};
const ev=[[54000,4],[108000,7],[126000,4],[144000,8]];
assert.equal(matchPeriodName(ev,100),'前半');
assert.equal(matchPeriodName(ev,60000),'後半');
assert.equal(matchPeriodName(ev,110000),'延長前半');
assert.equal(matchPeriodName(ev,130000),'延長後半');
assert.equal(matchPeriodName(ev,150000),'PK戦');
assert.match(matchClockLabel(rules,ev,100),/^\d+:\d\d（前半）$/);
assert.match(matchClockLabel(rules,ev,110000),/^\d+(?::\d\d(?: \+\d+:\d\d)?)（延長前半）$/);
assert.equal(matchClockLabel(rules,[[57000,4]],83400),'67:00（後半）');
assert.equal(matchClockLabel(rules,[],55800),'45:00 +1:30（前半）');
assert.equal(matchClockLabel(rules,ev,150000),'PK戦');
// 観戦画面の時計: 区間・時刻・1区間の長さ（35/40/45分ハーフ・延長）
assert.match(matchClockLong(rules,ev,100),/^前半 \d+:\d\d（45分ハーフ）$/);
assert.match(matchClockLong({half:35,et:10},[],100),/^前半 \d+:\d\d（35分ハーフ）$/);
assert.equal(matchClockLong(rules,[[57000,4]],83400),'後半 67:00（45分ハーフ）');
assert.equal(matchClockLong(rules,[],55800),'前半 45:00 +1:30（45分ハーフ）');
assert.match(matchClockLong(rules,ev,110000),/^延長前半 .+（延長15分）$/);
assert.equal(matchClockLong(rules,ev,150000),'PK戦');

// 切れ目のバナー
assert.deepEqual(periodBreaks(ev,100),[]);
assert.deepEqual(periodBreaks(ev,110000).map(b=>b[1]),['延長戦に入ります']);
assert.deepEqual(periodBreaks(ev).map(b=>b[1]),['延長戦に入ります','PK戦に入ります']);

// PK戦の1本ごと（SHO指摘15）
const pk=[...ev,[144100,9,0,3,1],[144200,9,1,5,0],[144300,9,0,4,2],[144400,9,1,6,1]];
assert.deepEqual(pkKicks(pk),[[1,2],[0,1]]);
assert.deepEqual(pkKicks(pk,144250),[[1],[0]]);

// 画面の配線（中止して戻るの廃止・終了までは退場/負傷をCPUに任せる・各画面の修正）
const matches=readFileSync(new URL('../../ui/matches.js',import.meta.url),'utf8');
assert.ok(!matches.includes('中止して戻る'),'中止して戻るが残っている');
assert.match(matches,/CandidateFacts/);
assert.match(readFileSync(new URL('../../ui/club.js',import.meta.url),'utf8'),/club-screen/);
assert.ok(!/aria-label=\$\{`配置 [^`]*`\} onClick/.test(readFileSync(new URL('../../ui/tactics.js',import.meta.url),'utf8')),'配置図の選手がまだ押せる');
console.log('uiFix3 ok');
