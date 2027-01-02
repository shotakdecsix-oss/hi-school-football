import {useMusicScene} from './sound.js';
import {screenScene} from './bgmScenes.js';
import {proCrowd} from './matchLevel.js';
// Jリーグモードの画面の土台: 状態・別セーブ（hsf-pro）・画面の切り替え。高校のセーブは読むだけ。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newPro, setSetup, advanceWeek, advanceCup, ownRank } from '../sim/pro/state.js';
import { Cups } from './proCup.js';
import { Records } from './proRecords.js';
import { prepareMatch } from '../sim/pro/match.js';
import { createProStore, PRO_SLOTS } from '../sim/pro/store.js';
import { exportPro, exportName, readProFile } from '../sim/pro/save.js';
import { ROUNDS, divisionName } from '../sim/pro/consts.js';
import { Setup } from './proSetup.js';
import { ModeNav, HeadRow, GearMenu } from './bars.js';
import { LineIcon } from './lineIcon.js';
import { Home, Roster, Standings } from './proScreens.js';
import { ProTactics } from './proTactics.js';
import { UnsavedMark } from './tactics.js';
import { hasStartingEleven } from '../sim/friendly.js';
import { fatigueShown } from './fatigueShown.js';
import { MatchView } from './proMatch.js';
import { proVs } from './vsClub.js';
import { DiagInfo } from './diag.js';
import { Offseason } from './proOff.js';
import { TOP_URL, entryOf, dropEntry, autoSave, ConfirmReplace, askNew, askLoad } from './topEntry.js';

const store = createProStore();
fatigueShown.on = false; // Jには蓄積疲労が無い
// トップ画面からの入口（?go=new|continue|load）。指定が無いときはトップ画面へ
const GO = entryOf(globalThis.location?.search ?? '');
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };
// 左ナビの順は規格どおり ホーム・選手・戦術・大会・その他
const TABS = [['home', 'home', 'ホーム'], ['roster', 'player', '選手'], ['tactics', 'instr', '戦術'], ['table', 'table', '順位'], ['cup', 'cups', 'カップ'], ['records', 'report', '記録']];

function Saves({ state, onLoad, onClose, onChanged }) {
  const [list, setList] = useState(null), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState('');
  const picker = useRef(null);
  const refresh = () => store.list().then(setList).catch((e) => { setList([]); setNotice(e.message); });
  useEffect(() => { refresh(); }, []);
  const run = async (key, needsConfirm, work) => {
    if (needsConfirm && confirm !== key) { setConfirm(key); return; }
    setConfirm('');
    try { await work(); } catch (e) { setNotice(e.message); }
  };
  const download = () => run('', false, async () => {
    const url = URL.createObjectURL(await exportPro(state)), link = document.createElement('a');
    link.href = url; link.download = exportName(state); link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  const pick = (e) => {
    const file = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (file) run('', false, async () => onLoad(await readProFile(file)));
  };
  return html`<div class="pro-overlay"><section class="card sx-saves"><header><h2>セーブ</h2><button onClick=${onClose}>閉じる</button></header>
    ${[...PRO_SLOTS, 'auto0', 'auto1'].map((id) => { const e = list?.find((s) => s.id === id); return html`<div class="sx-slot" key=${id}><strong>${SLOT_NAMES[id]}</strong>
      <span>${!e ? '空き' : e.unusable ? (e.newer ? '新しい版のセーブ（使えません）' : `使えない版（版${e.schema}）`) : `${e.name} ・ ${e.season}季 ${e.round}/${ROUNDS}節`}</span>
      ${state && PRO_SLOTS.includes(id) && !e?.unusable ? html`<button onClick=${() => run(`save:${id}`, !!e, async () => { await store.save(state, id, e?.revision ?? null); setNotice(`${SLOT_NAMES[id]}に保存しました`); refresh(); })}>${confirm === `save:${id}` ? '上書きする' : '保存'}</button>` : null}
      ${e && !e.unusable ? html`<button onClick=${() => run('', false, async () => onLoad(await store.load(id)))}>読み込む</button>` : null}
      ${e ? html`<button onClick=${() => run(`del:${id}`, true, async () => { await store.remove(id); refresh(); onChanged(); })}>${confirm === `del:${id}` ? '本当に削除' : '削除'}</button>` : null}</div>`; })}
    <input ref=${picker} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${pick}/>
    <div class="sx-row">${state ? html`<button onClick=${download}>ファイルへ書き出す</button>` : null}<button onClick=${() => picker.current.click()}>ファイルから読む</button></div>
    <p role="status">${notice}</p><${DiagInfo}/></section></div>`;
}

function App() {
  const [screen, setScreen] = useState(GO === 'new' ? 'setup' : 'boot'), [state, setState] = useState(null);
  const [prepared, setPrepared] = useState(null), [mode, setMode] = useState('watch');
  const [saves, setSaves] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('');
  const [savingSetup, setSavingSetup] = useState(false);
  const [draft, setDraft] = useState(null); // 戦術の保存前の編集（高校の tacticDraft と同じ。再読み込み・別のキャリアで消える）
  const [question, setQuestion] = useState(null), dialog = useRef(null);
  useEffect(() => { if (question) dialog.current.showModal(); }, [question]);
  const [asking, setAsking] = useState(null); // 自動保存を上書きする前の確認
  const current = useRef(null), saving = useRef(Promise.resolve());
  useEffect(() => {
    dropEntry();
    if (!GO) location.replace(TOP_URL);
    else if (GO === 'load') setSaves(true);
    else if (GO === 'continue') store.latest().then(({ state: s, recovered }) => { resume(s); if (recovered) setNotice('1つ前の自動保存から再開'); }).catch((e) => setError(e.message));
  }, []);
  async function commit(next) {
    current.current = next; setState(next);
    try { saving.current = store.save(next); await saving.current; setNotice('✓保存'); }
    catch (e) { setNotice(''); setError(`自動保存できませんでした：${e.message}`); }
  }
  const guard = (fn) => (...args) => { try { setError(''); return fn(...args); } catch (e) { setError(e.message); } };
  const resume = (s) => { current.current = s; setState(s); setDraft(null); setPrepared(null); setScreen('home'); };
  // 新しいキャリアは自動保存を上書きするので、先に確かめる
  const start = guard((seed, options) => {
    const s = newPro(seed, options), go = () => { resume(s); commit(s); };
    autoSave(store).then((has) => { if (has) setAsking(askNew(go)); else go(); });
  });
  // 読み込みも自動保存を置き換えるので確かめる。やめると読み込みの一覧に戻る
  const label = (name, season, round) => `${name} ・ ${season}季 ${round}/${ROUNDS}節`;
  const load = async (s) => {
    const go = async () => { setSaves(false); resume(s); await commit(s); }, now = await autoSave(store);
    if (now) setAsking(askLoad(now.unknown ? '確認できません' : label(now.name, now.season, now.round), label(s.club.name, s.season, s.round), go)); else await go();
  };
  // カップ戦はリーグ戦の前（同じ週）。カップ戦が済んでもホームに戻り、続けてリーグ戦を選ぶ
  const finish = guard((result) => { const s = result.cup ? advanceCup(current.current, result) : advanceWeek(current.current, result); setPrepared(null); setScreen('home'); commit(s); });
  // 下書きを残したまま失敗できるよう、保存の成功後に反映する。成否を返す
  const setup = async (value) => {
    setSavingSetup(true);
    try {
      setError('');
      const next = setSetup(current.current, value);
      saving.current = store.save(next);
      await saving.current;
      current.current = next; setState(next); setNotice('✓保存');
      return true;
    } catch (e) { setError(`自動保存できませんでした：${e.message}`); return false; }
    finally { setSavingSetup(false); }
  };
  // 未保存の戦術があるまま試合・総括へ進むときの確認（高校の draftGate と同じ）。true なら進んでよい
  const draftGate = async () => {
    if (!draft) return true;
    const complete = hasStartingEleven(draft.setup.selection);
    const v = await new Promise((resolve) => setQuestion({ complete, resolve }));
    if (v === 'discard') { setDraft(null); return true; }
    if (v !== 'save') return false;
    const { selection, benchPos, ...rest } = draft.setup;
    if (!await setup({ ...rest, starters: selection.slice(0, 11), bench: selection.slice(11).filter(Boolean) })) return false;
    setDraft(null); return true;
  };
  const answer = (value) => { question?.resolve(value); setQuestion(null); dialog.current.close(); };
  const startMatch = guard((m, cup) => { setPrepared(prepareMatch(current.current, { cup })); setMode(m); setScreen('match'); });
  const play = async (m, cup = false) => { if (await draftGate()) startMatch(m, cup); };
  const seasonEnd = async () => { if (await draftGate()) setScreen('off'); };
  const nextSeason = guard((make) => { const s = make(); resume(s); commit(s); });
  // タイトルへ = トップ画面へ（保存の書き込みが終わってから移る）
  const title = () => { saving.current.catch(() => {}).then(() => { location.href = TOP_URL; }); };
  useMusicScene(screenScene('pro',screen));
  const inClub = state && !['boot', 'setup', 'match', 'off'].includes(screen);

  return html`<main class=${`sx pro screen-${screen}`}>
    ${inClub ? html`<${ModeNav} current=${screen} onSelect=${setScreen} items=${TABS.map(([id, icon, label]) => ({ id, label, disabled: savingSetup, icon: html`<${LineIcon} name=${icon}/>`, mark: id === 'tactics' && draft ? html`<${UnsavedMark}/>` : null }))}/>` : null}
    ${inClub ? html`<${HeadRow} slot=${true} right=${html`<small class="bar-state" role="status">${notice}</small><${GearMenu}><button type="button" disabled=${savingSetup} onClick=${() => setSaves(true)}><${LineIcon} name="save"/> セーブ</button><button type="button" onClick=${title}><${LineIcon} name="flag"/> タイトル</button></${GearMenu}>`}><strong>${state.club.name}</strong>
      <span class="pro-season">${divisionName(state.club.level)}${state.round ? ` ${ownRank(state)}位` : ''} <progress max=${ROUNDS} value=${state.round} aria-label=${`${state.round}/${ROUNDS}節`}/></span></${HeadRow}>` : null}
    ${error ? html`<p class="sx-error" role="alert">${error} <button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'boot' ? html`<div class="sx-body">${error ? html`<button onClick=${title}>タイトル</button>` : html`<p class="loading">読み込み中…</p>`}</div>` :
      screen === 'setup' ? html`<${Setup} onStart=${start} onBack=${title}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} crowd=${proCrowd(state, prepared)} clubName=${state.club.name} mode=${mode} intro=${mode === 'skip' ? null : proVs(state, prepared)} intervene onFinish=${finish} onBack=${() => setScreen('home')}/>` :
      screen === 'tactics' ? html`<${ProTactics} state=${state} busy=${savingSetup} draft=${draft} onDraft=${setDraft} onSetup=${setup}/>` :
      screen === 'roster' ? html`<${Roster} state=${state}/>` :
      screen === 'table' ? html`<${Standings} state=${state}/>` :
      screen === 'cup' ? html`<${Cups} state=${state}/>` :
      screen === 'records' ? html`<${Records} state=${state}/>` :
      screen === 'off' ? html`<${Offseason} state=${state} onStart=${nextSeason}/>` :
      html`<${Home} state=${state} onPlay=${play} onTactics=${() => setScreen('tactics')} onSeasonEnd=${seasonEnd}/>`}
    ${saves ? html`<${Saves} state=${screen === 'boot' ? null : state} onClose=${() => { setSaves(false); if (screen === 'boot') title(); }} onChanged=${() => {}}
      onLoad=${load}/>` : null}
    <dialog ref=${dialog} aria-label="操作の確認" onCancel=${(e) => { e.preventDefault(); answer(false); }}>
      ${question ? html`<h2>操作の確認</h2><p><${UnsavedMark}/> 戦術に未保存の変更があります。${question.complete ? '' : html`<br/>スタメン11人がそろわないため保存できません。`}</p>
        <div class="actions"><button onClick=${() => answer(false)}>戻る</button><button onClick=${() => answer('discard')}>破棄して進む</button><button class="primary" disabled=${!question.complete} onClick=${() => answer('save')}>今の戦術に保存して進む</button></div>` : null}
    </dialog>
    ${asking ? html`<${ConfirmReplace} asking=${asking} onNo=${() => setAsking(null)} onYes=${() => { setAsking(null); asking.go(); }}/>` : null}
  </main>`;
}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());
