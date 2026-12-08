// 県データの読み込みと参照（B92）。読むのは新規開始とセーブを開くときだけ（ui/app.js）。試合のワーカーでは使わない。
// 神奈川は既定の県として最初から読み込み済み（旧セーブ・既存の試験はそのまま動く）。
import { prefInfo, isPrefCode } from '../data/prefs/index.js';
import { PREF as KANAGAWA_PREF } from '../data/prefs/kanagawa.js';

export const DEFAULT_PREF = 'kanagawa';
const loaded = new Map([[DEFAULT_PREF, KANAGAWA_PREF]]);
const pending = new Map();
export function loadPref(code = DEFAULT_PREF) {
  if (loaded.has(code)) return Promise.resolve(loaded.get(code));
  if (!prefInfo(code)?.detail) return Promise.reject(new Error('この都道府県の詳細データはまだありません'));
  if (!pending.has(code)) pending.set(code, import(`../data/prefs/${code}.js`).then(m => {
    loaded.set(code, m.PREF); pending.delete(code); return m.PREF;
  }, e => { pending.delete(code); throw e; }));
  return pending.get(code);
}
export const isPrefLoaded = code => loaded.has(code);
// 自県（無ければ神奈川）
export const prefCode = state => state?.meta?.start?.pref || DEFAULT_PREF;
// 学校の県。他県の学校は school.pref。自校の旧来の area:'kanagawa' は県として読み替える（書き換えない）。
export const schoolPref = (state, school) => school?.pref || (isPrefCode(school?.area) ? school.area : prefCode(state));
// 読み込み済みの県データ（状態または県コード）。未読み込みは例外（loadPref を先に）。
export function prefData(of) {
  const code = typeof of === 'string' ? of : prefCode(of), data = loaded.get(code);
  if (!data) throw new Error(`都道府県のデータ（${code}）が読み込まれていません`);
  return data;
}
// 県データと大会名から、地域大会の略称を引く（画面の略称用。状態が無い場面）
export const regionalShort = comp => [...loaded.values()].find(p => p.regionalCup?.name === comp?.name)?.regionalCup.short || null;
