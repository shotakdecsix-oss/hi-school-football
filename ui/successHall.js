// キャリア総括の「殿堂に登録」ボタン（B23 H-3）。殿堂のコードは押したときだけ読む。サクセスのセーブは読むだけ。
import { html, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';

export function HallRegister({ state }) {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setMsg('');
    try {
      const [{ createHallStore }, { fromSuccess }] = await Promise.all([import('../sim/hall/store.js'), import('../sim/hall/convert.js')]);
      const store = createHallStore(), entry = fromSuccess(state), had = (await store.list()).some((p) => p.id === entry.id);
      await store.add([entry]);
      setMsg(had ? '✓殿堂に上書き登録' : '✓殿堂に登録');
    } catch (e) { setMsg(`登録できません：${e.message}`); } finally { setBusy(false); }
  }
  return html`<span class="sx-hall"><button disabled=${busy} onClick=${run}><${LineIcon} name="crown"/>殿堂に登録</button><small role="status">${msg}</small></span>`;
}
