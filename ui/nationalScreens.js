// 日本代表監督モードの画面: 開始（プール選択・監督名）と招集。説明は「？」・数はゲージにして見える字を減らす。
import { html, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { Gauge } from './proParts.js';
import { overall } from '../sim/success/player.js';
import { poolProblem, buildPool, POOL_LABEL } from '../sim/national/pool.js';
import { ruleOf, squadProblem, pickBlock, autoCall, randomCall, randomCallProblem, RANDOM_CALL_QUOTAS } from '../sim/national/squad.js';
import { shirtNumbers } from '../sim/national/shirt.js';
import { cardById } from '../sim/national/cards.js';
import { formContext, seriesPlayers } from '../sim/national/cycle.js';
import { formArrow, formPercent } from './playerLabel.js';
import { Portrait } from './portrait.js';
import { Help } from './proParts.js';
import { PlayerOverlay, POS_TABS, originMark, originName } from './nationalPlayers.js';
import { NationalBanner, NationalCrest } from './nationalArt.js';
import { usePlayerPreview, PlayerPreviewDialog } from './playerCard.js';

// 各プールの絵・短い名前。success は殿堂の選手（H-4）。
const POOLS = [['success', 'crown', '殿堂'], ['history', 'cups', '歴代'], ['both', 'team', '両方']];
// 選べない理由（開始できないプール）。null なら選べる。
export const poolWhy = (mode, successPlayers) => {
  try { buildPool(mode, successPlayers); return null; } catch (e) { return e.message; }
};

export function StartScreen({ successPlayers, canContinue, onStart, onContinue, onLoad, onHall, onBack }) {
  const [mode, setMode] = useState('history'), [name, setName] = useState('監督'), [tried, setTried] = useState('');
  const why = poolWhy(mode, successPlayers);
  return html`<div class="sx-body nat-start-screen">
    <${NationalBanner} title="日本代表 開始設定"/>
    <${Help}>殿堂に登録した選手で始められます（GKが足りない分は歴代のGKで補い、印は「補」）。始めたあとはプールも、殿堂に足した選手も変わりません（次の新規開始から）。<//>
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
      <button onClick=${onHall}><${LineIcon} name="crown"/>殿堂</button>
      <button onClick=${onBack}>戻る</button></div></div>`;
}

const TABS = [...POS_TABS, ['選出済み', null]];
const CALL_LABEL = { friendly: '親善試合', qual: 'W杯予選', ac: 'アジアカップ', wc: 'W杯' };
// 招集: kind = 窓・大会の種類（人数の決まり）。initial = 最初に選ばれている名簿。savedIds = 確定済みの名簿（あれば「確定済み」と出す）。onBack は途中の招集のときだけ。
export function CallScreen({ state, players, kind = 'friendly', lotKey, initial, savedIds = null, onConfirm, onBack }) {
  const quick = usePlayerPreview();
  const [picked, setPicked] = useState(initial ?? []), [tab, setTab] = useState(0), [error, setError] = useState(''), [peek, setPeek] = useState(null);
  const [method, setMethod] = useState('auto'), [draw, setDraw] = useState(0);
  const [sortForm, setSortForm] = useState(false);
  const candidates = seriesPlayers(state, players);
  const rule = ruleOf(state.pool, kind), byId = new Map(candidates.map((p) => [p.id, p]));
  const problem = squadProblem(state.pool, picked, kind), saved = !!savedIds && savedIds.join() === picked.join();
  const randomProblem = method === 'random' ? randomCallProblem(state.pool) : null;
  const rows = TABS[tab][1] ? candidates.filter((p) => TABS[tab][1].includes(p.play.mainPosition)) : picked.map((id) => byId.get(id));
  const sorted = [...rows].sort((a, b) => (sortForm ? b.play.cond.form - a.play.cond.form : 0) || overall(b) - overall(a) || a.id.localeCompare(b.id));
  const numbers = shirtNumbers(picked.map((id) => byId.get(id))); // 招集した中では重ならない番号（未招集は元の番号）
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const confirm = async () => { try { setError(''); await onConfirm(picked); } catch (e) { setError(e.message); } };
  const build = () => {
    setError('');
    if (method === 'auto') setPicked(autoCall(state.pool, kind, formContext(state)));
    else {
      const ids = randomCall(state.pool, kind, { seed: state.seed, key: lotKey, draw });
      if (!ids) return;
      setPicked(ids);
      setDraw(draw + 1);
    }
    setTab(TABS.length - 1);
  };
  return html`<div class="sx-body nat-call"><div>
    <div class="nat-tabs" role="tablist"><${NationalCrest} size=${28}/><b class="nat-kind">${CALL_LABEL[kind]}の招集</b>${TABS.map(([label], i) => html`<button key=${label} role="tab" aria-selected=${tab === i} aria-pressed=${tab === i} onClick=${() => setTab(i)}>${label}</button>`)}</div>
    <button class="nat-form-sort" aria-pressed=${sortForm} onClick=${() => setSortForm(!sortForm)}>調子順</button>
    <div class="nat-list">${sorted.map((p) => {
      const on = picked.includes(p.id), block = on ? null : pickBlock(state.pool, picked, p.id, kind), card = cardById(p.id);
      return html`<div key=${p.id} class="nat-line-row"><button class="nat-peek-btn" aria-label=${`${p.name.join(' ')}の能力`} onClick=${() => setPeek(p.id)}><${Portrait} player=${p} size=${28}/></button><button class="nat-row" ...${quick.bind(p,{number:numbers.get(p.id) ?? p.play.no,level:(overall(p)/10).toFixed(1)})} aria-pressed=${on} aria-disabled=${block ? 'true' : 'false'} title=${block ?? ''}
        onClick=${() => { if (!block) toggle(p.id); }}><span>${numbers.get(p.id) ?? p.play.no}</span><span>${p.name.join(' ')}</span><span>${p.play.mainPosition}</span>
        <small title=${originName(p, state.pool.mode)}>${originMark(p, state.pool.mode)}</small><span title=${`調子 ${formPercent(p)}%`} aria-label=${`調子 ${formPercent(p)}%`}>${formArrow(p)}</span><${Gauge} ovr=${overall(p)}/><${LineIcon} name=${on ? 'check' : block ? 'lock' : 'plus'}/></button></div>`;
    })}</div></div>
    <aside class="nat-side"><div class="nat-call-summary">
      <div class=${`nat-count${problem ? '' : ' ok'}`} role="status" aria-label=${`${picked.length}人。${problem ?? '確定できます'}`}>${picked.length}<small>/${rule.min === rule.max ? rule.min : `${rule.min}-${rule.max}`}</small></div>
      <${Help}>ランダムはGK3・DF8・MF8・FW7。各枠に入る人の重複のない組み合わせを等確率で選び、その枠のカードを1枚引きます。複数の枠に入れる人は、重複を避ける条件の影響を受けます。能力・年代で重みは付けません。選び直して同じ名簿になることもあります。<//></div>
      <div class=${`nat-meter${problem ? '' : ' ok'}`} aria-hidden="true"><i style=${{ width: `${Math.min(100, (picked.length / rule.min) * 100)}%` }}/></div>
      <dl class="nat-call-quotas" aria-label="選出人数とランダム選出の枠数">${POS_TABS.map(([group, positions]) => html`<div key=${group}>
        <dt>${group}</dt><dd>${picked.filter((id) => positions.includes(byId.get(id).play.mainPosition)).length}/${RANDOM_CALL_QUOTAS[group]}</dd>
      </div>`)}</dl>
      ${problem ? html`<small class="nat-why">${problem}</small>` : null}
      <div class="nat-call-method" role="group" aria-label="招集の選び方">
        <button aria-pressed=${method === 'auto'} aria-label="おまかせ（上位から）" onClick=${() => setMethod('auto')}>おまかせ<small>上位から</small></button>
        <button aria-pressed=${method === 'random'} onClick=${() => setMethod('random')}>ランダム選出</button>
      </div>
      <button disabled=${!!randomProblem} onClick=${build}><${LineIcon} name=${method === 'random' ? 'transfer' : 'team'}/> ${method === 'random' && draw ? '選び直す' : '候補を作る'}</button>
      ${randomProblem ? html`<small class="nat-why" role="status">${randomProblem}</small>` : null}
      <button class="primary" disabled=${!!problem || saved} onClick=${confirm}><${LineIcon} name=${saved ? 'check' : 'save'}/> ${saved ? '確定済み' : '確定'}</button>
      <div class="nat-call-actions">
        ${picked.length ? html`<button aria-label="全部はずす" title="全部はずす" onClick=${() => setPicked([])}><${LineIcon} name="trash"/></button>` : null}
        ${onBack ? html`<button onClick=${onBack}>戻る</button>` : null}
      </div>
      ${error ? html`<small class="sx-error" role="alert">${error}</small>` : null}</aside>
    ${peek ? html`<${PlayerOverlay} mode=${state.pool.mode} players=${players} id=${peek} numbers=${numbers} onPick=${setPeek} onClose=${() => setPeek(null)} actions=${(p) => {
      const on = picked.includes(p.id), block = on ? null : pickBlock(state.pool, picked, p.id, kind);
      return html`<button class=${on ? '' : 'primary'} disabled=${!!block} onClick=${() => toggle(p.id)}><${LineIcon} name=${on ? 'check' : block ? 'lock' : 'plus'}/> ${on ? '外す' : block ?? '招集する'}</button>`;
    }}/>` : null}<${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/></div>`;
}
