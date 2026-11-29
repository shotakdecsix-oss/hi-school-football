import assert from 'node:assert/strict';
import {markResume,diagNote,diagSnapshot,sinceResume,describe} from '../../ui/diag.js';
assert.ok(sinceResume()>1000,'起動直後は復帰扱いでない（キャンバスのタップを止めない）');
for(let i=0;i<9;i++)markResume('visible');markResume('hidden');diagNote('試合: 返事待ち=進行');
const d=diagSnapshot();assert.equal(d.ev.length,6,'数件だけ覚える');assert.match(d.ev[0],/hidden/);assert.match(d.notes[0],/返事待ち/);
assert.ok(sinceResume()<1000,'復帰の直後は 1秒以内');
assert.equal(describe(null),'（なし）');
console.log('diag ok');
