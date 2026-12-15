import {PlayerLabel} from './playerLabel.js';
import {rankName} from '../sim/playerPresentation.js';
import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {careerLabel} from '../sim/generation.js';
import {LEVELS,eventLabel,destinationOf,isProAlumni} from '../sim/careers.js';

const fmt=v=>(v/10).toFixed(1);
export const alumniLine=(a,state,id)=>{ // 近況（最後の出来事）
  const last=[...a.log].reverse().find(l=>l[4]);
  return last?`${last[0]+1}年春 ${eventLabel(last[4],a.grad.role)}${last[4]==='retire'||last[4]==='work'?'':`（${state?destinationOf(state,id,last[0])||LEVELS[last[1]]:LEVELS[last[1]]}）`}`:'';
};
export function AlumniList({state,onlyId=null}) {
  const [proOnly,setProOnly]=useState(false),alumni=state.archive.alumni||{},all=Object.keys(alumni).filter(id=>state.persons[id]&&(!onlyId||id===onlyId)),ids=all.filter(id=>onlyId||!proOnly||isProAlumni(alumni[id])).sort((a,b)=>alumni[b].grad.year-alumni[a].grad.year||alumni[b].cur.lv-alumni[a].cur.lv||state.persons[a].name.join('').localeCompare(state.persons[b].name.join('')));
  const [open,setOpen]=useState(onlyId);
  if(!all.length)return html`<p>${onlyId?'この卒業生のキャリア記録はありません。':'卒業生はまだいません。3年生が卒業すると、進路とその後のキャリアを追跡して、年度末にお知らせします。'}</p>`;
  // 詳細（onlyId）では説明を省く（B108。見える字数を抑える。説明は卒業生の一覧に出る）
  return html`${onlyId?null:html`<p>卒業時の進路は、能力から推定した全国順位（上位60人相当がプロ候補）と志向で決まります。卒業後は毎年度末に進みます。</p>`}
    ${onlyId?null:html`<div class="match-tabs">${[[false,'全員'],[true,'プロ入り']].map(([v,t])=>html`<button key=${t} aria-pressed=${proOnly===v} onClick=${()=>setProOnly(v)}>${t}</button>`)}</div>${ids.length?null:html`<p>プロ入りした卒業生はまだいません。</p>`}`}
    <ul class="alumni-list">${ids.map(id=>{
      const a=alumni[id],p=state.persons[id],football=['professionalFootball','universityFootball','communityFootball'].includes(a.grad.role);
      const now=a.end!==undefined?(a.cur.role==='retired'?'引退':a.cur.role==='employment'?'社会人・就職':'引退'):football?(destinationOf(state,id)||(a.cur.lv===0?(a.grad.role==='communityFootball'?'社会人サッカー':'大学サッカー'):LEVELS[a.cur.lv]))+(a.cur.nt?' · 日本代表':''):careerLabel({life:{now:{role:a.grad.role}}});
      return html`<li key=${id}><button aria-expanded=${open===id} onClick=${()=>setOpen(open===id?null:id)} style="display:flex;gap:8px;align-items:center;text-align:left;width:100%">
        <${Portrait} player=${p} size=${44}/><span><b><${PlayerLabel} player=${p}/></b>　${a.grad.year}年卒<br/>
        <small>卒業時 ${fmt(a.grad.score)}（${rankName(a.grad.rank)}）· ${careerLabel({life:{now:{role:a.grad.role}}})}</small><br/>
        <small>現在 ${a.cur.age}歳 ${football?`総合 ${fmt(a.cur.score)}`:'能力は追跡なし'} · ${now}${alumniLine(a,state,id)?` · ${alumniLine(a,state,id)}`:''}</small></span></button>
        ${open===id&&football?html`<ol class="alumni-log">${a.log.map(l=>html`<li>${l[0]+1}年春（${l[0]-a.grad.year+18}歳）${destinationOf(state,id,l[0])||LEVELS[l[1]]}${l[2]?' · 日本代表':''} · 総合力 ${fmt(l[3])}${l[4]?` · ${eventLabel(l[4],a.grad.role)}`:''}</li>`)}</ol>`:null}</li>`;})}</ul>`;
}
// 卒業生のプロ入りのお知らせ（同じ日の分は1つにまとめる）
export function ProNewsPopup({state,news,busy,onClose}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="birthday-popup" aria-label="卒業生のプロ入り" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>卒業生がプロ入り！</h2><button disabled=${busy} onClick=${onClose}>閉じる</button></div>
    <ul class="alumni-list" style="max-height:60vh;overflow:auto">${news.rows.map(it=>{const p=state.persons[it.id];return html`<li key=${it.id} style="display:flex;gap:8px;align-items:center">
      <${Portrait} player=${p} size=${44}/><span><b><${PlayerLabel} player=${p}/></b>（${it.age}歳）<br/>
      <small>${it.note==='gradpro'?'高卒でプロ入り':eventLabel(it.note,state.archive.alumni?.[it.id]?.grad.role)} · ${destinationOf(state,it.id,it.year)||LEVELS[it.to]}</small></span></li>`;})}</ul>
  </dialog>`;
}
