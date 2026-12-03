// 試合開始の失敗: ワーカーが応答しない・例外・読み込み失敗・送信失敗のとき、早く START_FAIL で失敗し、診断情報に残ること（2026-12-03 不具合の再発防止）。
import assert from 'node:assert/strict';
const realSet = globalThis.setTimeout;
let scale = 1; globalThis.setTimeout = (fn, ms, ...a) => realSet(fn, ms / scale, ...a); // 8秒を80msに縮める
const { MatchClient, START_MS, START_FAIL } = await import('../../ui/matchClient.js');
const { diagSnapshot } = await import('../../ui/diag.js');
assert.ok(START_MS >= 3000 && START_MS <= 10000, '開始の待ちは数秒〜10秒');
assert.match(START_FAIL, /^試合を始められませんでした。アプリを開き直してください/);
const fake = (onPost) => () => { const w = { terminated: 0, terminate() { this.terminated++; }, postMessage(m) { onPost(w, m); } }; return w; };
const notes = () => diagSnapshot().notes.join('\n');
const fails = async (p) => { const t = Date.now(); try { await p; } catch (e) { return { e, ms: Date.now() - t }; } assert.fail('失敗するはず'); };
scale = 100;

// 1) 応答なし
let c = new MatchClient(fake(() => {})), r = await fails(c.send('start', {}));
assert.equal(r.e.message, START_FAIL); assert.ok(r.e.dead && c.worker.terminated === 1 && r.ms < 1000);
assert.match(notes(), /応答しません（start・一度も返事なし）/);
// 2) ワーカー内の例外
c = new MatchClient(fake((w, m) => queueMicrotask(() => w.onmessage({ data: { id: m.id, error: 'boom-1' } })))); r = await fails(c.send('start', {}));
assert.equal(r.e.message, START_FAIL); assert.match(notes(), /例外（start）: boom-1/);
// 3) 読み込み・実行エラー（onerror）
c = new MatchClient(fake((w) => queueMicrotask(() => w.onerror({ message: 'load-x' })))); r = await fails(c.send('start', {}));
assert.equal(r.e.message, START_FAIL); assert.match(notes(), /エラー: load-x/);
// 4) 返事の復元失敗（onmessageerror）
c = new MatchClient(fake((w) => queueMicrotask(() => w.onmessageerror({})))); r = await fails(c.send('start', {}));
assert.equal(r.e.message, START_FAIL); assert.match(notes(), /復元に失敗/);
// 5) 送信できない（複製できない入力など）
c = new MatchClient(fake(() => { throw new Error('clone-y'); })); r = await fails(c.send('start', {}));
assert.equal(r.e.message, START_FAIL); assert.match(notes(), /送れませんでした（start）: clone-y/);
// 6) 正常な開始は記録を増やさず、すぐ返る
const before = diagSnapshot().notes.length;
c = new MatchClient(fake((w, m) => queueMicrotask(() => w.onmessage({ data: { id: m.id, value: { frame: 1 } } }))));
assert.deepEqual(await c.send('start', {}), { frame: 1 }); assert.equal(diagSnapshot().notes.length, before); c.close();
// 7) 開始以外の例外は元のメッセージのまま
c = new MatchClient(fake((w, m) => queueMicrotask(() => w.onmessage({ data: { id: m.id, error: '不明な試合操作です' } })))); r = await fails(c.send('nope', {}));
assert.equal(r.e.message, '不明な試合操作です');
globalThis.setTimeout = realSet;
console.log('matchStartFailure ok');
