// サクセスの試合カメラの既定（B40）: 高校モード（指定なし）は不変・サクセスは自選手追従・出場していない間は従来の既定
import assert from 'node:assert/strict';
import { initialCamera, autoCamera } from '../../ui/camDefault.js';
import { readFileSync } from 'node:fs';

console.log('OK successCamera: 指定なし（高校モード）は保存された設定のまま');
for (const stored of ['tv', 'high', 'chase']) for (const t of [-1, 0, 7]) assert.equal(initialCamera(stored, undefined, t), stored);
assert.equal(initialCamera('tv', 'chase', 4), 'chase');
console.log('OK successCamera: サクセスで主人公が出場中は追従・追従先は主人公');
assert.deepEqual(autoCamera('chase', 4), { cam: 'chase', target: 4 });
console.log('OK successCamera: 主人公が出ていない間は従来の既定（tv）に戻る・出場後は追従');
assert.equal(initialCamera('tv', 'chase', -1), 'tv');
assert.deepEqual(autoCamera('chase', -1), { cam: 'tv', target: -1 });
console.log('OK successCamera: 配線（高校モードの Pitch3D は defaultCam を渡さず、保存キーも従来のまま）');
const m3 = readFileSync(new URL('../../ui/match3d.js', import.meta.url), 'utf8');
assert.ok(m3.includes("defaultCam?'success.cam':'match.cam'") && m3.includes("legacy:defaultCam?undefined:'fb3d:cam'"));
assert.ok(readFileSync(new URL('../../ui/successMatch.js', import.meta.url), 'utf8').includes('defaultCam="chase" followTarget=${heroAt}'));
for (const f of ['matches.js', 'match3d.js']) if (f === 'matches.js') assert.ok(!readFileSync(new URL('../../ui/matches.js', import.meta.url), 'utf8').includes('defaultCam'));
