import {html,useState} from './vendor/preact-htm.js';
import {FORMATIONS} from '../data/formations.js';
import {ZONES} from '../data/zones.js';
import {TACTICS,normTactics} from '../data/tactics.js';
import {STYLES} from '../data/styles.js';
import {ownPlayers,primaryPosition,isActivePlayer} from '../sim/players.js';
import {baseSetup,automaticLineup,slotPositions} from '../sim/friendly.js';
import {radarValues,Radar} from './players.js';

export function TacticControls({value,onChange,disabled=false}) {
  return html`<div class="tactic-controls"><div class="actions">${Object.values(STYLES).map(style=>html`<button disabled=${disabled} onClick=${()=>onChange(normTactics(style.tac))}>${style.name}</button>`)}</div>
    ${TACTICS.map(t=>html`<label class="tactic-row"><span>${t.name}${!t.on?'（未実装）':''}</span><select aria-label=${t.name} disabled=${disabled||!t.on} value=${value[t.key]} onChange=${e=>onChange({...value,[t.key]:+e.currentTarget.value})}>${[-1,-.5,0,.5,1].map(v=>html`<option value=${v}>${v===0?'標準':`${v<0?t.lo:t.hi}${Math.abs(v)===.5?'（少し）':''}`}</option>`)}</select></label>`)}</div>`;
}
export function LineupEditor({state,setup,onChange,busy,eligible=()=>true}) {
  const [slot,setSlot]=useState(0);
  const players=ownPlayers(state).filter(isActivePlayer).filter(eligible), positions=slotPositions(setup.formation);
  const player=state.persons[setup.selection[slot]];
  function select(id) {
    const selection=setup.selection.slice(),other=selection.indexOf(id);
    if(other>=0)selection[other]=selection[slot];
    selection[slot]=id;onChange({...setup,selection});
  }
  return html`<div class="lineup-editor"><div class="setup-heading"><label>陣形 <select aria-label="陣形" disabled=${busy} value=${setup.formation} onChange=${e=>onChange({...setup,formation:e.currentTarget.value,zones:undefined})}>${Object.keys(FORMATIONS).map(f=>html`<option>${f}</option>`)}</select></label><button disabled=${busy} onClick=${()=>onChange({...setup,selection:automaticLineup(state,setup.formation,eligible)})}>適性から自動選出</button></div>
    <div class="formation-board" aria-label="先発の配置"><div class="pitch-lines"></div>${FORMATIONS[setup.formation].map(([depth,side],i)=>html`<button class=${slot===i?'selected':''} aria-pressed=${slot===i} aria-label=${`先発${i+1} ${positions[i]}`} style=${{left:`${50+side*42}%`,top:`${90-depth*95}%`}} onClick=${()=>setSlot(i)}><b>${state.persons[setup.selection[i]].play.no}</b><small>${positions[i]}</small></button>`)}</div>
    <div class="bench-picks">${setup.selection.slice(11).map((id,i)=>html`<button aria-pressed=${slot===i+11} onClick=${()=>setSlot(i+11)}>控え${i+1} · ${state.persons[id].play.no}</button>`)}</div>
    <h3>${slot<11?`先発${slot+1} ${positions[slot]}`:`控え${slot-10}`}を選ぶ</h3><p class="muted">選出済みの選手を選ぶと、現在の枠と入れ替えます。</p>
    <div class="candidate-list">${players.map(p=>html`<button class=${player.id===p.id?'chosen':''} disabled=${busy} aria-pressed=${player.id===p.id} onClick=${()=>select(p.id)}><strong>${p.play.no} ${p.name.join(' ')}</strong><span>${p.grade}年 · ${primaryPosition(p)} · ${p.play.squad}　${slot<11?`適性 ${p.play.pos[positions[slot]]}/20`:''}</span><span>疲労 ${p.play.cond.fatigue} · 調子 ${p.play.cond.form>0?'↑':p.play.cond.form<0?'↓':'→'} · ${p.play.season.apps}試合／${p.play.season.min}分</span><span class="candidate-axes">${radarValues(p).map(v=>html`<small>${v.label} <b>${v.value.toFixed(1)}</b></small>`)}</span></button>`)}</div>
  </div>`;
}
export function ZoneEditor({setup,onChange,busy}) {
  const [mode,setMode]=useState('att'),[phase,setPhase]=useState(1),[slot,setSlot]=useState(0),[notice,setNotice]=useState('');
  const zones=setup.zones||ZONES[setup.formation], positions=slotPositions(setup.formation).slice(1);
  if(!zones)return html`<p>この陣形にはゾーン配置の表がありません。</p>`;
  const cells=zones[mode][phase][slot].split(' ');
  function change(next){const z=structuredClone(zones);z[mode][phase][slot]=next.join(' ');onChange({...setup,zones:z});setNotice('配置を変更しました。設定を保存すると次の試合へ反映されます。');}
  function toggle(cell){if(cells.includes(cell)){if(cells.length>1)change(cells.filter(c=>c!==cell));else setNotice('最低1升は必要です');}else if(cells.length<3)change([...cells,cell]);else setNotice('最大3升です。選択済みの升を外してから追加してください。');}
  function shift(row,lane){const next=cells.map(c=>[+c[0]+row,c.charCodeAt(1)-97+lane]);if(next.some(([r,l])=>r<0||r>9||l<0||l>4))return;change(next.map(([r,l])=>`${r}${'abcde'[l]}`));}
  return html`<section class="zone-editor"><div class="zone-controls"><label>攻守<select aria-label="ゾーンの攻守" value=${mode} onChange=${e=>setMode(e.currentTarget.value)}><option value="att">攻撃</option><option value="def">守備</option></select></label><label>ボールの局面<select aria-label="ゾーンの局面" value=${phase} onChange=${e=>setPhase(+e.currentTarget.value)}>${(mode==='att'?['自陣・ビルドアップ','中盤・運び','敵陣・仕上げ']:['敵陣・前から守る','中盤・守備','自陣・ゴールを守る']).map((p,i)=>html`<option value=${i}>${p}</option>`)}</select></label><label>選手の位置<select aria-label="ゾーンの選手" value=${slot} onChange=${e=>setSlot(+e.currentTarget.value)}>${positions.map((p,i)=>html`<option value=${i}>${i+2} ${p}</option>`)}</select></label></div>
    <p>相手ゴール ↑　選択した位置：${cells.join('・')}</p><div class="zone-grid" aria-label="5レーン10行の配置">${Array.from({length:50},(_,i)=>{const cell=`${9-Math.floor(i/5)}${'abcde'[i%5]}`;return html`<button disabled=${busy} class=${cells.includes(cell)?'selected':''} aria-label=${`升${cell}`} aria-pressed=${cells.includes(cell)} onClick=${()=>toggle(cell)}>${cell}</button>`;})}</div>
    <div class="actions zone-nudge">${[['↑',1,0],['←',0,-1],['→',0,1],['↓',-1,0]].map(([text,r,l])=>html`<button aria-label=${`配置を${text}へ1升`} disabled=${busy} onClick=${()=>shift(r,l)}>${text}</button>`)}</div><p class="muted">1〜3升で持ち場を指定。1升は縦10.5m・横13.6m。ボールに応じて局面を滑らかに切り替えます。GKは専用の動きです。</p><button disabled=${busy} onClick=${()=>{onChange({...setup,zones:undefined});setNotice('陣形の標準配置に戻しました。保存して確定してください。');}}>全局面を標準に戻す</button><p role="status">${notice}</p></section>`;
}
export function TacticsScreen({state,busy,onSave}) {
  const [setup,setSetup]=useState(()=>baseSetup(state)),[tab,setTab]=useState('スタメン'),[notice,setNotice]=useState('');
  const totals=setup.selection.slice(0,11).map(id=>radarValues(state.persons[id]));
  return html`<main class="tactics-layout"><section class="card tactics-main"><div class="match-tabs">${['スタメン','チーム指示','ゾーン配置'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${t}</button>`)}</div>
    ${tab==='スタメン'?html`<${LineupEditor} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='チーム指示'?html`<${TacticControls} value=${setup.tactics} onChange=${tactics=>setSetup({...setup,tactics})} disabled=${busy}/>`:html`<${ZoneEditor} setup=${setup} onChange=${setSetup} busy=${busy}/>`}
  </section><aside class="card tactics-summary"><span class="eyebrow">TEAM IDENTITY</span><h2>ベース戦術</h2><p>普段の先発・控えと戦い方を設定します。試合当日にも変更できます。</p><strong class="formation-title">${setup.formation}</strong><h3>先発の能力</h3><p class="muted">外野手10人の平均・20段階</p>${totals[1].map((v,i)=>{const avg=totals.slice(1).reduce((sum,a)=>sum+a[i].value,0)/10;return html`<div class="team-axis"><span>${v.label}</span><meter min="0" max="20" value=${avg}></meter><b>${avg.toFixed(1)}</b></div>`;})}<p role="status" class="notice">${notice}</p><button class="primary" disabled=${busy} onClick=${async()=>{if(await onSave(setup))setNotice('ベース戦術とスタメンを保存しました');}}>設定を保存</button><p class="muted">タブ内の変更は、このボタンで確定します。</p></aside></main>`;
}
