// トップ画面（game.html）と各モードの行き来: 入口の指定（?go=）、セーブの有無、上書きの確認。
import { html } from './vendor/preact-htm.js';
import { createStore, GAME_SLOTS } from '../sim/store.js';
import { createSuccessStore } from '../sim/success/store.js';
import { createProStore } from '../sim/pro/store.js';

export const TOP_URL = './game.html';
export const ENTRIES = ['new', 'continue', 'load'];
export const entryOf = (search) => { const go = new URLSearchParams(search).get('go'); return ENTRIES.includes(go) ? go : null; };
// 再読込で同じ操作を繰り返さないよう、読んだ ?go= は消す
export function dropEntry() {
  const url = new URL(location.href);
  if (!url.searchParams.has('go')) return;
  url.searchParams.delete('go'); history.replaceState(null, '', url);
}

// 高校の「続きから」で開くスロット: いちばん新しい保存。それが使えない版なら、古い保存へ黙って戻さない。
export async function latestSchoolSlot(store) {
  const entry = (await store.list()).find((s) => GAME_SLOTS.includes(s.id));
  return entry && !entry.unusable ? entry : null;
}
// 続きがあるか。読むだけ（list / latest は何も書き換えない）。
export async function continuable(stores = { hs: createStore(), success: createSuccessStore(), league: createProStore() }) {
  const check = (work) => work().then(Boolean, () => false);
  const [hs, success, league] = await Promise.all([
    check(() => latestSchoolSlot(stores.hs)), check(() => stores.success.latest()), check(() => stores.league.latest()),
  ]);
  return { hs, success, league };
}
// 新しく始めると消える自動保存があるか。調べられないときは「ある」として確認を出す。
export const hasAutoSave = (store) => store.list().then((list) => list.some((s) => s.id.startsWith('auto') && !s.unusable), () => true);

export function ConfirmNew({ onYes, onNo }) {
  return html`<div class="sx-overlay pro-overlay" role="alertdialog" aria-label="上書きの確認"><section class="card sx-saves"><h2>新しく始めますか？</h2>
    <p>いまの自動保存は上書きされます（手動枠は残ります）。</p>
    <div class="sx-row"><button onClick=${onNo}>やめる</button><button class="primary" onClick=${onYes}>上書きして始める</button></div></section></div>`;
}
