// B100 背番号の一覧（選手画面の「背番号」タブ）。
// 段1: 2枚タップで入れ替え、空き番号へ移動、「先発の順に 1〜11」。主将は腕章の絵。
// 段2: 特別な番号（学校ごと最大3つ。金の縁）の設定・解除、番号を押して歴代を見る。やる気の増減は sim 側（渡す +5・外れる −5）。
import {html,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {ownPlayers,isActivePlayer,primaryPosition,assignShirtNumbers,starterShirtNumbers,aceNumbers,toggleAceNumber,numberHistory,ACE_MAX} from '../sim/players.js';
import {isCaptain} from '../sim/captain.js';
import {squadRatings} from '../sim/playerPresentation.js';
import {baseSetup} from '../sim/friendly.js';

export const Q=({title,children})=>html`<details class="home-q shirt-q"><summary aria-label=${`${title}の説明`}><span aria-hidden="true">？</span></summary><div class="home-q-body">${children}</div></details>`;

// 表示する空き番号: 1〜(使用中の最大と25の大きい方)のうち、誰も持っていない番号（引退者の番号は空きにしない）。特別な番号は空きでも並べる
export function shirtBoard(state) {
  const all=ownPlayers(state),active=all.filter(isActivePlayer).sort((a,b)=>a.play.no-b.play.no);
  const used=new Set(all.map(p=>p.play.no)),top=Math.min(99,Math.max(25,...used));
  const empty=[...new Set([...Array.from({length:top},(_,i)=>i+1),...aceNumbers(state)])].filter(n=>!used.has(n));
  return [...active.map(p=>({no:p.play.no,p})),...empty.map(no=>({no,p:null}))].sort((a,b)=>a.no-b.no);
}

export function History({state,no,onClose}) {
  const rows=numberHistory(state,no);
  return html`<section class="shirt-history soft-card" aria-label=${`${no}番の歴代`}>
    <header><b class="shirt-no">${no}</b><${LineIcon} name="medal"/><button type="button" aria-label="閉じる" onClick=${onClose}>×</button></header>
    ${rows.length?html`<ol>${rows.map(r=>{const p=state.persons[r.id];return html`<li key=${r.year}><time>${r.year}</time>${p?html`<${Portrait} player=${p} size=${26}/><span>${p.name.join(' ')}</span>`:html`<span>—</span>`}${r.grade?html`<small>${r.grade}年</small>`:null}${r.captain?html`<span class="shirt-band" title="主将"><${LineIcon} name="band"/></span>`:null}</li>`;})}</ol>`:html`<p class="muted">記録なし</p>`}
  </section>`;
}

const MODES=[['swap','transfer','入れ替え'],['ace','star','特別'],['hist','medal','歴代']];
export function ShirtNumbersBoard({state,busy,onChange,onConfirm}) {
  const [mode,setMode]=useState('swap'),[pick,setPick]=useState(null),[error,setError]=useState(''),[hist,setHist]=useState(null);
  const ratings=squadRatings(ownPlayers(state)),cards=shirtBoard(state),aces=aceNumbers(state),picked=mode==='swap'?cards.find(c=>c.p?.id===pick)?.p:null;
  const apply=(check,f)=>{setError('');try{if(check()!==state)onChange(f);}catch(e){setError(e.message);}setPick(null);};
  const run=changes=>apply(()=>assignShirtNumbers(state,changes),s=>assignShirtNumbers(s,changes));
  const tap=c=>{
    if(busy)return;
    if(mode==='hist'){setHist(hist===c.no?null:c.no);return;}
    if(mode==='ace'){apply(()=>toggleAceNumber(state,c.no),s=>toggleAceNumber(s,c.no));return;}
    if(!picked){if(c.p)setPick(c.p.id);return;}
    if(c.p?.id===picked.id){setPick(null);return;}
    run(c.p?{[picked.id]:c.no,[c.p.id]:picked.play.no}:{[picked.id]:c.no});
  };
  const starters=baseSetup(state).selection.slice(0,11),plan=starterShirtNumbers(state,starters),planned=Object.entries(plan);
  const byId=Object.fromEntries(ownPlayers(state).map(p=>[p.id,p]));
  const applyStarters=async()=>{
    if(!planned.length||busy)return;
    const lines=planned.map(([id,no])=>`${byId[id].name[0]} ${byId[id].play.no}→${no}`).join('、');
    if(await onConfirm(`先発の順に背番号を振り直します。${lines}`))run(plan);
  };
  const hint=error?html`<span class="error">${error}</span>`:mode==='ace'?html`<span class="shirt-ace-count" aria-label=${`特別な番号 ${aces.length}/${ACE_MAX}`}>${aces.map(n=>html`<b key=${n}>${n}</b>`)}</span>`:picked?html`<b>${picked.play.no}</b> ${picked.name[0]} →`:'';
  return html`<section class="shirt-board" aria-label="背番号の一覧">
    <header class="shirt-board-head">
      <div class="shirt-modes" role="group" aria-label="操作">${MODES.map(([m,icon,label])=>html`<button type="button" key=${m} aria-pressed=${mode===m} onClick=${()=>{setMode(m);setPick(null);setError('');setHist(null);}}><${LineIcon} name=${icon}/> ${label}</button>`)}</div>
      ${mode==='swap'?html`<button type="button" disabled=${busy||!planned.length} aria-label="先発の順に背番号1〜11を振る" onClick=${applyStarters}><${LineIcon} name="team"/> 1〜11</button>`:null}
      <span class="shirt-board-hint" role="status">${hint}</span>
      <${Q} title="背番号"><p><b>入れ替え</b>: 2人を続けて押すと番号を入れ替えます。選手のあとに薄い札（空き番号）を押すと、その番号へ移ります。「1〜11」は、いまの先発11人へ位置の順（GK・CB・CB・LB・RB・DM・CM・CM・FW・AM・LW）に 1〜11 を振り、1〜11 を使っていた控えは 12 からの空き番号へ移します（押す前に確認）。</p><p><b>特別</b>: 札を押すと、その番号を学校の特別な番号にします（金の縁。${ACE_MAX}つまで。もう一度押すと解除）。特別な番号を渡された選手はやる気が上がり、外れた選手は下がります（設定・解除だけでは変わりません）。</p><p><b>歴代</b>: 番号を押すと、その番号を背負った選手が年度順に出ます（年度の記録から。腕章＝その年度の主将）。</p><p>腕章＝主将。主将がいると全員のやる気が少し上がります（主将の統率と協調性で 0〜+4）。任命した本人は上がり、外すと下がります。右下の3本の線＝学年。</p><//>
    </header>
    ${mode==='hist'&&hist!==null?html`<${History} state=${state} no=${hist} onClose=${()=>setHist(null)}/>`:null}
    <div class=${`shirt-grid mode-${mode}`}>${cards.map(c=>{const ace=aces.includes(c.no);return c.p?html`<button type="button" key=${c.p.id} class=${`shirt-card${ace?' ace':''}${pick===c.p.id||hist===c.no?' picked':''}`} aria-pressed=${pick===c.p.id||hist===c.no} disabled=${busy}
        aria-label=${`${c.no}番${ace?'（特別）':''} ${c.p.name.join(' ')} ${c.p.grade}年 ${primaryPosition(c.p)}${isCaptain(state,c.p.id)?' 主将':''}${starters.includes(c.p.id)?' 先発':''}`} onClick=${()=>tap(c)}>
        <b class="shirt-no">${c.no}</b><${Portrait} player=${c.p} size=${30}/>
        <span class="shirt-name">${c.p.name[0]}</span><small class="shirt-rating" title="序列・高校レベル">${'★'.repeat(ratings[c.p.id]?.stars||0)} ${ratings[c.p.id]?.rank}</small>
        <small><span class="shirt-pos">${primaryPosition(c.p)}</span><span class=${`shirt-grade g${c.p.grade}`} aria-hidden="true"><i></i><i></i><i></i></span>${isCaptain(state,c.p.id)?html`<span class="shirt-band" title="主将"><${LineIcon} name="band"/></span>`:null}</small>
      </button>`:html`<button type="button" key=${'e'+c.no} class=${`shirt-card empty${ace?' ace':''}${hist===c.no?' picked':''}`} disabled=${busy||mode==='swap'&&!picked} aria-label=${`${c.no}番${ace?'（特別）':''} 空き`} onClick=${()=>tap(c)}><b class="shirt-no">${c.no}</b><small>空き</small></button>`;})}</div>
  </section>`;
}
