// 日本代表監督モードの画面: 開始（プール選択・監督名）と招集。説明は「？」・数はゲージにして見える字を減らす。
import { html, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { Gauge } from './proParts.js';
import { overall } from '../sim/success/player.js';
import { poolProblem, buildPool, POOL_LABEL } from '../sim/national/pool.js';
import { ruleOf, squadProblem, pickBlock, autoCall, randomCall } from '../sim/national/squad.js';
import { shirtNumbers } from '../sim/national/shirt.js';
import { cardById } from '../sim/national/cards.js';
import { Portrait } from './portrait.js';
import { Help } from './proParts.js';
import { PlayerOverlay, POS_TABS } from './nationalPlayers.js';

// 各プールの絵・短い名前。サクセスの選手は D-6（殿堂）で渡される。
const POOLS = [['success', 'player', 'サクセス'], ['history', 'cups', '歴代'], ['both', 'team', '両方']];
// 選べない理由（開始できないプール）。null なら選べる。
export const poolWhy = (mode, successPlayers) => {
  try { buildPool(mode, successPlayers); return null; } catch (e) { return e.message; }
};

export function StartScreen({ successPlayers, canContinue, onStart, onContinue, onLoad, onBack }) {
  const [mode, setMode] = useState('history'), [name, setName] = useState('監督'), [tried, setTried] = useState('');
  const why = poolWhy(mode, successPlayers);
  return html`<div class="sx-body nat-start-screen">
    <${Help}>サクセスの選手は殿堂から来ます（準備中）。始めたあとはプールの種類を変えられません。<//>
    <div class="nat-pools" role="group" aria-label="選手プール">${POOLS.map(([id, icon, label]) => {
      const reason = poolWhy(id, successPlayers);
      return html`<button key=${id} class="nat-pool" aria-pressed=${mode === id} aria-disabled=${reason ? 'true' : 'false'} title=${POOL_LABEL[id]}
        onClick=${() => { setTried(reason ?? ''); if (!reason) setMode(id); }}><${LineIcon} name=${reason ? 'lock' : icon}/><strong>${label}</strong></button>`;
    })}</div>
    ${tried || why ? html`<p class="nat-why" role="status"><${LineIcon} name="lock"/> ${tried || why}</p>` : null}
    <div class="nat-start"><label for="nat-name" class="nat-label"><${LineIcon} name="player"/></label>
      <input id="nat-name" value=${name} maxlength="12" aria-label="監督名" onInput=${(e) => setName(e.currentTarget.value)}/>
      <button class="primary" disabled=${!!why || !name.trim()} onClick=${() => onStart({ mode, managerName: name })}>開始</button>
      <button disabled=${!canContinue} onClick=${onContinue}>続きから</button><button onClick=${onLoad}>読み込む</button>
      <button onClick=${onBack}>戻る</button></div></div>`;
}

const TABS = [...POS_TABS, ['✓', null]];
const CALL_LABEL = { friendly: '親善', qual: 'W杯予選', ac: 'アジアカップ', wc: 'W杯' };
// 招集: kind = 窓・大会の種類（人数の決まり）。initial = 最初に選ばれている名簿。savedIds = 確定済みの名簿（あれば「確定済み」と出す）。onBack は途中の招集のときだけ。
export function CallScreen({ state, players, kind = 'friendly', lotKey, initial, savedIds = null, onConfirm, onBack }) {
  const [picked, setPicked] = useState(initial ?? []), [tab, setTab] = useState(0), [error, setError] = useState(''), [peek, setPeek] = useState(null);
  const [method, setMethod] = useState('auto'), [draw, setDraw] = useState(0);
  const rule = ruleOf(state.pool, kind), byId = new Map(players.map((p) => [p.id, p]));
  const problem = squadProblem(state.pool, picked, kind), saved = !!savedIds && savedIds.join() === picked.join();
  const rows = TABS[tab][1] ? players.filter((p) => TABS[tab][1].includes(p.play.mainPosition)) : picked.map((id) => byId.get(id));
  const sorted = [...rows].sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
  const numbers = shirtNumbers(picked.map((id) => byId.get(id))); // 招集した中では重ならない番号（未招集は元の番号）
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const confirm = async () => { try { setError(''); await onConfirm(picked); } catch (e) { setError(e.message); } };
  const select = (nextMethod) => {
    setMethod(nextMethod);
    setError('');
    if (nextMethod === 'auto') {
      setPicked(autoCall(state.pool, kind));
      return;
    }
    let nextDraw = draw;
    let ids;
    do {
      ids = randomCall(state.pool, kind, { seed: state.seed, key: lotKey, draw: nextDraw++ });
    } while (nextDraw - draw < 8 && ids.length === picked.length && ids.every((id) => picked.includes(id)));
    setDraw(nextDraw);
    setPicked(ids);
    setTab(TABS.length - 1);
  };
  return html`<div class="sx-body nat-call"><div>
    <div class="nat-tabs" role="tablist"><b class="nat-kind">${CALL_LABEL[kind]}</b>${TABS.map(([label], i) => html`<button key=${label} role="tab" aria-pressed=${tab === i} onClick=${() => setTab(i)}>${label}</button>`)}</div>
    <div class="nat-list">${sorted.map((p) => {
      const on = picked.includes(p.id), block = on ? null : pickBlock(state.pool, picked, p.id, kind), card = cardById(p.id);
      return html`<div key=${p.id} class="nat-line-row"><button class="nat-peek-btn" aria-label=${`${p.name.join(' ')}の能力`} onClick=${() => setPeek(p.id)}><${Portrait} player=${p} size=${28}/></button><button class="nat-row" aria-pressed=${on} aria-disabled=${block ? 'true' : 'false'} title=${block ?? ''}
        onClick=${() => { if (!block) toggle(p.id); }}><span>${numbers.get(p.id) ?? p.play.no}</span><span>${p.name.join(' ')}</span><span>${p.play.mainPosition}</span>
        <small>${card ? card.wc : '★'}</small><${Gauge} ovr=${overall(p)}/><${LineIcon} name=${on ? 'check' : block ? 'lock' : 'plus'}/></button></div>`;
    })}</div></div>
    <aside class="nat-side"><div class=${`nat-count${problem ? '' : ' ok'}`} role="status" aria-label=${`${picked.length}人。${problem ?? '確定できます'}`}>${picked.length}<small>/${rule.min === rule.max ? rule.min : `${rule.min}-${rule.max}`}</small></div>
      <div class=${`nat-meter${problem ? '' : ' ok'}`} aria-hidden="true"><i style=${{ width: `${Math.min(100, (picked.length / rule.min) * 100)}%` }}/></div>
      ${problem ? html`<small class="nat-why">${problem}</small>` : null}
      <button class="primary" disabled=${!!problem || saved} onClick=${confirm}><${LineIcon} name=${saved ? 'check' : 'save'}/> ${saved ? '確定済み' : '確定'}</button>
      <div class="nat-call-method" role="group" aria-label="招集の選び方">
        <button aria-pressed=${method === 'auto'} title="点数の高い順" onClick=${() => select('auto')}>おまかせ</button>
        <button aria-pressed=${method === 'random'} title="ポジションごとの抽選" onClick=${() => { if (method !== 'random') select('random'); }}>ランダム</button>
      </div>
      ${method === 'random' ? html`<button onClick=${() => select('random')}>選び直す</button>` : null}
      ${picked.length ? html`<button aria-label="全部はずす" onClick=${() => setPicked([])}><${LineIcon} name="trash"/></button>` : null}
      ${onBack ? html`<button aria-label="戻る" onClick=${onBack}>戻る</button>` : null}
      ${error ? html`<small class="sx-error" role="alert">${error}</small>` : null}</aside>
    ${peek ? html`<${PlayerOverlay} players=${players} id=${peek} numbers=${numbers} onPick=${setPeek} onClose=${() => setPeek(null)} actions=${(p) => {
      const on = picked.includes(p.id), block = on ? null : pickBlock(state.pool, picked, p.id, kind);
      return html`<button class=${on ? '' : 'primary'} disabled=${!!block} onClick=${() => toggle(p.id)}><${LineIcon} name=${on ? 'check' : block ? 'lock' : 'plus'}/> ${on ? '外す' : block ?? '招集する'}</button>`;
    }}/>` : null}</div>`;
}
