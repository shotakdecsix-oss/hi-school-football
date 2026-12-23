import {fatigueShown} from './fatigueShown.js';
import { html, useState } from './vendor/preact-htm.js';
import { substitutionReadout } from '../sim/matchReadout.js';
import { slotPositions } from '../sim/friendly.js';
import { primaryPosition, roleAbilityKeys } from '../sim/players.js';
import { AB } from '../engine/abil.js';
import { starsLabel } from '../sim/playerPresentation.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Portrait } from './portrait.js';
import { PlayerLabel, LabelHelpLink, formArrow } from './playerLabel.js';
import { TRAITS } from '../data/traits.js';
import {INJURY_LABEL} from '../sim/matchEvents.js';
import {matchTimeLabel} from '../sim/matchClock.js';
import {SwapPanel,Reservations} from './swapPanel.js';

const pct = n => n === undefined ? '―' : `${n}%`;
export function Fitness({ value, detailed = false, compact = false }) {
  return html`<div class=${`sub-fitness${compact ? ' compact' : ''}`} data-tone=${value?.tone || 'unknown'}>
    <div class="sub-fitness-label"><span>試合中の体力</span><b>${pct(value?.percent)}</b>${detailed && value ? html`<small>消耗 ${value.spent}%</small>` : null}</div>
    <div class="sub-fitness-track" role="progressbar" aria-label="試合中の体力" aria-valuenow=${value?.percent} aria-valuemin="0" aria-valuemax="100" aria-valuetext=${value ? `残り${value.percent}%、消耗${value.spent}%` : '未取得'}><span style=${{ width: `${value?.percent ?? 0}%` }}/></div>
    ${detailed ? value ? html`<dl class="sub-effects"><div><dt>最高速度</dt><dd>${value.speed}%</dd></div><div><dt>加速</dt><dd>${value.acceleration}%</dd></div></dl><small class="muted">体力100%時の上限との比較。消耗で判断・精度・守備も低下します。</small>` : html`<small>体力情報を取得できませんでした</small>` : null}
  </div>`;
}
// 負傷交代など、候補を選ぶ場面の1行説明: 本職・その位置の適性・その位置で大事な能力3つ（選手ラベルが出さないぶんだけ）
export function CandidateFacts({ person, position }) {
  if (!person) return html`<small class="cand-facts">能力情報なし</small>`;
  const keys = (roleAbilityKeys(position) || []).slice(0, 3);
  return html`<small class="cand-facts">本職 ${primaryPosition(person)} · ${position}適性 ${person.play.pos?.[position] ?? '―'}/20 · ${keys.map(k => `${ABILITY_LABELS[k]} ${(person.play.ab[AB[k]] / 10).toFixed(1)}`).join(' · ')}</small>`;
}
function PlayerCard({ row, person, rating, position, title, onChoose, stats }) {
  if (!row) return html`<section class="sub-player-card"><h3>${title}</h3><p>選べる選手がいません</p></section>`;
  const p = row.player, main = person ? primaryPosition(person) : '―';
  const keys = [...new Set([...roleAbilityKeys(position), 'SPD', 'STM'])];
  const ability = key => person ? person.play.ab[AB[key]] / 10 : p.ab?.[AB[key]];
  const traits = TRAITS.filter(t => (person?.play.traits || p.traits || []).includes(t.id));
  return html`<section class="sub-player-card">
    <div class="sub-card-title"><h3>${title}</h3><button onClick=${onChoose}>選び直す</button></div>
    <div class="sub-identity">${person ? html`<${Portrait} player=${person}/>` : html`<span class="sub-number">${p.no}</span>`}<div><b><${PlayerLabel} player=${person||p} name=${`${p.no} ${p.name}`}/></b><small>${person?.grade ? `${person.grade}年 · ` : ''}${main} · ${starsLabel(rating?.stars)}${row.card === 2 ? ' · 退場' : row.card === 1 ? ' · 警告1枚' : ''}${row.used ? ' · 予約・出場済' : ''}</small></div></div>
    <${Fitness} value=${row.fitness} detailed=${true}/>
    <dl class="sub-facts"><div><dt>今回の出場</dt><dd>${row.minutes}分</dd></div><div><dt>${position}適性</dt><dd>${person?.play.pos?.[position] ?? p.pos?.[position] ?? '―'}/20</dd></div>
      ${fatigueShown.on ? html`<div><dt>試合前の疲労</dt><dd>${person ? Math.round(person.play.cond.fatigue) : '―'}/100</dd></div>` : null}<div><dt>調子</dt><dd>${person ? formArrow(person) : '―'}</dd></div></dl>
    <p class="sub-match-stats">今回 ${row.goals}得点 · ${row.assists}アシスト · ${row.shots}シュート${main === 'GK' ? ` · ${row.saves}セーブ` : ''}</p>
    <h4>選手の能力 <small>20段階・消耗前</small></h4><dl class="sub-abilities">${keys.map(key => {
      const value = ability(key);
      return html`<div><dt>${ABILITY_LABELS[key]}</dt><dd class=${Number.isFinite(value) ? abilityValueClass(value) : null}>${Number.isFinite(value) ? value.toFixed(1) : '―'}</dd></div>`;
    })}</dl>
    ${traits.length ? html`<details><summary>スキル ${traits.length}件</summary>${traits.map(t => html`<p class="sub-trait"><b>${t.name}</b> ${t.desc}</p>`)}</details>` : null}
    ${stats ? html`<p class="muted">今季公式戦 ${stats.apps ?? 0}試合 · ${stats.min ?? 0}分 · ${stats.g ?? 0}得点 · ${stats.a ?? 0}アシスト</p>` : null}
  </section>`;
}

export function SubstitutionPanel({ session, view, persons, ratings, stats, slot, bench, onSlot, onBench, onReserve, onSwap, onCancel, onDone, canIntervene, onBack, error }) {
  const [mode, setMode] = useState('sub'), [list, setList] = useState('current'),[order,setOrder]=useState('aptitude'),[staged,setStaged]=useState([]),[deciding,setDeciding]=useState(false);
  const data = substitutionReadout(view?.input || session.input, view?.frame, view?.events || []);
  const out = data.current[slot], incoming = data.bench[bench], position = slotPositions(session.input.teams[0].formation,session.input.teams[0].shape)[slot];
  const aptitude=row=>persons?.[row.id]?.play.pos?.[position]??row.player.pos?.[position]??0;
  const rows = list === 'current' ? data.current : [...data.bench].sort((a, b) => (order==='aptitude'?aptitude(b)-aptitude(a):0)||(ratings?.[b.id]?.stars ?? 0) - (ratings?.[a.id]?.stars ?? 0)||a.index-b.index);
  const limit = session.input.rules.subs + (view?.frame.half >= 3 && view.frame.half !== 5 ? 1 : 0);
  const used=data.changes.filter(c=>c.status!=='failed').length;
  const dup = staged.some(x => x.slot === slot || x.bench === bench);
  const reason = !canIntervene ? '停止中に交代できます（記録再生・PK戦・試合終了後を除く）' : !out ? '下げる選手を選んでください' : out.card === 2 ? '退場した選手の枠には交代できません' : out.out ? '負傷による離脱・交代処理中です' : out.pending ? 'この枠は交代予約中です' : !incoming || incoming.used ? '未出場の控えを選んでください' : dup ? 'この枠か控えは追加済みです' : used + staged.length >= limit ? '交代人数の上限です' : '';
  const labelFor = row => row?html`<${PlayerLabel} player=${persons?.[row.player.id]||row.player} name=${`${row.player.no} ${row.player.name}`} grade=${true}/>`:'選手情報なし';
  const stagedLabel = x => html`${labelFor(data.current[x.slot])} → ${labelFor(data.bench[x.bench])}`;
  const add = () => { setStaged([...staged, { slot, bench }]); setList('current'); };
  const decide = async () => { // 追加済みと、いま選んでいる組み合わせをまとめて予約 → 閉じて再開
    const todo = [...staged, ...(!reason ? [{ slot, bench }] : [])];
    setDeciding(true);
    try { for (const x of todo) { if (!(await onReserve(x.slot, x.bench))) return; } setStaged([]); onDone?.(); } finally { setDeciding(false); }
  };
  return html`<section class="substitution-panel" aria-label="選手交代">
    <header class="sub-toolbar"><div><b>選手交代 · ${view?matchTimeLabel(session.input.rules,view.events,view.frame.t,view.frame):'0:00'}${view?.frame.score ? ` · ${view.frame.score.join(' – ')}` : ''}</b><${LabelHelpLink}/><small>予約含む ${used}/${limit}人 · 通常${session.input.rules.subTimes}機会（HTを除く、延長は追加）</small></div>
      <div class="sub-mode" role="group" aria-label="操作の種類">${[['sub','交代'],['swap','入れ替え']].map(([key,text])=>html`<button aria-pressed=${mode===key} onClick=${()=>setMode(key)}>${text}</button>`)}</div><button onClick=${onBack}>観戦へ戻る</button></header>
    ${mode==='swap'?html`<${SwapPanel} data=${data} view=${view} persons=${persons} ratings=${ratings} canIntervene=${canIntervene} onReserve=${onSwap} onCancel=${onCancel} onDone=${onDone} onBack=${onBack} error=${error}/>`:html`<div class="sub-workbench"><section class="sub-roster" aria-label="交代する選手の一覧"><div class="sub-list-tabs">${[['current', '出場中'], ['bench', '控え']].map(([key, text]) => html`<button aria-pressed=${list === key} onClick=${() => setList(key)}>${text} ${key === 'current' ? data.current.length : data.bench.length}</button>`)}</div>
      ${list==='bench'?html`<label class="sub-list-sort">控えの順<select aria-label="控えの並び順" value=${order} onChange=${e=>setOrder(e.currentTarget.value)}><option value="aptitude">選んだ枠の適性</option><option value="stars">★が多い順</option></select></label>`:null}<div class="sub-roster-scroll">${rows.map(row => { const p = row.player, person = persons?.[p.id], selected = list === 'current' ? slot === row.slot : bench === row.index;
        const unavailable = list === 'current' ? row.card === 2 || row.out || row.pending : row.used;
        return html`<button class="sub-roster-row" aria-pressed=${selected} disabled=${unavailable} onClick=${() => { if (list === 'current') { onSlot(row.slot); setList('bench'); } else onBench(row.index); }}>
          <span class="sub-row-name"><b><${PlayerLabel} player=${person||p} name=${`${p.no} ${p.name}`}/></b><small>${person?.grade ? `${person.grade}年 · ` : ''}${list === 'current' ? slotPositions(session.input.teams[0].formation,session.input.teams[0].shape)[row.slot] : person ? primaryPosition(person) : '―'} · ${starsLabel(ratings?.[p.id]?.stars)}</small></span>
          ${unavailable ? html`<span class="sub-row-status">${list === 'current' ? row.card === 2 ? '退場' : row.out ? `${INJURY_LABEL[row.injury]}・離脱` : '予約中' : row.entered === null ? '予約・使用済' : '出場済'}</span>` : html`<div class="sub-row-bottom"><${Fitness} value=${row.fitness} compact=${true}/><small>${list === 'current' ? `${row.minutes}分${row.card === 1 ? ' · 警告' : ''}` : `${position} ${person?.play.pos?.[position] ?? p.pos?.[position] ?? '―'}/20`}</small></div>`}
        </button>`; })}</div></section>
      <div class="sub-detail"><div class="sub-comparison"><${PlayerCard} row=${out} person=${persons?.[out?.id]} rating=${ratings?.[out?.id]} position=${position} title="下げる選手" onChoose=${() => setList('current')} stats=${stats?.get(out?.id)}/><${PlayerCard} row=${incoming} person=${persons?.[incoming?.id]} rating=${ratings?.[incoming?.id]} position=${position} title="入れる控え" onChoose=${() => setList('bench')} stats=${stats?.get(incoming?.id)}/></div>
      <p class="sub-help">体力50%以下は交代の確認候補。残り時間・適性・警告も見て判断してください。${fatigueShown.on ? '試合中の体力と、試合前からの疲労は別です。' : ''}体力はハーフタイムなどに回復します。能力は選手の基礎値で、位置適性・調子・消耗による補正前です。</p>
      <${Reservations} data=${data} input=${view?.input || session.input} persons=${persons} onCancel=${onCancel} enabled=${canIntervene}/></div>
    </div>${staged.length ? html`<div class="sub-staged" role="status"><b>決定待ち</b>${staged.map((x, i) => html`<span>${stagedLabel(x)} <button aria-label="取り消し" onClick=${() => setStaged(staged.filter((_, j) => j !== i))}>✕</button></span>`)}</div>` : null}
    <footer class="sub-reserve"><div role=${error ? 'alert' : 'status'}>${error ? html`<span class="error">${error}</span><br/>` : null}${reason || html`${labelFor(out)} → ${labelFor(incoming)}（次の中断で交代）`}</div>
      <button onClick=${() => { setStaged([]); onBack(); }}>キャンセル</button>
      <button disabled=${!!reason || deciding} onClick=${add}>もう1人追加</button>
      <button class="primary" disabled=${deciding || !canIntervene || (!staged.length && !!reason)} onClick=${decide}>決定${staged.length + (!reason ? 1 : 0) > 1 ? `（${staged.length + (!reason ? 1 : 0)}人）` : ''}</button></footer>`}
  </section>`;
}
