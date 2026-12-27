import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { FORMATIONS } from '../data/formations.js';
import { normTactics } from '../data/tactics.js';
import { EV } from '../engine/consts.js';
import { aptitudeAtRole, currentRoles, slotPositions } from '../sim/friendly.js';
import { matchClockLabel, sentOffSlots } from '../sim/matchClock.js';
import { substitutionReadout } from '../sim/matchReadout.js';
import { LineupPitch, PlayerPin, TacticControls } from './tactics.js';
import { usePlayerPreview } from './playerCard.js';
import { PlayerHoldDetail } from './playerDetail.js';
import { lineupPoints } from './lineupCohesion.js';
import { LiveZoneEditor } from './liveZones.js';
import { LateModeBar, applyLateChoice } from './lateGame.js';
import { Reservations } from './swapPanel.js';
import { CandidateFacts, Fitness } from './substitutions.js';
import { PlayerLabel, LabelHelpLink } from './playerLabel.js';

const TABS = [['players','選手'], ['tactics','スタイル'], ['zones','配置'], ['queue','予約']];
// 試合に反映済みの指示（予約中の分は含まない）
export const appliedTactics = view => normTactics(view.input.changes.findLast(c => c.k === 0 && c.type === 'tac' && c.t <= view.frame.t)?.tactics ??
  view.input.teams[0].tactics);
export const liveTactics = view => view.lineupQueue?.tactics ? normTactics(view.lineupQueue.tactics) : appliedTactics(view);

export const benchName = (input, bench) => { const p = input.teams[0].bench[bench]; return p ? `${p.no} ${p.name}` : ''; };
// 予約した交代・いま入った交代の知らせ（B181）
export function subNotice(view, { slot, bench }) {
  const done = substitutionReadout(view.input, view.frame, view.events).changes.findLast(c => c.slot === slot && c.bench === bench)?.status === 'done';
  return `${benchName(view.input, bench)} が${done ? '入りました。' : '次の中断で入ります。'}`;
}

function playerStatus(row, incoming) {
  if (row.card === 2) return '退場';
  if (row.out) return '負傷離脱';
  if (row.pending && incoming) return `→${incoming}`;
  if (row.pending || row.swapPending) return '予約済';
  if (row.down) return '治療中';
  return row.card === 1 ? '警告' : '';
}

function LivePlayers({ view, persons, data, firstSlot, busy, act, onResume, footInfo, resumeBusy }) {
  const quick = usePlayerPreview(), holdOf = id => persons[id]?.play ? quick.bind(persons[id]) : undefined; // 長押しで詳細
  const [slot, setSlot] = useState(firstSlot ?? null), [swap, setSwap] = useState(false), [other, setOther] = useState(null);
  const { input, frame, events } = view, { formation, shape } = input.teams[0];
  const positions = slotPositions(formation, shape), roles = currentRoles(input, 0, frame.t, events);
  const points = lineupPoints(shape ?? FORMATIONS[formation]), picked = data.current[slot], incoming = swap ? data.current[other] : data.bench[other];
  const pendingIn = s => { const c = data.changes.find(c=>c.slot===s&&c.status==='pending'); return c ? benchName(input, c.bench) : ''; };
  const select = s => {
    if (swap && slot !== null && slot !== s) setOther(s === other ? null : s);
    else { setSlot(s === slot ? null : s); setOther(null); }
  };
  const blocked = row => row.card === 2 || row.out || row.pending || row.swapPending || (swap && (row.slot === 0 || row.down));
  const apt = (row, s) => aptitudeAtRole(row.player.pos, formation, s, roles[s], shape);
  const candidates = picked && !swap ? data.bench.filter(row=>!row.used).sort((a,b)=>apt(b,slot)-apt(a,slot)) : [];
  const label = row => html`<${PlayerLabel} player=${persons[row.id] ?? row.player} name=${`${row.player.no} ${row.player.name}`} grade/>`;
  const full = data.changes.filter(c=>c.status!=='failed').length >= input.rules.subs + Number(frame.half >= 3);
  const reserve = async (resume = false) => {
    const v = swap ? await act('swap',{a:slot,b:other}) : await act('sub',{slot,bench:other});
    if (v) { setSlot(null); setOther(null); if (resume) onResume(); }
  };
  return html`<div class="live-lineup-players">
    <${LineupPitch} label="出場中の選手の配置">
      ${points.map(([x,y],i)=>{
        const row=data.current[i];
        return html`<${PlayerPin} key=${i} player=${persons[row.id]??row.player} position=${positions[i]} role=${roles[i]}
          selected=${slot===i||swap&&other===i} hold=${holdOf(row.id)} live=${{fitness:row.fitness,status:playerStatus(row,pendingIn(i)),blocked:busy||blocked(row)}}
          onClick=${()=>select(i)} style=${{left:`${x}%`,top:`${y}%`}}/>`;
      })}
    <//>
    <section class="live-lineup-choices" aria-label="交代と入れ替え">
      <div class="live-lineup-mode">
        <button aria-pressed=${!swap} onClick=${()=>{setSwap(false);setOther(null);}}>交代</button>
        <button aria-pressed=${swap} onClick=${()=>{setSwap(true);setSlot(null);setOther(null);}}>入れ替え</button>
        <small>${formation}</small>
      </div>
      ${picked?html`<div class="live-picked"><b>${label(picked)}</b><small>${roles[slot]??positions[slot]} · ${picked.minutes}分</small><${Fitness} value=${picked.fitness} compact/></div>`:
        html`<p class="muted">${swap?'ピッチから2人を選ぶ':'下げる選手を選ぶ'}</p>`}
      ${picked && swap && incoming?html`<p>${label(incoming)}<br/>適性 ${apt(picked,slot)} → ${apt(picked,other)} ／ ${apt(incoming,other)} → ${apt(incoming,slot)}</p>`:null}
      ${picked && !swap?html`<div class="live-bench" aria-label="控え">
        ${candidates.map(r=>html`<button key=${r.id} ...${holdOf(r.id)} aria-pressed=${other===r.index} disabled=${busy||full} onClick=${()=>setOther(r.index)}>
          <span>${label(r)}</span><span class="live-bench-facts"><small>適性 ${apt(r,slot)}/20</small><${Fitness} value=${r.fitness} compact/></span></button>`)}
        ${!candidates.length?html`<p>選べる控えがいません</p>`:null}
      </div>`:null}
      ${picked && !swap && incoming && persons[incoming.id]?html`<details><summary>控えの能力</summary><${CandidateFacts} person=${persons[incoming.id]} position=${positions[slot]}/></details>`:null}
      ${picked && swap?html`<button class="primary" disabled=${busy||!incoming||blocked(picked)} onClick=${()=>reserve(false)}>入れ替えを予約</button>`:null}
    </section>
    <div class="live-lineup-actions" aria-label="交代の操作">
      ${footInfo}
      <button disabled=${resumeBusy} onClick=${onResume}>観戦を再開</button>
      ${!swap?html`<button disabled=${busy||!picked||!incoming||blocked(picked)||full} onClick=${()=>reserve(false)}>予約して次の交代</button>
      <button class="primary" disabled=${busy||!picked||!incoming||blocked(picked)||full} onClick=${()=>reserve(true)}>予約して再開</button>`:null}
    </div>
    ${quick.preview?html`<${PlayerHoldDetail} player=${quick.preview.player} onClose=${quick.close}/>`:null}
  </div>`;
}

function LiveTactics({ view, busy, act }) {
  const [draft, setDraft] = useState(()=>liveTactics(view));
  const [pre, setPre] = useState(null);
  const id = draft.late === 1 ? 'closing' : draft.late === 2 ? 'power' : 'stay';
  const changed = JSON.stringify(draft) !== JSON.stringify(liveTactics(view));
  return html`<div class="live-tactic-editor">
    <${TacticControls} value=${draft} disabled=${busy} onChange=${setDraft}/>
    <${LateModeBar} mode=${id} disabled=${busy} onChoose=${mode=>{const next=applyLateChoice({current:draft,pre,id:mode});setDraft(next.tactics);setPre(next.pre);}}/>
    <button class="primary" disabled=${busy||!changed} onClick=${()=>act('tactics',{tactics:draft})}>チーム指示を予約</button>
  </div>`;
}

export function LiveLineup({ view, persons = {}, firstTab = 'players', firstSlot, busy, send, onBack, onResume }) {
  const dialog=useRef(null), [tab,setTab]=useState(firstTab), [error,setError]=useState(''), [revision,setRevision]=useState(0);
  const sending=useRef(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  // J（pro.html）は coach.css を読まず、ピッチが崩れて控えが押せない。開いている間だけ足す（J の他の画面の見た目は変えない）
  useEffect(()=>{
    if(document.querySelector('link[href$="ui/coach.css"]'))return;
    const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./coach.css',import.meta.url).href;
    document.head.append(link);return ()=>link.remove();
  },[]);
  const { input, frame, events } = view, { rules } = input, pending = view.lineupQueue ?? {};
  const data = substitutionReadout(input,frame,events);
  const reds = sentOffSlots(events, frame.t), gone = reds[0] ?? 0;
  const zonesAllowed = !reds.length || reds.length===1 && gone>0;
  const planned = data.changes.filter(c=>c.status==='pending').length;
  const queued = planned + data.swaps.filter(c=>c.status==='pending').length + Number(!!pending.tactics) + Number(!!pending.zones);
  const extra = Number(frame.half>=3), used = data.changes.filter(c=>c.status==='done').length;
  const halfTimes = new Set(events.filter(e=>e[1]===EV.HALF||e[1]===EV.ET).map(e=>e[0]));
  const opportunities = new Set(data.changes.filter(c=>!c.injury&&c.status==='done')
    .map(c=>events.find(e=>e[0]>=c.t&&e[1]===EV.SUB&&e[2]===0&&e[3]===c.slot&&e[4]===c.bench&&e[5]===1)?.[0])
    .filter(t=>t!==undefined&&!halfTimes.has(t))).size;
  const disabled = busy || view.finished || frame.half === 5;
  async function act(action,args) {
    if(disabled || sending.current)return null;
    sending.current=true;setError('');
    try { return await send(action,args); }
    catch(e) { setError(e.message); return null; }
    finally { sending.current=false; }
  }
  async function cancel(kind) {
    if(await act('cancelTactics',{kind}))setRevision(revision+1);
  }
  // 残りの交代枠。選手タブでは予約ボタンと同じ行に出し、控えの一覧を広く使う
  const footInfo = html`<div class="live-lineup-count"><b>残り ${Math.max(0,rules.subs+extra-used)}人・${Math.max(0,rules.subTimes+extra-opportunities)}回</b>
    ${planned?html` <span>予約 ${planned}人: ${data.changes.filter(c=>c.status==='pending').map(c=>benchName(input,c.bench)).join('、')}</span>`:null}<small>${queued?'次の中断で反映':'ハーフタイム等は回数外'}</small></div>`;
  return html`<dialog class="live-lineup-dialog soft-ui" ref=${dialog} aria-label="選手・戦術" onCancel=${e=>{e.preventDefault();if(!busy)onBack();}}>
    <div class="live-lineup-shell">
      <header class="live-lineup-head"><h2>選手・戦術</h2><span>${matchClockLabel(rules,events,frame.t,frame)}　${frame.score.join('–')}　停止中</span>
        <${LabelHelpLink}/><button disabled=${busy} onClick=${onBack}>閉じる</button></header>
      <div class="match-tabs">${TABS.map(([key,label])=>html`<button key=${key} aria-pressed=${tab===key} onClick=${()=>setTab(key)}>${label}${key==='queue'&&queued?` ${queued}`:null}</button>`)}</div>
      <div class="live-lineup-body">
        ${tab==='players'?html`<${LivePlayers} view=${view} persons=${persons} data=${data} firstSlot=${firstSlot} busy=${disabled} act=${act} onResume=${onResume} footInfo=${footInfo} resumeBusy=${busy}/>`:null}
        ${tab==='tactics'?html`<${LiveTactics} key=${revision} view=${view} busy=${disabled} act=${act}/>`:null}
        ${tab==='zones'?(zonesAllowed?html`<${LiveZoneEditor} key=${`${gone}:${revision}`} view=${view} persons=${persons} gone=${gone} busy=${disabled} onApply=${(zones,roles)=>act('zones',{zones,gone,roles})}/>`:
          html`<p>GK退場・複数退場時は自動で配置します。</p>`):null}
        ${tab==='queue'?html`<div class="live-lineup-orders">
          ${[['tactics','チーム指示'],['zones','配置・役割']].map(([kind,label])=>pending[kind]?html`<p key=${kind} class="swap-reservation"><span>${label} · 次の中断待ち</span>
            <button disabled=${disabled} onClick=${()=>cancel(kind)}>${label}の予約を取り消す</button></p>`:null)}
          <${Reservations} data=${data} input=${input} persons=${persons} enabled=${!disabled} onCancel=${ref=>act('cancel',{ref})}/>
          ${!queued&&!data.changes.length&&!data.swaps.length?html`<p>予約はありません</p>`:null}
        </div>`:null}
      </div>
      ${error?html`<p class="live-lineup-error" role="alert">${error}</p>`:null}
      ${tab==='players'?null:html`<footer class="live-lineup-foot">${footInfo}
        <button class="primary" disabled=${busy} onClick=${onResume}>観戦を再開</button></footer>`}
    </div>
  </dialog>`;
}
