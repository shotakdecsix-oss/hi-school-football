// トップ画面（game.html）と各モードの行き来: 入口の指定（?go=）、セーブの有無、上書きの確認。
import { html } from './vendor/preact-htm.js';
import { createStore, GAME_SLOTS } from '../sim/store.js';
import { createSuccessStore } from '../sim/success/store.js';
import { createProStore } from '../sim/pro/store.js';
import { createNationalStore } from '../sim/national/store.js';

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
// 「続きから」が版違いで使えないときの理由（トップの「？」に出す）
export function versionReason(entry) {
  if (!entry?.unusable) return null;
  const what = entry.newer ? '新しい版のセーブがあります。アプリを更新してください' : `古い版（版${entry.schema || '不明'}）のセーブは使えません`;
  return `「続きから」が使えない理由：${what}。セーブは消していません（「読み込む」の一覧で確認できます）。`;
}
// 版が原因のセーブ。続きになる枠（isNext）が使えない版ならそれ、続きの枠が無ければ使えない版のセーブ
const blocker = (list, isNext) => { const next = list.find(isNext); return next ? next : list.find((s) => s.unusable); };
// 続きがあるか。読むだけ（list / latest は何も書き換えない）。why は版違いの理由
export async function continuable(stores = { hs: createStore(), success: createSuccessStore(), league: createProStore(), national: createNationalStore() }) {
  const one = async (store, latest, isNext) => {
    const ok = await latest().then(Boolean, () => false);
    if (ok) return [true, null];
    return [false, await store.list().then((list) => versionReason(blocker(list, isNext)), () => null)];
  };
  const auto = (s) => s.id.startsWith('auto');
  const [hs, success, league, national] = await Promise.all([
    one(stores.hs, () => latestSchoolSlot(stores.hs), (s) => GAME_SLOTS.includes(s.id)),
    one(stores.success, () => stores.success.latest(), auto), one(stores.league, () => stores.league.latest(), auto),
    one(stores.national, () => stores.national.latest(), auto),
  ]);
  return { hs: hs[0], success: success[0], league: league[0], national: national[0], why: { hs: hs[1], success: success[1], league: league[1], national: national[1] } };
}
// 新しく始める・読み込むと置き換わる自動保存。無ければ null。調べられないときは「ある」として確認を出す。
export const autoSave = (store) => store.list().then((list) => list.find((s) => s.id.startsWith('auto') && !s.unusable) ?? null, () => ({ unknown: true }));

// 自動保存を置き換える前の確認。asking: { title, yes, lines, go }
export function ConfirmReplace({ asking, onYes, onNo }) {
  return html`<div class="sx-overlay pro-overlay" role="alertdialog" aria-label="上書きの確認"><section class="card sx-saves"><h2>${asking.title}</h2>
    ${asking.lines.map((line) => html`<p>${line}</p>`)}
    <div class="sx-row"><button onClick=${onNo}>やめる</button><button class="primary" onClick=${onYes}>${asking.yes}</button></div></section></div>`;
}
export const askNew = (go) => ({ title: '新しく始めますか？', yes: '上書きして始める', lines: ['いまの自動保存は上書きされます（手動枠は残ります）。'], go });
// now / next は「名前・状況」の短い文
export const askLoad = (now, next, go) => ({ title: '読み込みますか？', yes: '置き換えて読み込む', go,
  lines: [`いまの自動保存：${now}`, `読み込む内容：${next}`, '自動保存が読み込む内容に置き換わります（手動枠は残ります）。'] });
