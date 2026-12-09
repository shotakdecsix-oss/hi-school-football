import {ScreenHelp} from './coachHelp.js';
import {usePreference} from './preferences.js';
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {FORMATIONS} from '../data/formations.js';
import {ZONES} from '../data/zones.js';
import {TACTICS,normTactics} from '../data/tactics.js';
import {ownPlayers,primaryPosition,isActivePlayer,roleScore} from '../sim/players.js';
import {RegBadge} from './regBadge.js';
import {baseSetup,loadTacticPreset,TACTIC_PRESET_LIMIT,tacticSlotId,tacticSlotNo,deleteTacticPreset,automaticLineup,slotPositions,officialPlayerStats,slotAptitude,BENCH_POSITIONS,normBenchPos,placeBench} from '../sim/friendly.js';
import {calendar} from '../sim/clock.js';
import {emptyMatchStats} from '../sim/training.js';
import {orderedPlayers} from '../sim/coach.js';
import {ZONE_ROWS,ZONE_COLUMNS,region,zoneCoverage} from '../sim/zoneLayout.js';
import {Radar,radarValues} from './players.js';
import {abilityValueClass} from './abilityLabels.js';
import {playerType,squadRatings,starsLabel} from '../sim/playerPresentation.js';
import {fatigueLabel} from './playerMood.js';
import {Portrait} from './portrait.js';
import {PlayerLabel,LabelHelpLink,formArrow,formPercent,traitIcons,usePlayerTypeReference} from './playerLabel.js';
import {PersonalInstructions} from './personalInstr.js';
import {SetPieces} from './matchPlans.js';
import {FitnessPlanning} from './fitnessPlanning.js';
import {FormationFamiliarity} from './formationFamiliarity.js';
import {cohesionInput} from '../sim/cohesion.js';
import {FamiliarityMeter,LineupLines,LinkLegend,lineupLinks,lineupPoints} from './lineupCohesion.js';
import {toggleCell} from '../render/zoneedit.js';
import {STD_ROLES,ROLE_NAME,roleOptions} from '../data/roles.js';
import {LineIcon} from './lineIcon.js';

const TACTIC_TAB_ICONS={
  スタメン:'team',スタイル:'target',ポジショニング:'instr',
  セットプレー:'tech',個人指示:'player',プリセット:'report'
};
const STYLES=[
  ['ポジショナル','つないで押し上げ、失ったら奪い返す',{build:-1,width:.5,tempo:-.5,onWin:-.5,onLose:.5,compact:.5}],
  ['ゲーゲンプレス','前から追い、奪ったら縦へ速く',{line:.5,pressZone:1,pressPower:1,compact:1,onLose:1,onWin:.5,tempo:.5}],
  ['堅守カウンター','低く守り、奪って前へ',{line:-1,pressZone:-1,compact:.5,onLose:-1,onWin:1,build:.5,risk:-.5}],
  ['サイド展開','横幅を使い、外側から前進',{width:1,attack:1,tempo:.5,build:-.5}],
  ['縦に速い攻撃','前線を使って素早く仕掛ける',{build:1,tempo:1,onWin:1,risk:.5}],
  ['バランス','各指示を中間に戻す',{}]
];
export function TacticControls({value,onChange,disabled=false}) {
  const [tab,setTab]=useState('スタイル');
  const groups=['スタイル','攻撃','守備','切り替え'];
  return html`<section class="compact-tactics"><div class="match-tabs">${groups.map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${t}</button>`)}</div>
    ${tab==='スタイル'?html`<div class="style-grid">${STYLES.map(([name,desc,tac])=>html`<button disabled=${disabled} aria-pressed=${JSON.stringify(normTactics(tac))===JSON.stringify(value)} onClick=${()=>onChange(normTactics(tac))}><b>${name}</b><small>${desc}</small></button>`)}</div>`:html`<div class="instruction-grid">${TACTICS.filter(t=>t.group===tab).map(t=>html`<label><span>${t.name}${!t.on?'（未対応）':''}</span><select aria-label=${t.name} disabled=${disabled||!t.on} value=${value[t.key]} onChange=${e=>onChange({...value,[t.key]:+e.currentTarget.value})}>${[-1,-.5,0,.5,1].map(v=>html`<option value=${v}>${v===0?'中間':`${v<0?t.lo:t.hi}${Math.abs(v)===.5?'・少し':''}`}</option>`)}</select></label>`)}</div>`}</section>`;
}
const fullName=p=>p.name.join(' ');
const focusPickerClose=button=>button?.focus({preventScroll:true});
const POSITION_NAME={
  GK:'ゴールキーパー', CB:'センターバック', LB:'左サイドバック', RB:'右サイドバック',
  DM:'守備的ミッドフィールダー', CM:'中央のミッドフィールダー', AM:'攻撃的ミッドフィールダー',
  LW:'左ウイング', RW:'右ウイング', FW:'フォワード'
};
const ROLE_DETAIL_NAME={DM:POSITION_NAME.DM, CM:POSITION_NAME.CM, AM:POSITION_NAME.AM, SMF:'サイドミッドフィールダー'};
const PIN_TYPE={
  'シュートストッパー系':'セーブ', 'チャンスメーカー系':'好機作り', 'カバーリング系':'カバー',
  'ビルドアップ系':'組み立て', 'ドリブラー系':'ドリブル'
};
const PIN_ROLE={
  SB:'サイド守備', WB:'攻守の翼', CM:'中盤', DM:'守備的中盤', AM:'攻撃的中盤',
  SMF:'サイド中盤', WG:'ウイング', SS:'第2トップ', CF:'最前線'
};

export function PlayerPin({player,position,selected,onClick,onInspect,style,role,roleChanged}) {
  const typeReference=usePlayerTypeReference();
  const press=useRef(null);
  const held=useRef(false);
  function stopPress(){
    clearTimeout(press.current?.timer);
    press.current=null;
  }
  useEffect(()=>stopPress,[player]);
  if(!player)return html`<button class="player-pin vacant" style=${style} aria-pressed=${!!selected} onClick=${onClick} aria-label=${`${position} 空き枠`}><small>空き</small></button>`;
  const [type]=playerType(player,typeReference).split(' ');
  const fatigue=player.play.cond.fatigue;
  const surname=Array.from(player.name[0]);
  const shortName=surname.length>6?surname.slice(0,5).join('')+'…':player.name[0];
  const pinClass=`player-pin ${selected?'selected':''} ${fatigue>=50?'tired':''}`;
  const label=`${player.play.no} ${fullName(player)} ${position} · ${POSITION_NAME[position]} · ${type}`;
  function startPress(event){
    stopPress();
    held.current=false;
    if(!event.isPrimary||event.button!==0)return;
    const {pointerId,clientX,clientY,currentTarget}=event;
    press.current={pointerId,clientX,clientY,timer:setTimeout(()=>{
      held.current=true;
      stopPress();
      onInspect(currentTarget);
    },500)};
  }
  function stopOnMove(event){
    const start=press.current;
    if(start?.pointerId===event.pointerId&&Math.hypot(event.clientX-start.clientX,event.clientY-start.clientY)>10)stopPress();
  }
  return html`<button class=${pinClass} style=${style} aria-pressed=${!!selected} aria-label=${label} aria-keyshortcuts="F2"
    onPointerDown=${startPress} onPointerMove=${stopOnMove} onPointerUp=${stopPress} onPointerCancel=${stopPress} onPointerLeave=${stopPress}
    onContextMenu=${event=>{event.preventDefault();if(!held.current&&event.button!==0)onInspect(event.currentTarget);}}
    onKeyDown=${event=>{if(event.key==='F2'){event.preventDefault();onInspect(event.currentTarget);}}}
    onClick=${event=>{if(!held.current||event.detail===0)onClick(event);held.current=false;}}>
    <${Portrait} player=${player} size=${24}/>
    <span class="pin-copy"><span class="pin-name"><b>${player.play.no}</b> ${shortName}</span>
      ${roleChanged?html`<small class="pin-role"><${LineIcon} name="instr"/>${PIN_ROLE[role]}</small>`
        :html`<small class="pin-type">${PIN_TYPE[type]||type.replace(/系$/,'')}</small>`}</span>
  </button>`;
}

function PinDetails({dialog,detail,onClose}){
  const typeReference=usePlayerTypeReference();
  const player=detail?.player;
  return html`<dialog ref=${dialog} class="pin-details" aria-labelledby="pin-details-title" onClose=${onClose}>
    ${player?html`<header class="dialog-heading"><h2 id="pin-details-title">${player.play.no} ${fullName(player)} <small>${player.grade}年</small></h2>
      <button onClick=${()=>dialog.current.close()}>閉じる</button></header>
      <dl>
        <dt>配置</dt><dd>${POSITION_NAME[detail.position]}</dd>
        ${detail.role?html`<dt>役割</dt><dd>${ROLE_DETAIL_NAME[detail.role]||ROLE_NAME[detail.role]}${detail.roleChanged?'（変更中）':''}</dd>`:null}
        <dt>持ち味</dt><dd>${playerType(player,typeReference).split(' ')[0]} · 本職 ${POSITION_NAME[primaryPosition(player)]}</dd>
        <dt>評価</dt><dd>${starsLabel(detail.stars)} <${RegBadge} player=${player}/></dd>
        <dt>体調</dt><dd>${formArrow(player)} ${formPercent(player)}% · 疲労 ${Math.round(player.play.cond.fatigue)}/100</dd>
        <dt>戦術理解度</dt><dd>${Math.round(detail.familiarity*100)}%</dd>
        ${traitIcons(player).map(t=>html`<dt>${t.kind==='weapon'?'武器':'特性'}</dt><dd>${t.icon} ${t.name}</dd>`)}
      </dl>`:null}
  </dialog>`;
}
export function LineupEditor({state,setup,onChange,busy,eligible=()=>true,matchDay=false,compactPitch=false}) {
  const [undoSel,setUndoSel]=useState(null),[slot,setSlot]=useState(null),[bench,setBench]=useState(false),[swapMode,setSwapMode]=useState(false),[swapFrom,setSwapFrom]=useState(null),[swapNote,setSwapNote]=useState('');
  const [order,setOrder]=usePreference('lineup.order','学年'),[minApt,setMinApt]=usePreference('lineup.minApt',1);
  const picker=useRef(null);
  const selectedPin=useRef(null);
  const detailDialog=useRef(null);
  const inspectedPin=useRef(null);
  const [detail,setDetail]=useState(null);
  const {selection,formation}=setup;
  const roster=ownPlayers(state).filter(isActivePlayer),ratings=squadRatings(roster);
  const players=orderedPlayers(roster.filter(eligible),order),positions=slotPositions(formation);
  const benchPos=setup.benchPos||Array(7).fill(null);
  const editingStarter=slot!==null&&slot<11,position=positions[slot];
  function setBenchPos(i,pos){const bp=benchPos.slice();bp[i]=pos||null;const selection=pos?placeBench(state,setup.selection,i,pos,eligible):setup.selection;onChange({...setup,selection,benchPos:bp.some(Boolean)?bp:undefined});}
  const current=state.persons[selection[slot]];
  const apt=(i,p)=>slotAptitude(formation,i,setup.roles,p);
  const roleOf=i=>i>=1&&i<=10?(setup.roles?.[i]||STD_ROLES[formation]?.[i-1]):null;
  const roleChoices=editingStarter&&slot>=1?roleOptions(formation,slot):[];
  function setRole(r){const roles={...(setup.roles||{})};if(r===STD_ROLES[formation][slot-1])delete roles[slot];else roles[slot]=r;onChange({...setup,roles:Object.keys(roles).length?roles:undefined});}
  // 比較する選手は、同じ枠の評価軸で揃える。
  const keeper=editingStarter?position==='GK':current?primaryPosition(current)==='GK':null;
  const reference=current?radarValues(current,keeper):undefined;
  const candidates=slot===null?[]:players.filter(p=>!editingStarter||apt(slot,p)>=minApt).sort((a,b)=>
    order==='★が多い順'?ratings[b.id].stars-ratings[a.id].stars||ratings[b.id].score-ratings[a.id].score:
      editingStarter?apt(slot,b)-apt(slot,a):benchPos[slot-11]?(b.play.pos[benchPos[slot-11]]||0)-(a.play.pos[benchPos[slot-11]]||0):0);
  const officialStats=slot!==null?officialPlayerStats(state,calendar(state.clock.day).season):new Map();
  const starters=selection.slice(0,11).filter(Boolean);
  // 公式戦も練習試合も prepareFriendly を通る。試合入力の丸めと省略規則をそのまま使う。
  const cohesion=cohesionInput(state,selection.filter(Boolean),formation);
  const familiarity=id=>cohesion?.fam[id]??1;
  const shape=FORMATIONS[formation],points=lineupPoints(shape);
  const links=lineupLinks(formation,selection.slice(0,11),cohesion?.link??[],swapMode?swapFrom:slot);
  const average=starters.length?starters.reduce((sum,id)=>sum+roleScore(state.persons[id]),0)/(starters.length*10):null;
  const summary=html`スタメン ${starters.length}/11${average===null?null:html` · 平均 <span class=${abilityValueClass(average)}>${average.toFixed(1)}</span>`}`;
  const reserves=selection.slice(11).filter(Boolean).length;

  function inspect(i,button){
    const player=state.persons[selection[i]];
    inspectedPin.current=button;
    setDetail({player,position:positions[i],role:roleOf(i),roleChanged:!!setup.roles?.[i],
      stars:ratings[player.id].stars,familiarity:familiarity(player.id)});
    if(!detailDialog.current.open)detailDialog.current.showModal();
  }
  function closeDetails(){
    setDetail(null);
    inspectedPin.current?.focus({preventScroll:true});
  }

  function recommend(mode){onChange({...setup,selection:automaticLineup(state,formation,eligible,mode,setup.benchPos)});}
  // 選手同士の入れ替え（先発どうし・先発と控え）。1人目→2人目の順にタップ。入れ替えた先の適性をすぐ示す。
  function tap(i,event){
    if(!swapMode){selectedPin.current=event?.currentTarget;setSlot(i);return;}
    if(swapFrom===null){setSwapFrom(i);setSwapNote('');return;}
    if(swapFrom===i){setSwapFrom(null);return;}
    const next=Array.from({length:18},(_,n)=>selection[n]??null);
    [next[swapFrom],next[i]]=[next[i],next[swapFrom]];
    const where=n=>n<11?positions[n]:`控え${n-10}`,moved=(n,id)=>{const p=state.persons[id];return p?`${p.name.join(' ')}→${where(n)}${n<11?`（適性 ${apt(n,p)}/20）`:''}`:`${where(n)}は空き枠`;};
    setSwapNote(`入れ替えました: ${moved(swapFrom,next[swapFrom])} / ${moved(i,next[i])}`);
    onChange({...setup,selection:next});setSwapFrom(null);
  }
  function toggleSwap(){setSwapMode(!swapMode);setSwapFrom(null);setSwapNote('');setSlot(null);}
  function closePicker(){setSlot(null);if(compactPitch)selectedPin.current?.focus({preventScroll:true});}
  function select(id){
    const next=Array.from({length:18},(_,i)=>selection[i]??null);
    if(id){
      const other=next.indexOf(id);
      if(other>=0&&other!==slot)next[other]=next[slot];
    }
    next[slot]=id;
    onChange({...setup,selection:next});
    closePicker();
  }
  const swapStatus=swapFrom===null?'入れ替える1人目の枠をタップ':`${state.persons[selection[swapFrom]]?.name.join(' ')||'空き枠'}（${swapFrom<11?positions[swapFrom]:`控え${swapFrom-10}`}）と入れ替える相手をタップ`;
  const swapGuide=swapMode?html`<p class="lineup-swap-note" role="status">${swapStatus}${swapNote?html`<br/>${swapNote}`:''}</p>`:null;
  const pitchSummary=html`<span class="pitch-corner"><small>${summary}</small><${LabelHelpLink}/></span>`;
  const pitchTools=html`<div class="lineup-pitch-tools"><${LinkLegend}/>
    ${pitchSummary}${!compactPitch&&editingStarter?html`<button type="button" onClick=${()=>picker.current?.scrollIntoView({block:'start'})}>候補へ ↓</button>`:null}</div>`;
  return html`<section class=${compactPitch?'lineup-workspace compact-lineup':'lineup-workspace'}>
    <div class="lineup-toolbar">
      <label>陣形 <select aria-label="フォメ" value=${formation} disabled=${busy} onChange=${e=>onChange({...setup,formation:e.currentTarget.value,zones:undefined,zones10:undefined,roles:undefined})}>${Object.keys(FORMATIONS).map(f=>html`<option>${f}</option>`)}</select></label>
      <button disabled=${busy} onClick=${()=>recommend(matchDay?'win':'base')}>${matchDay?'勝利優先':'能力・適性で選出'}</button>
      ${matchDay?html`<button disabled=${busy} onClick=${()=>recommend('experience')}>調整・経験</button>`:null}
      <button disabled=${busy||!selection.some(Boolean)} onClick=${()=>{setUndoSel(selection.slice());onChange({...setup,selection:Array(18).fill(null)});}}>全枠を空にする</button>
      ${undoSel&&!selection.some(Boolean)?html`<button disabled=${busy} onClick=${()=>{onChange({...setup,selection:undoSel});setUndoSel(null);}}>元に戻す</button>`:null}
      ${bench?html`<small>${summary}</small>`:null}
      <button aria-pressed=${swapMode} disabled=${busy} onClick=${toggleSwap}>${swapMode?'入れ替えを終える':'選手を入れ替える'}</button>
      <button aria-pressed=${bench} onClick=${()=>setBench(!bench)}>${bench?'スタメンへ':`控え ${reserves}/7`}</button>
      ${bench?html`<${LabelHelpLink}/>`:null}
      ${compactPitch&&swapMode&&!bench?html`<p class="pitch-swap-status" role="status">${swapNote||swapStatus}</p>`:html`<${FormationFamiliarity} state=${state} setup=${setup} short=${true}/>`}
    </div>
    ${!compactPitch||bench?swapGuide:null}
    ${bench?html`<div class="bench-grid">${Array.from({length:7},(_,i)=>{
      const p=state.persons[selection[11+i]];
      return html`<div class="bench-slot"><select class="bench-pos" aria-label=${`控え${i+1}のポジション`} value=${benchPos[i]||''} disabled=${busy} onChange=${e=>setBenchPos(i,e.currentTarget.value)}><option value="">ポジション指定なし</option>${BENCH_POSITIONS.map(x=>html`<option value=${x}>${x}</option>`)}</select><button aria-pressed=${swapFrom===i+11} onClick=${event=>tap(i+11,event)}>${p?html`<${Portrait} player=${p}/><span class="bench-copy"><${PlayerLabel} player=${p} number=${true}/> <b class="bench-stars">${starsLabel(ratings[p.id].stars)}</b><small>${primaryPosition(p)} <${RegBadge} player=${p}/> · ${p.grade}年 · ${fatigueLabel(p.play.cond.fatigue)} ${Math.round(p.play.cond.fatigue)}/100</small><${FamiliarityMeter} value=${familiarity(p.id)}/></span>`:html`<span>控え${i+1} · 空き枠</span>`}</button></div>`;
    })}</div>`:html`
    <div class="lineup-pitch-scroll"><div class="team-pitch" aria-label="スタメンの配置"><div class="pitch-markings"></div><span class="attack-direction">攻める向き →</span>
      <span class="pin-hint">長押しで詳細</span>
      <div class="lineup-slots"><${LineupLines} points=${points} links=${links}/>
      ${points.map(([x,y],i)=>html`<${PlayerPin} key=${i} player=${state.persons[selection[i]]} position=${positions[i]} selected=${slot===i||swapFrom===i} role=${roleOf(i)} roleChanged=${i>=1&&!!setup.roles?.[i]} onInspect=${button=>inspect(i,button)} onClick=${event=>tap(i,event)} style=${{left:`${x}%`,top:`${y}%`}}/>`)}</div>
    </div></div>${pitchTools}`}
    <${PinDetails} dialog=${detailDialog} detail=${detail} onClose=${closeDetails}/>
    ${slot!==null?html`<div ref=${picker} class=${`roster-picker${editingStarter?' starter-picker':''}`}>
      <header><strong>${editingStarter?position:`控え${slot-10}`}の候補</strong>
        <select aria-label="候補の並び順" value=${order} onChange=${e=>setOrder(e.currentTarget.value)}><option>学年</option><option>位置</option><option>★が多い順</option></select>
        ${roleChoices.length>1?html`<label>役割 <select aria-label="役割" value=${roleOf(slot)} disabled=${busy} onChange=${e=>setRole(e.currentTarget.value)}>${roleChoices.map(r=>html`<option value=${r}>${ROLE_NAME[r]}${r===STD_ROLES[formation][slot-1]?'（標準）':''}</option>`)}</select></label>`:null}
        <label>適性 <select aria-label="候補の最低適性" value=${minApt} disabled=${!editingStarter} onChange=${e=>setMinApt(+e.currentTarget.value)}>${Array.from({length:21},(_,n)=>html`<option value=${n}>${n}以上${n===0?'（全員）':''}</option>`)}</select></label>
        <button disabled=${busy||!current} onClick=${()=>select(null)}>この枠を空にする</button>
        <button ref=${compactPitch&&editingStarter?focusPickerClose:null} onClick=${closePicker}>閉じる</button>
      </header>
      ${current?html`<div class="candidate-legend"><span>実線 · 候補</span><span>点線 · <${PlayerLabel} player=${current} number=${compactPitch} grade=${true}/>（現在）</span>
        ${compactPitch&&editingStarter?html`<span>${starsLabel(ratings[current.id].stars)} · 疲労 ${Math.round(current.play.cond.fatigue)}/100</span><${FamiliarityMeter} value=${familiarity(current.id)}/>`:null}
      </div>`:null}
      <div class="compact-candidates">
        ${!candidates.length?html`<p>適性${minApt}以上の候補はいません。下限を下げて確認できます。</p>`:null}
        ${candidates.map(p=>{
          const stats=officialStats.get(p.id)||emptyMatchStats(),chosen=selection.indexOf(p.id);
          const selectionLabel=chosen<0?'ベンチ外':chosen<11?`${positions[chosen]}で選択済み`:'控え';
          return html`<button key=${p.id} disabled=${busy} aria-pressed=${current?.id===p.id} onClick=${()=>select(p.id)}>
            <${Portrait} player=${p}/>
            <div class="candidate-details"><b><${PlayerLabel} player=${p} number=${true}/> · ${p.grade}年 ${primaryPosition(p)} <${RegBadge} player=${p}/> · ${starsLabel(ratings[p.id].stars)}</b>
              <small><strong class="candidate-status">${selectionLabel}</strong> · 適性${editingStarter?apt(slot,p):'—'} · ${fatigueLabel(p.play.cond.fatigue)} ${Math.round(p.play.cond.fatigue)}/100 · 公式戦 ${stats.apps}試合 ${stats.min}分 · ${stats.g}G ${stats.a}A</small></div>
            <${Radar} values=${radarValues(p,keeper??(primaryPosition(p)==='GK'))} comparison=${reference} compact=${true}
              label=${reference?`${p.name.join(' ')}と${current.name.join(' ')}の能力比較`:undefined}/>
          </button>`;
        })}
      </div>
    </div>`:null}
  </section>`;
}
export function ZoneEditor({state,setup,onChange,busy,excludedSlot=0}) {
  const [mode,setMode]=useState('att'),[phase,setPhase]=useState(1),[slot,setSlot]=useState(excludedSlot===1?1:0),[edit,setEdit]=useState(false);
  const zones=setup.zones||ZONES[setup.formation],rows=zones[mode][phase],counts=zoneCoverage(rows.filter((_,i)=>i!==excludedSlot-1)),mine=region(rows[slot]);
  const cw=105/ZONE_ROWS,ch=68/ZONE_COLUMNS,positions=slotPositions(setup.formation);
  const players=positions.slice(1).map((_,i)=>state.persons[setup.selection[i+1]]),keeper=state.persons[setup.selection[0]];
  const label=(p,i)=>p?`${p.play.no} ${p.name.join(' ')}`:`${positions[i+1]} 空き枠`;
  const optLabel=(p,i)=>p?`${label(p,i)}（${positions[i+1]}${p.grade?`・${p.grade}年`:''}）`:label(p,i);
  const legends=[counts.filter(n=>n===0).length,counts.filter(n=>n===1).length,counts.filter(n=>n>1).length];
  function cell(code){if(!edit||busy)return;const z=structuredClone(zones);z[mode][phase][slot]=toggleCell(rows[slot],code);onChange({...setup,zones:z});}
  return html`<section class="zone-workspace"><div class="zone-toolbar"><select aria-label="ポジショニングの攻守" value=${mode} onChange=${e=>setMode(e.currentTarget.value)}><option value="att">攻撃</option><option value="def">守備</option></select><select aria-label="ポジショニングの局面" value=${phase} onChange=${e=>setPhase(+e.currentTarget.value)}>${(mode==='att'?['自陣・ビルドアップ','中盤・運び','敵陣・仕上げ']:['敵陣・前から守る','中盤・守備','自陣・低いブロック']).map((p,i)=>html`<option value=${i}>${p}</option>`)}</select><button aria-pressed=${edit} onClick=${()=>setEdit(!edit)}>${edit?'全体を確認':'担当範囲を編集'}</button><select aria-label="ポジショニングの選手" value=${slot} onChange=${e=>setSlot(+e.currentTarget.value)}>${players.map((p,i)=>html`<option disabled=${i===excludedSlot-1} value=${i}>${optLabel(p,i)}</option>`)}</select></div>
    <div class="zone-legend"><span class="zone-selected-legend">青：指定升 / 白点線：実カバー（外接四角）</span><span>斜線：未カバー ${legends[0]}</span><span>緑：1人 ${legends[1]}</span><span>黄〜橙：重複 ${legends[2]}</span><small>GKを除く担当範囲の升数 · 攻める向き →</small></div>
    <svg class="coverage-pitch" viewBox="-2 -2 109 72" role="img" aria-label="全員の配置とカバー状況"><defs><pattern id="coach-hatch" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 2 2 0" stroke="#885b60" stroke-width=".3"/></pattern></defs><rect width="105" height="68" fill="#102b20"/>
      ${counts.map((n,i)=>{const r=Math.floor(i/ZONE_COLUMNS),l=i%ZONE_COLUMNS,code=`${r}${'abcde'[l]}`;return html`<g><rect x=${r*cw} y=${l*ch} width=${cw} height=${ch} fill=${n===0?'url(#coach-hatch)':n===1?'#285e3d':n===2?'#88701e':'#ad5e26'} stroke="#aac5a330" stroke-width=".15" role=${edit?'button':null} tabindex=${edit?0:-1} aria-label=${`升${code} ${n}人カバー`} onClick=${()=>cell(code)} onKeyDown=${e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();cell(code);}}}/>${n>1?html`<text x=${(r+1)*cw-1} y=${l*ch+2.5} text-anchor="end" fill="#ffe5ae" font-size="2" pointer-events="none">${n}</text>`:null}</g>`;})}
      ${rows[slot].split(' ').map(code=>html`<rect class="selected-zone-cell" x=${+code[0]*cw+.6} y=${'abcde'.indexOf(code[1])*ch+.6} width=${cw-1.2} height=${ch-1.2} fill="#54c3ff88" stroke="#8fddff" stroke-width=".4" pointer-events="none"/>`)}
      <path d="M0 0h105v68H0z M52.5 0v68 M0 14h16.5v40H0 M105 14H88.5v40H105" fill="none" stroke="#c6d9bf90" stroke-width=".3" pointer-events="none"/>
      <rect x=${mine.r0*cw} y=${mine.l0*ch} width=${(mine.r1-mine.r0+1)*cw} height=${(mine.l1-mine.l0+1)*ch} fill="none" stroke="#fff" stroke-width=".5" stroke-dasharray="1 1" pointer-events="none"/>
      ${players.map((p,i)=>{if(i===excludedSlot-1)return null;const g=region(rows[i]),x=(g.r+.5)*cw,y=(g.l+.5)*ch;return html`<g role="img" aria-label=${`配置 ${label(p,i)}`} pointer-events=${edit?'none':'all'} style=${edit?'':'cursor:pointer'} data-pin=${i} onClick=${()=>{if(!edit)setSlot(i);}}><circle cx=${x} cy=${y} r="3.3" fill=${i===slot?'#ffcf33':'#153928'} stroke=${i===slot?'white':'#b1d3b3'} stroke-width=".4"/><foreignObject x=${x-2.8} y=${y-3.2} width="5.6" height="5.6" pointer-events="none">${p?html`<${Portrait} player=${p} size=${5.6}/>`:null}</foreignObject><text x=${x} y=${y+4.7} text-anchor="middle" font-size="2" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke" pointer-events="none">${p?`${p.play.no} ${p.name[0]}`:positions[i+1]}</text></g>`;})}
      <g aria-label="GK・カバー集計の対象外"><circle cx="4" cy="34" r="3" fill="#153928" stroke="#b1d3b3" stroke-width=".4"/><foreignObject x="1.2" y="30.8" width="5.6" height="5.6">${keeper?html`<${Portrait} player=${keeper} size=${5.6}/>`:null}</foreignObject><text x="4" y="38.5" text-anchor="middle" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke" font-size="1.9">${keeper?`${keeper.play.no} ${keeper.name[0]} GK`:'GK 空き枠'}</text></g>
    </svg><footer class="zone-footer"><strong>${label(players[slot],slot)}：${rows[slot]}</strong><span>${edit?'升をタップして1〜3升を指定':'図は升の指定だけ。選手は右の「選手」欄で選ぶ'}</span><button disabled=${busy} onClick=${()=>{const z=structuredClone(zones);z[mode][phase]=structuredClone(ZONES[setup.formation][mode][phase]);onChange({...setup,zones:z});}}>この局面を標準に</button><button disabled=${busy} onClick=${()=>onChange({...setup,zones:undefined})}>全て標準に</button></footer></section>`;
}
export function TacticsScreen({state,busy,onSave,onDelete}) {
  const [setup,setSetup]=useState(()=>baseSetup(state)),[tab,setTab]=useState('スタメン'),[notice,setNotice]=useState('');
  const [loaded,setLoaded]=useState(state.club.lineup.tactic);
  const presets=state.club.tactics;
  const byId=Object.fromEntries(presets.map(t=>[t.id,t]));
  const slotNos=Array.from({length:TACTIC_PRESET_LIMIT},(_,i)=>i+1);
  const [slot,setSlot]=useState(()=>tacticSlotNo(loaded)||slotNos.find(n=>!byId[tacticSlotId(n)])||1);
  const [name,setName]=useState(()=>byId[tacticSlotId(slot)]?.name||'');
  const [ask,setAsk]=useState(null);
  const complete=setup.selection.length===18&&setup.selection.every(Boolean);
  const current=byId[loaded]||(!loaded&&byId[state.club.lineup.tactic]);
  const slotId=tacticSlotId(slot),slotTactic=byId[slotId];
  async function save(preset) {
    if(!await onSave({...setup,preset}))return;
    setNotice('保存しました');
  }
  function pick(n) {
    setSlot(n);setAsk(null);setName(byId[tacticSlotId(n)]?.name||'');
  }
  function load(tactic) {
    setSetup(loadTacticPreset(state,setup,tactic));
    setLoaded(tactic.id);
    setName(tactic.name);
    setNotice(`「${tactic.name}」を呼び出しました。適用するには設定を保存してください`);
  }
  async function saveSlot() {
    setAsk(null);
    const nm=name.trim()||slotTactic?.name||`戦術${slot}`;
    if(!await onSave({...setup,preset:{id:slotId,name:nm}}))return;
    setLoaded(slotId);setName(nm);setNotice(`枠${slot}に保存しました`);
  }
  async function removeSlot() {
    setAsk(null);
    if(!await onDelete(slotId))return;
    const next=deleteTacticPreset(state,slotId);
    if(state.club.lineup.tactic===slotId||loaded===slotId){setSetup(baseSetup(next));setLoaded(next.club.lineup.tactic);}
    setName('');setNotice(`枠${slot}を削除しました`);
  }
  const inUse=state.club.lineup.tactic;
  const presetTab=html`<section class="tactic-presets soft-card">
    <div class="slot-grid" role="group" aria-label="プリセットの枠">
      ${slotNos.map(n=>{const t=byId[tacticSlotId(n)];return html`<button key=${n} class="slot-cell" data-empty=${t?'0':'1'} aria-pressed=${n===slot} aria-label=${t?`枠${n} ${t.name} ${t.shape.def}${t.id===inUse?' 使用中':''}`:`枠${n} 空き`} disabled=${busy} onClick=${()=>pick(n)}>
        <b>${n}</b>${t?html`<span><strong>${t.name}</strong><small>${t.shape.def}</small></span>${t.id===inUse?html`<${LineIcon} name="check" className="line-icon slot-use"/>`:null}`:html`<${LineIcon} name="plus" className="line-icon slot-empty"/>`}
      </button>`;})}
    </div>
    <aside class="slot-panel" aria-label=${`枠${slot}の操作`}>
      <p class="slot-count"><${LineIcon} name="report"/> <b>${slot}</b> <small>${presets.length}/${TACTIC_PRESET_LIMIT}</small></p>
      <input value=${name} maxLength="10" placeholder=${`戦術${slot}`} aria-label="戦術の名前" onInput=${e=>setName(e.currentTarget.value)}/>
      ${ask?html`<p class="slot-ask" role="alert">${ask==='over'?'上書きする？':slotTactic&&slotTactic.id===inUse&&presets.length>1?'使用中。削除する？':'削除する？'}</p>
        <div class="slot-actions"><button class=${ask==='del'?'danger':'primary'} disabled=${busy} onClick=${ask==='over'?saveSlot:removeSlot}><${LineIcon} name="check"/> はい</button><button disabled=${busy} onClick=${()=>setAsk(null)}>やめる</button></div>`
      :html`<div class="slot-actions">
        <button disabled=${busy||!slotTactic} onClick=${()=>load(slotTactic)}><${LineIcon} name="load"/> 呼び出す</button>
        <button disabled=${busy||!complete} onClick=${()=>slotTactic?setAsk('over'):saveSlot()}><${LineIcon} name="save"/> 保存</button>
        <button class="danger" disabled=${busy||!slotTactic||presets.length<=1} onClick=${()=>setAsk('del')}><${LineIcon} name="trash"/> 削除</button>
      </div>`}
      <p role="status">${complete?notice:'スタメン11人・控え7人を選んでください'}</p>
    </aside>
  </section>`;
  return html`<main class="coach-screen tactics-screen soft-ui"><header class="screen-tabs"><div class="match-tabs soft-tabs">${['スタメン','スタイル','ポジショニング','セットプレー','個人指示','プリセット'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}><${LineIcon} name=${TACTIC_TAB_ICONS[t]}/> ${t==='ポジショニング'?'配置':t}</button>`)}</div><${ScreenHelp} topic="戦術"/><span role="status">${tab==='プリセット'?'':complete?notice:'保存するにはスタメン11人・控え7人を選んでください'}</span><button class="primary" disabled=${busy||!complete} onClick=${()=>save(current?{id:current.id}:undefined)}>設定を保存</button></header><div class="screen-body">${tab==='プリセット'?presetTab:tab==='スタメン'?html`<${LineupEditor} state=${state} setup=${setup} onChange=${setSetup} busy=${busy} compactPitch=${true}/>`:tab==='体調'?html`<${FitnessPlanning} state=${state} setup=${setup}/>`:tab==='10人配置'?html`<${TenPlayerZones} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='セットプレー'?html`<${SetPieces} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='個人指示'?html`<${PersonalInstructions} base=${true} state=${state} setup=${setup} disabled=${busy} onChange=${setSetup}/>`:tab==='スタイル'?html`<${TacticControls} value=${setup.tactics} onChange=${tactics=>setSetup({...setup,tactics})} disabled=${busy}/>`:html`<${ZoneEditor} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`}</div></main>`;
}

export function TenPlayerZones({state,setup,onChange,busy}) {
  const [missing,setMissing]=useState(1),positions=slotPositions(setup.formation),custom=setup.zones10?.[missing];
  function change(zones){const plans={...setup.zones10};if(zones)plans[missing]=zones;else delete plans[missing];onChange({...setup,zones10:Object.keys(plans).length?plans:undefined});}
  return html`<section class="ten-zones"><header><label>退場する持ち場<select aria-label="退場する持ち場" value=${missing} onChange=${e=>setMissing(+e.currentTarget.value)}>${positions.slice(1).map((pos,i)=>{const p=state.persons[setup.selection[i+1]];return html`<option value=${i+1}>持ち場${i+1} · ${pos} · ${p?`${p.play.no} ${p.name.join(' ')}`:'空き枠'}${setup.zones10?.[i+1]?'（設定済み）':''}</option>`;})}</select></label><strong>${custom?'個別設定':'自動'}</strong><button disabled=${busy||!custom} onClick=${()=>change(undefined)}>この退場時を自動に戻す</button></header>
    ${custom?html`<p>GKを含む10人の配置。退場する選手を除いた9人の担当範囲を編集します。</p><${ZoneEditor} key=${missing} state=${state} setup=${{...setup,zones:custom}} onChange=${next=>change(next.zones)} busy=${busy} excludedSlot=${missing}/>`:html`<div class="empty-state"><h3>退場時は自動でカバー</h3><p>近い味方2人が空いた領域を引き継ぎます。個別設定は1人退場時に適用され、交代しても持ち場に引き継がれます。GKの退場と複数退場はこの画面の設定対象外です。</p><button disabled=${busy} onClick=${()=>change(structuredClone(setup.zones||ZONES[setup.formation]))}>通常配置を元に個別設定を作る</button></div>`}
  </section>`;
}
