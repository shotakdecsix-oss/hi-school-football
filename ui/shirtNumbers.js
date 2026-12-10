// B100 段1: 背番号の一覧（選手画面の「背番号」タブ）。2枚タップで入れ替え、空き番号へ移動、「先発の順に 1〜11」。
// 主将は腕章の絵、10番は金の縁（見た目だけ。効果は無い）。保存形式は play.no のまま。
import {html,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {ownPlayers,isActivePlayer,primaryPosition,assignShirtNumbers,starterShirtNumbers} from '../sim/players.js';
import {isCaptain} from '../sim/captain.js';
import {baseSetup} from '../sim/friendly.js';

const Q=({title,children})=>html`<details class="home-q shirt-q"><summary aria-label=${`${title}の説明`}><span aria-hidden="true">？</span></summary><div class="home-q-body">${children}</div></details>`;

// 表示する空き番号: 1〜(使用中の最大と25の大きい方)のうち、誰も持っていない番号（引退者の番号は空きにしない）
export function shirtBoard(state) {
  const all=ownPlayers(state),active=all.filter(isActivePlayer).sort((a,b)=>a.play.no-b.play.no);
  const used=new Set(all.map(p=>p.play.no)),top=Math.min(99,Math.max(25,...used));
  const empty=Array.from({length:top},(_,i)=>i+1).filter(n=>!used.has(n));
  return [...active.map(p=>({no:p.play.no,p})),...empty.map(no=>({no,p:null}))].sort((a,b)=>a.no-b.no);
}

export function ShirtNumbersBoard({state,busy,onChange,onConfirm}) {
  const [pick,setPick]=useState(null),[error,setError]=useState('');
  const cards=shirtBoard(state),picked=cards.find(c=>c.p?.id===pick)?.p;
  const run=changes=>{setError('');try{if(assignShirtNumbers(state,changes)!==state)onChange(s=>assignShirtNumbers(s,changes));}catch(e){setError(e.message);}setPick(null);};
  const tap=c=>{
    if(busy)return;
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
  return html`<section class="shirt-board" aria-label="背番号の一覧">
    <header class="shirt-board-head">
      <button type="button" disabled=${busy||!planned.length} onClick=${applyStarters}><${LineIcon} name="team"/> 先発の順に 1〜11</button>
      <span class="shirt-board-hint" role="status">${error?html`<span class="error">${error}</span>`:picked?html`<b>${picked.play.no}</b> ${picked.name[0]} → 移す番号へ`:''}</span>
      <${Q} title="背番号"><p>2人を続けて押すと番号を入れ替えます。選手のあとに薄い札（空き番号）を押すと、その番号へ移ります。同じ札をもう一度押すと選び直せます。</p><p>「先発の順に 1〜11」は、いまの先発11人へ位置の順（GK・CB・CB・LB・RB・DM・CM・CM・FW・AM・LW）に 1〜11 を振ります。1〜11 を使っていた控えは、12 からの空き番号に移ります。押す前に変わる人を確認できます。</p><p>右下の3本の線＝学年（塗った本数）。腕章＝主将、金の縁＝10番。いまは見た目だけで、試合や気持ちへの効果はありません。</p><//>
    </header>
    <div class="shirt-grid">${cards.map(c=>c.p?html`<button type="button" key=${c.p.id} class=${`shirt-card${c.no===10?' ace':''}${pick===c.p.id?' picked':''}`} aria-pressed=${pick===c.p.id} disabled=${busy}
        aria-label=${`${c.no}番 ${c.p.name.join(' ')} ${c.p.grade}年 ${primaryPosition(c.p)}${isCaptain(state,c.p.id)?' 主将':''}${starters.includes(c.p.id)?' 先発':''}`} onClick=${()=>tap(c)}>
        <b class="shirt-no">${c.no}</b><${Portrait} player=${c.p} size=${30}/>
        <span class="shirt-name">${c.p.name[0]}</span>
        <small><span class="shirt-pos">${primaryPosition(c.p)}</span><span class=${`shirt-grade g${c.p.grade}`} aria-hidden="true"><i></i><i></i><i></i></span>${isCaptain(state,c.p.id)?html`<span class="shirt-band" title="主将"><${LineIcon} name="band"/></span>`:null}</small>
      </button>`:html`<button type="button" key=${'e'+c.no} class=${`shirt-card empty${c.no===10?' ace':''}`} disabled=${busy||!picked} aria-label=${`${c.no}番 空き`} onClick=${()=>tap(c)}><b class="shirt-no">${c.no}</b></button>`)}</div>
  </section>`;
}
