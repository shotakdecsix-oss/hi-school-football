import {layoutPins,facePinSizes} from './pinLayout.js';
import {fatigueShown} from './fatigueShown.js';
import {fatigueSwaps} from '../sim/fatigueRest.js';
import './compactTop.js';
import {FormationPreview} from './formationPreview.js';
import {ScreenHelp} from './coachHelp.js';
import {usePreference} from './preferences.js';
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {FORMATIONS} from '../data/formations.js';
import {ZONES} from '../data/zones.js';
import {TACTICS,normTactics} from '../data/tactics.js';
import {ownPlayers,primaryPosition,isActivePlayer,roleScore} from '../sim/players.js';
import {RegBadge} from './regBadge.js';
import {regPosition} from '../sim/regPosition.js';
import {baseSetup,loadTacticPreset,TACTIC_PRESET_LIMIT,tacticSlotId,tacticSlotNo,deleteTacticPreset,saveTacticSlot,renameTacticSlot,automaticLineup,slotPositions,officialPlayerStats,slotAptitude,BENCH_POSITIONS,normBenchPos,placeBench,selectionSize,hasStartingEleven} from '../sim/friendly.js';
import {fatigueLevel} from '../sim/fatigueRest.js';
import {calendar} from '../sim/clock.js';
import {emptyMatchStats} from '../sim/training.js';
import {orderedPlayers} from '../sim/coach.js';
import {ZONE_ROWS,ZONE_COLUMNS,region,zoneCoverage} from '../sim/zoneLayout.js';
import {Radar,radarValues} from './players.js';
import {abilityValueClass} from './abilityLabels.js';
import {squadRatings,starsLabel} from '../sim/playerPresentation.js';
import {fatigueLabel} from './playerMood.js';
import {Portrait} from './portrait.js';
import {PlayerLabel,LabelHelpLink,formArrow,playerTypeShort,traitIcons,usePlayerTypeReference,playerLabelText,formPercent} from './playerLabel.js';
import {PersonalInstructions} from './personalInstr.js';
import {SetPieces} from './matchPlans.js';
import {FitnessPlanning} from './fitnessPlanning.js';
import {FormationFamiliarity} from './formationFamiliarity.js';
import {cohesionInput,currentTactics} from '../sim/cohesion.js';
import {FamGauge,StyleFamRow,styleAverages,teamFam} from './styleFamiliarity.js';
import {TACTIC_STYLES} from '../data/tacticStyles.js';
import {usePlayerPreview} from './playerCard.js';
import {PlayerHoldDetail} from './playerDetail.js';
import {FamiliarityMeter,LineupLines,LinkLegend,lineupLinks,lineupPoints} from './lineupCohesion.js';
import {toggleCell} from '../render/zoneedit.js';
import {ROLE_NAME,ROLE_CLS} from '../data/roles.js';
import {LineIcon} from './lineIcon.js';
import {ExtremeOutlook,ComboLines} from './extremeOutlook.js';
import {lineupOutlook} from '../sim/extremeOutlook.js';
import { TacticsBook } from './tacticsLibrary.js';
import {ShapeEditor,RoleStep} from './shapeEditor.js';
import {shapeZones,shapeName} from '../data/shape.js';
import {shapeNearest,stdRoleAt,roleChoicesAt,roleLikeZones,autoShapeZones} from '../sim/friendly.js';
import { TabRow } from './bars.js';

const TACTIC_TAB_ICONS={
  スタメン:'team',スタイル:'target',ポジショニング:'instr',
  セットプレー:'tech',個人指示:'player',戦術帳:'report'
};
// fam（戦術画面だけ）: {styles:{id:先発平均}, now:保存中の指示での値, next:編集中の指示での値}。無ければ浸透を出さない
export function TacticControls({value,onChange,disabled=false,fam=null}) {
  const [tab,setTab]=useState('スタイル');
  const groups=['スタイル','攻撃','守備','切り替え'];
  return html`<section class="compact-tactics"><${TabRow} current=${tab} onSelect=${setTab} items=${groups.map(t=>({id:t,label:t}))}/>
    ${fam?html`<${StyleFamRow} fam=${fam} tactics=${value}/>`:null}
    ${tab==='スタイル'?html`<div class="style-grid">${TACTIC_STYLES.map(({id,name,desc,tac})=>html`<button disabled=${disabled} aria-pressed=${JSON.stringify(normTactics(tac))===JSON.stringify(value)} onClick=${()=>onChange(normTactics(tac))}><b>${name}</b><small>${desc}</small>${fam?html`<${FamGauge} value=${fam.styles[id]} label=${`${name}の浸透（先発平均）`}/>`:null}</button>`)}</div>`:html`<div class="instruction-grid">${TACTICS.filter(t=>t.group===tab).map(t=>html`<label><span>${t.name}${!t.on?'（未対応）':''}</span><select aria-label=${t.name} disabled=${disabled||!t.on} value=${value[t.key]} onChange=${e=>onChange({...value,[t.key]:+e.currentTarget.value})}>${[-1,-.5,0,.5,1].map(v=>html`<option value=${v}>${v===0?'中間':`${v<0?t.lo:t.hi}${Math.abs(v)===.5?'・少し':''}`}</option>`)}</select></label>`)}</div>`}</section>`;
}
const fullName=p=>p.name.join(' ');
const focusPickerClose=button=>button?.focus({preventScroll:true});
export function PlayerPin({player,position,selected,onClick,style,stars,role,roleChanged,familiarity=1,live,compact,face,hold,value}) {
  const typeReference = usePlayerTypeReference();
  if(!player)return html`<button class="player-pin vacant" style=${style} aria-pressed=${!!selected} onClick=${onClick} aria-label=${`${position} 空き枠`}><b>${position}</b><small>空き枠</small></button>`;
  if (live) {
    const name = Array.isArray(player.name) ? fullName(player) : player.name;
    const no = player.play?.no ?? player.no, percent = live.fitness?.percent;
    return html`<button ...${hold} class="player-pin live-pin" style=${style} aria-pressed=${!!selected} aria-disabled=${!!live.blocked}
      aria-label=${`${no} ${name} ${position} ${percent ?? '―'}% ${live.status || ''}`} onClick=${live.blocked ? undefined : onClick}>
      <span class="live-pin-id"><b>${no}</b> ${name}</span>
      <small>${live.status || role || position}${percent == null ? null : html` <b data-tone=${live.fitness?.tone}>${percent}%</b>`}</small>
      <span class="live-pin-meter" data-tone=${live.fitness?.tone}><i style=${{width:`${percent ?? 0}%`}}/></span>
    </button>`;
  }
  const fatigue = player.play.cond.fatigue;
  const level=fatigueLevel(fatigue);
  const pinClass=`player-pin ${selected?'selected':''} ${level?'tired fatigue-'+level:''}`;
  const mark=value??starsLabel(stars); // value: 学校の外（J）は★でなく総合。浸透率の仕組みも無い
  const label=`${player.play.no} ${fullName(player)} ${position} ${value===undefined?`${starsLabel(stars)} スタイル理解度 ${Math.round(familiarity*100)}%`:`総合 ${value}`}${fatigueShown.on?` 疲労 ${Math.round(fatigue)}/100`:''} 調子${formArrow(player)}${regPosition(player)?` 登録 ${regPosition(player)}`:''}`;
  const compactLabel=()=>[label,ROLE_NAME[role]||role,player.grade?`${player.grade}年`:'',playerTypeShort(player,typeReference),...traitIcons(player).map(t=>t.name)].filter(Boolean).join(' · ');
  // face={w,h}: 顔・番号と名前・型・調子・学年・★だけ。特性・登録・役割の位置・理解度・疲労は長押しの説明に残す
  if(face){
    const top=face.h>=74,narrow=face.w<80;
    return html`<button ...${hold} class=${pinClass+' compact-pin face-pin'+(top?' face-top':'')+(narrow?' face-narrow':'')} style=${style} aria-pressed=${!!selected} onClick=${onClick} aria-label=${compactLabel()} title=${compactLabel()}>
      <${Portrait} player=${player} size=${top?31:face.w<104?22:28}/><span class="fp-text"><span class="fp-name"><b>${player.play.no}</b> ${narrow?player.name[0]:fullName(player)}</span><span class="fp-type">${playerTypeShort(player,typeReference)}</span>
      <span class="fp-foot"><span aria-hidden="true">${formArrow(player)}</span>${player.grade?html`<span class="fp-grade">${player.grade}年</span>`:null}<span class="fp-stars">${mark}</span></span></span></button>`;
  }
  if(compact)return html`<button ...${hold} class=${pinClass+' compact-pin'} style=${style} aria-pressed=${!!selected} onClick=${onClick}
    aria-label=${compactLabel()} title=${compactLabel()}>
    <span class="compact-pin-main"><${Portrait} player=${player} size=${24}/><span class="compact-pin-id"><span class="cp-name"><b>${player.play.no}</b> ${fullName(player)}</span>
      <span class="cp-type"><b>${position}</b><span class="cp-style">${playerTypeShort(player,typeReference)}</span><span class="cp-form" aria-hidden="true">${formArrow(player)}</span></span></span></span>
    <span class="compact-pin-meta"><span class=${'cp-role'+(roleChanged?' changed':'')}>${role||''}</span>${level==='high'?html`<small class="fatigue-tag">疲労大</small>`:null}
      <svg viewBox="0 0 50 10" aria-hidden="true">${Array.from({length:5},(_,i)=>html`<path d="M5 0 6.5 3.2 10 3.6 7.5 6.1 8.1 10 5 8.1 1.9 10 2.5 6.1 0 3.6 3.5 3.2Z" transform=${'translate('+i*10+' 0)'} fill=${i<stars?'#966000':'#d9cbb0'}/>`)}</svg>
      ${player.grade?html`<small class="cp-grade">${player.grade}年</small>`:null}<${RegBadge} player=${player} short=${true}/>${traitIcons(player).map(t=>html`<span class="cp-trait" aria-hidden="true">${t.icon}</span>`)}</span>
    <span class="compact-pin-bars" aria-hidden="true"><span><i style=${{width:`${familiarity*100}%`}}/></span>${fatigueShown.on?html`<span><i data-level=${level} style=${{width:`${fatigue}%`}}/></span>`:null}</span>
  </button>`;
  return html`<button ...${hold} class=${pinClass} style=${style} aria-pressed=${!!selected} onClick=${onClick} aria-label=${label}>
    <i class="pin-pos">${position}</i>${role?html`<i class=${`pin-role${roleChanged?' changed':''}`} aria-label=${`役割 ${ROLE_NAME[role]||role}`}>${role}</i>`:null}
    <span class="pin-head"><${Portrait} player=${player} size=${28}/><span class="pin-no"><span class="pin-nog"><b>${player.play.no}</b>${player.grade?html`<small class="pin-grade">${player.grade}年</small>`:null}</span><small class="pin-stars">${mark}</small></span></span>
    <small class=${`pin-name${fullName(player).length>8?' xlong':fullName(player).length>6?' long':''}`}>${fullName(player)}</small><small class="pin-type">${playerTypeShort(player, typeReference)}</small>
    <small class="pin-marks"><${RegBadge} player=${player} short=${true}/>${traitIcons(player).map(t=>html`<span role="img" aria-label=${`${t.kind==='weapon'?'武器':'スキル'} ${t.name}`} title=${`${t.name}：${t.desc}`}>${t.icon}</span>`)}${formArrow(player)}</small>
    <${FamiliarityMeter} value=${familiarity} bare=${true}/>
    ${fatigueShown.on?html`<span class="pin-fatigue-row"><span class=${level==='high'?'fatigue-tag':''}>${level==='high'?'疲労大':'疲労'}</span><i class="pin-fatigue"><i data-level=${level} style=${{width:`${fatigue}%`}}/></i></span>`:null}
  </button>`;
}
export function LineupPitch({ children, corner, label = 'スタメンの配置' }) {
  return html`<div class="lineup-pitch-scroll"><div class="team-pitch" aria-label=${label}>
    <div class="pitch-markings"></div><span class="attack-direction" aria-label="攻める向き">→</span>
    ${corner}<div class="lineup-slots">${children}</div>
  </div></div>`;
}
// 自由な配置の連携の線: 近い陣形の隣どうし（NEIGHBORS）をスロットの対応で配置の枠に移す
// 役割の「？」: 役割で変わるのは動き方の土台と適性だけ（置いた場所は変わらない）。動きが同じ役割の組を示す
function RoleQ({role,same,free}){
  return html`<details class="role-q"><summary aria-label="役割の説明"><span aria-hidden="true">？</span></summary><div class="role-q-body">
    <p>役割で変わるのは動き方と適性。${free?'立つ場所は変わりません。':''}</p>
    ${same.length?html`<p>${ROLE_NAME[role]}と${same.map(r=>ROLE_NAME[r]).join('・')}は動きが同じで、適性だけが違います。</p>`:null}
  </div></details>`;
}
function shapeLinks(shape,formation,ids,link,selected){
  const slots=shapeNearest(shape).slots,inv=[];slots.forEach((q,s)=>{inv[q]=s;});
  const idsF=[];slots.forEach((q,s)=>{idsF[q]=ids[s];});
  return lineupLinks(formation,idsF,link,selected===null||selected===undefined||selected>10?selected:slots[selected]).map(x=>({...x,a:inv[x.a],b:inv[x.b]}));
}
// 層3 L3-2: 配置の編集の3段（配置 → 役割 → 局面）。同じ図の場所で切り替える
const SHAPE_STEPS=[['配置','team'],['役割','player'],['局面','instr']];
function ShapeSteps({state,setup,onChange,busy,onClose}){
  const [step,setStep]=useState('配置');
  const head=html`<div class="shape-steps" role="group" aria-label="配置の編集の段">${SHAPE_STEPS.map(([s,icon],i)=>html`<button aria-pressed=${step===s} onClick=${()=>setStep(s)} aria-label=${`${i+1} ${s}`}><${LineIcon} name=${icon}/>${s}</button>`)}<button onClick=${onClose} aria-label="編集を終える" title="編集を終える"><${LineIcon} name="check"/></button></div>`;
  const p={state,setup,onChange,busy,head};
  return step==='配置'?html`<${ShapeEditor} ...${p}/>`:step==='役割'?html`<${RoleStep} ...${p}/>`:html`<${ZoneEditor} ...${p}/>`;
}
export function LineupEditor({state,setup,onChange,busy,eligible=()=>true,matchDay=false,compactPitch=false,openBench=false,lead=null,suspended=null,badge=null,fold=null}) {
  const pro=state.pro; // J: 成長・浸透・学年が無く、強さは総合で見せる（ui/proTactics.js）
  const side=compactPitch&&!state.national; // B165: 高校の横画面はピッチを高さに収め、控えを右に常時表示
  const [shapeEdit,setShapeEdit]=useState(false),[detailId,setDetailId]=useState(null),[undoSel,setUndoSel]=useState(null),[slot,setSlot]=useState(null),[bench,setBench]=useState(openBench),[swapMode,setSwapMode]=useState(false),[swapFrom,setSwapFrom]=useState(null),[swapNote,setSwapNote]=useState('');
  const quick=usePlayerPreview(),holdOf=p=>p?quick.bind(p):undefined; // カード・控えの長押しで詳細
  const [linksFront,setLinksFront]=useState(false),legend=html`<${LinkLegend} front=${linksFront} onFront=${()=>setLinksFront(v=>!v)}/>`;
  const [order,setOrder]=usePreference(pro?'lineup.order.pro':'lineup.order',pro?'位置':'学年'),[minApt,setMinApt]=usePreference('lineup.minApt',1);
  const typeReference=usePlayerTypeReference();
  const picker=useRef(null);
  const selectedPin=useRef(null);
  const sideMain=useRef(null),[pitchBox,setPitchBox]=useState(null);
  useEffect(()=>{
    const el=side?sideMain.current?.querySelector('.team-pitch'):null;if(!el)return;
    const observer=new ResizeObserver(()=>setPitchBox(old=>old?.w===el.clientWidth&&old?.h===el.clientHeight?old:{w:el.clientWidth,h:el.clientHeight}));
    observer.observe(el);return()=>observer.disconnect();
  },[side,shapeEdit]);
  const {selection,formation}=setup;
  const roster=ownPlayers(state).filter(isActivePlayer),ratings=squadRatings(roster);
  const rate=(p,pos)=>pro?pro.rate(p,pos):starsLabel(ratings[p.id].stars);
  const free=setup.shape!==undefined,players=orderedPlayers(roster.filter(eligible),order),positions=slotPositions(formation,setup.shape);
  const size=selectionSize(state,eligible),benchCount=size-11;
  const benchPos=setup.benchPos||[];
  const editingStarter=slot!==null&&slot<11,position=positions[slot];
  function setBenchPos(i,pos){const bp=Array.from({length:Math.max(7,benchCount,benchPos.length)},(_,n)=>benchPos[n]||null);bp[i]=pos||null;const selection=pos?placeBench(state,setup.selection,i,pos,eligible):setup.selection;onChange({...setup,selection,benchPos:bp.some(Boolean)?bp:undefined});}
  const current=state.persons[selection[slot]];
  const apt=(i,p)=>slotAptitude(formation,i,setup.roles,p,setup.shape);
  // 役割（自由な配置でも。B2′: 標準と選べる役割は配置の位置から＝エンジンと同じ shapeSlots。番号は配置の順番）
  const stdOf=i=>stdRoleAt(formation,i,setup.shape);
  const roleOf=i=>i>=1&&i<=10?(setup.roles?.[i]||stdOf(i)):null;
  const roleChoices=editingStarter&&slot>=1?roleChoicesAt(formation,slot,setup.shape):[];
  // 動きの土台（クラス）が同じ役割は、動きは同じで適性だけ違う（SB/WB・SMF/WG・AM/SS）
  const sameMove=r=>roleChoices.filter(x=>x!==r&&ROLE_CLS[x]===ROLE_CLS[r]);
  function setRole(r){const roles={...(setup.roles||{})};if(r===stdOf(slot))delete roles[slot];else roles[slot]=r;onChange({...setup,roles:Object.keys(roles).length?roles:undefined});}
  // 比較する選手は、同じ枠の評価軸で揃える。
  const keeper=editingStarter?position==='GK':current?primaryPosition(current)==='GK':null;
  const reference=current?radarValues(current,keeper):undefined;
  const candidates=slot===null?[]:players.filter(p=>!editingStarter||apt(slot,p)>=minApt).sort((a,b)=>
    order==='★が多い順'?(pro?pro.value(b)-pro.value(a):0)||ratings[b.id].stars-ratings[a.id].stars||ratings[b.id].score-ratings[a.id].score:
      editingStarter?apt(slot,b)-apt(slot,a):benchPos[slot-11]?(b.play.pos[benchPos[slot-11]]||0)-(a.play.pos[benchPos[slot-11]]||0):0);
  const officialStats=slot!==null?officialPlayerStats(state,calendar(state.clock.day).season):new Map();
  const starters=selection.slice(0,11).filter(Boolean);
  // 公式戦も練習試合も prepareFriendly を通る。試合入力の丸めと省略規則をそのまま使う。
  const cohesion=cohesionInput(state,selection.filter(Boolean),setup.tactics);
  const familiarity=id=>cohesion?.fam[id]??1;
  const basePoints=lineupPoints(setup.shape||FORMATIONS[formation]);
  // 右下の連携の凡例も避ける
  const pins=side&&pitchBox?layoutPins(basePoints,pitchBox.w,pitchBox.h,[{x:pitchBox.w-106,y:pitchBox.h-17,w:212,h:34},
    // 左上の「疲労大 N人」（B140）も避ける
    ...(badge&&fatigueSwaps(state,setup,eligible).length?[{x:62,y:44,w:116,h:46}]:[])],facePinSizes(basePoints,pitchBox.w,pitchBox.h)):null;
  const points=pins?.points||basePoints;
  const links=free?shapeLinks(setup.shape,formation,selection.slice(0,11),cohesion?.link??[],swapMode?swapFrom:slot):lineupLinks(formation,selection.slice(0,11),cohesion?.link??[],swapMode?swapFrom:slot);
  const outlook=lineupOutlook(state,setup); // 連携の見込み（戦術・試合前で同じ。選手を替えるたびに作り直す）
  const average=!starters.length?null:pro?starters.reduce((sum,id)=>sum+Number(pro.value(state.persons[id])),0)/starters.length:starters.reduce((sum,id)=>sum+roleScore(state.persons[id]),0)/(starters.length*10);
  const summary=html`${starters.length}/11${average===null?null:html` · 平均 <span class=${abilityValueClass(average)}>${average.toFixed(1)}</span>`}`;
  const reserves=selection.slice(11).filter(Boolean).length;

  function recommend(mode){onChange({...setup,selection:pro?pro.auto(setup):automaticLineup(state,formation,eligible,mode,setup.benchPos,setup.shape)});}
  // 選手同士の入れ替え（先発どうし・先発と控え）。1人目→2人目の順にタップ。入れ替えた先の適性をすぐ示す。
  function tap(i,event){
    if(!swapMode){selectedPin.current=event?.currentTarget;setSlot(i);return;}
    if(swapFrom===null){setSwapFrom(i);setSwapNote('');return;}
    if(swapFrom===i){setSwapFrom(null);return;}
    const next=Array.from({length:size},(_,n)=>selection[n]??null);
    [next[swapFrom],next[i]]=[next[i],next[swapFrom]];
    const where=n=>n<11?positions[n]:`控え${n-10}`,moved=(n,id)=>{const p=state.persons[id];return p?`${p.name.join(' ')}→${where(n)}${n<11?`（適性 ${apt(n,p)}/20）`:''}`:`${where(n)}は空き枠`;};
    setSwapNote(`入れ替えました: ${moved(swapFrom,next[swapFrom])} / ${moved(i,next[i])}`);
    onChange({...setup,selection:next});setSwapFrom(null);
  }
  function toggleSwap(){setSwapMode(!swapMode);setSwapFrom(null);setSwapNote('');setSlot(null);}
  function closePicker(){setSlot(null);if(compactPitch)selectedPin.current?.focus({preventScroll:true});}
  function select(id){
    const next=Array.from({length:size},(_,i)=>selection[i]??null);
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
  const pitchTools=html`<div class="lineup-pitch-tools">${legend}
    ${compactPitch?pitchSummary:editingStarter?html`<button type="button" onClick=${()=>picker.current?.scrollIntoView({block:'start'})}>候補へ ↓</button>`:null}</div>`;
  // タブと見出しの開閉。閉じている間は、開始のボタンもここに出す（戦術の保存は帯にある）
  const foldRow=side&&fold?html`<div class="side-row side-fold"><button type="button" class="fold-toggle" aria-expanded=${!fold.closed} onClick=${fold.onToggle}>${fold.closed?'▼ タブを表示':'▲ タブを隠す'}</button>${fold.closed?fold.primary:null}</div>`:null;
  // 配置の編集は図を広く使う（スタメンの道具は閉じるまで隠す）
  if(shapeEdit)return html`<section class=${compactPitch?'lineup-workspace compact-lineup shape-mode':'lineup-workspace shape-mode'}>${foldRow}<${ShapeSteps} state=${state} setup=${setup} onChange=${onChange} busy=${busy} onClose=${()=>setShapeEdit(false)}/></section>`;
  // 自由な配置のときは実際の形を出す。同じ形を選んでも配置は戻さない
  const shownShape=shapeLabel(setup),formationNames=Object.keys(FORMATIONS);
  const toolFormation=html`<label><select aria-label="フォメ" value=${shownShape} disabled=${busy} onChange=${e=>{const f=e.currentTarget.value;if(f!==shownShape&&FORMATIONS[f])onChange({...setup,formation:f,shape:undefined,zones:undefined,zones10:undefined,roles:undefined});}}>${(formationNames.includes(shownShape)?formationNames:[shownShape,...formationNames]).map(f=>html`<option value=${f}>${f}</option>`)}</select></label>`,toolShape=html`<button aria-pressed=${shapeEdit} disabled=${busy} onClick=${()=>{setShapeEdit(!shapeEdit);setSlot(null);setSwapMode(false);setSwapFrom(null);setBench(false);}}><${LineIcon} name="team"/> ${shapeEdit?'配置を閉じる':free?`配置 ${shapeName(setup.shape)}`:'配置を編集'}</button>`,toolRec=html`<button disabled=${busy} onClick=${()=>recommend(matchDay?'win':'base')} title=${matchDay?null:'能力・適性で選出'}>${matchDay?'勝ちに行く':'自動選出'}</button>`;
  const toolExp=html`${matchDay?html`<button disabled=${busy} onClick=${()=>recommend('experience')}>調整・経験を優先</button>`:null}`,toolClear=html`<button disabled=${busy||!selection.some(Boolean)} onClick=${()=>{setUndoSel(selection.slice());onChange({...setup,selection:Array(size).fill(null)});}} aria-label="全枠を空にする" title="全枠を空にする"><${LineIcon} name="trash"/> 空にする</button>`,toolUndo=html`${undoSel&&!selection.some(Boolean)?html`<button disabled=${busy} onClick=${()=>{onChange({...setup,selection:undoSel});setUndoSel(null);}}>元に戻す</button>`:null}`,toolSwap=html`<button aria-pressed=${swapMode} aria-label=${swapMode?'入れ替えを終える':'選手を入れ替える'} disabled=${busy} onClick=${()=>{toggleSwap();setShapeEdit(false);}}>${swapMode?'入れ替えを終える':html`<${LineIcon} name="transfer"/> 入れ替え`}</button>`;
  const benchGrid=html`<div class="bench-grid">${Array.from({length:benchCount},(_,i)=>{
      const p=state.persons[selection[11+i]];
      const fatigue=p?.play.cond.fatigue;
      const fatigueText=p?`${fatigueLabel(fatigue)} ${Math.round(fatigue)}/100`:'';
      const posSelect=pro?null:html`<select class="bench-pos" aria-label=${`控え${i+1}のポジション`} value=${benchPos[i]||''} disabled=${busy} onChange=${e=>setBenchPos(i,e.currentTarget.value)}>
          <option value="" aria-label="ポジション指定なし">${compactPitch?'—':'ポジション指定なし'}</option>${BENCH_POSITIONS.map(x=>html`<option value=${x}>${x}</option>`)}
        </select>`;
      if(side){
        // 横画面の控えは1人1行。学年・疲労・理解度は読み上げと長押しの説明に残す
        const detail=p?[`控え${i+1}`,playerLabelText(p,typeReference),primaryPosition(p),pro?`総合 ${rate(p)}`:starsLabel(ratings[p.id].stars),p.grade?`${p.grade}年`:'',fatigueShown.on&&`疲労 ${fatigueText}`,!pro&&`スタイル理解度 ${Math.round(familiarity(p.id)*100)}%`].filter(Boolean).join(' · '):`控え${i+1} 空き枠`;
        const form=p?formPercent(p):null;
        return html`<div class=${pro?'bench-slot no-pos':'bench-slot'}>${posSelect}
          <button ...${holdOf(p)} aria-pressed=${swapFrom===i+11} aria-label=${detail} title=${detail} onClick=${event=>tap(i+11,event)}>${p?html`
            <b class="br-name">${p.play.no} ${fullName(p)}</b><span class="br-type">${playerTypeShort(p,typeReference)}</span>
            <span class="br-marks"><${RegBadge} player=${p} short=${true}/>${traitIcons(p).map(t=>html`<span>${t.icon}</span>`)}</span>
            <span class="br-form">${form===null?'':formArrow(p)}</span><b class="br-stars">${rate(p)}</b>`:html`<span>控え${i+1} · 空き枠</span>`}</button>
        </div>`;
      }
      return html`<div class="bench-slot">${posSelect}
        <button ...${holdOf(p)} aria-pressed=${swapFrom===i+11} onClick=${event=>tap(i+11,event)}>${p?html`
          <${Portrait} player=${p}/>
          <span class="bench-copy"><${PlayerLabel} player=${p} number=${true}/> <b class="bench-stars">${starsLabel(ratings[p.id].stars)}</b>
            <small>${primaryPosition(p)} <${RegBadge} player=${p}/> ${p.grade?` · ${p.grade}年`:''}
              ${!fatigueShown.on?null:compactPitch?html`<meter min="0" max="100" value=${fatigue} title=${fatigueText} aria-label=${`疲労 ${fatigueText}`}></meter>`:` · ${fatigueText}`}</small>
            <${FamiliarityMeter} value=${familiarity(p.id)} bare=${compactPitch}/>
          </span>`:html`<span>控え${i+1} · 空き枠</span>`}</button>
      </div>`;
    })}</div>`;
  const pitchView=html`<${LineupPitch} corner=${compactPitch?null:pitchSummary}>${pro?null:html`<${LineupLines} points=${points} links=${links}/><${ComboLines} points=${points} combos=${outlook.combos}/>`}
      ${points.map(([x,y],i)=>html`<${PlayerPin} key=${i} player=${state.persons[selection[i]]} hold=${holdOf(state.persons[selection[i]])} position=${positions[i]} stars=${ratings[selection[i]]?.stars} value=${pro&&state.persons[selection[i]]?rate(state.persons[selection[i]],positions[i]):undefined} familiarity=${familiarity(selection[i])} selected=${slot===i||swapFrom===i} role=${roleOf(i)} roleChanged=${i>=1&&!!setup.roles?.[i]} compact=${compactPitch} face=${side?pins||{w:92,h:76}:undefined} onClick=${event=>tap(i,event)} style=${{left:`${x}%`,top:`${y}%`}}/>`)}
    <//>`;
  const rosterPicker=html`${slot!==null?html`<div ref=${picker} class=${`roster-picker${editingStarter?' starter-picker':''}`}>
      <header><strong>${editingStarter?position:`控え${slot-10}`}の候補</strong>
        ${roleChoices.length>1?html`<label>役割 <select aria-label="役割" value=${roleOf(slot)} disabled=${busy} onChange=${e=>setRole(e.currentTarget.value)}>${roleChoices.map(r=>html`<option value=${r}>${ROLE_NAME[r]}${r===stdOf(slot)?'（標準）':''}</option>`)}</select></label><${RoleQ} role=${roleOf(slot)} same=${sameMove(roleOf(slot))} free=${free}/>`:editingStarter?html`<small>役割 ${ROLE_NAME[roleOf(slot)]||roleOf(slot)||'GK'}（固定）</small>`:null}
        <select aria-label="候補の並び順" value=${order} onChange=${e=>setOrder(e.currentTarget.value)}>${pro?null:html`<option>学年</option>`}<option>位置</option><option value="★が多い順">${pro?'総合が高い順':'★が多い順'}</option></select>
        <label>適性 <select aria-label="候補の最低適性" value=${minApt} disabled=${!editingStarter} onChange=${e=>setMinApt(+e.currentTarget.value)}>${Array.from({length:21},(_,n)=>html`<option value=${n}>${n}以上${n===0?'（全員）':''}</option>`)}</select></label>
        <button disabled=${busy||!current} onClick=${()=>select(null)}>この枠を空にする</button>
        ${pro&&current?html`<button onClick=${()=>setDetailId(current.id)}>詳細</button>`:null}
        <button ref=${compactPitch&&editingStarter?focusPickerClose:null} onClick=${closePicker}>閉じる</button>
      </header>
      ${current?html`<div class="candidate-legend"><span>実線 · 候補</span><span>点線 · <${PlayerLabel} player=${current} number=${compactPitch} grade=${true}/>（現在）</span>
        ${compactPitch&&editingStarter?html`<span>${rate(current)}${fatigueShown.on?` · 疲労 ${Math.round(current.play.cond.fatigue)}/100`:''}</span>${pro?null:html`<${FamiliarityMeter} value=${familiarity(current.id)}/>`}`:null}
      </div>`:null}
      <div class="compact-candidates">
        ${!candidates.length?html`<p>適性${minApt}以上の候補はいません。下限を下げて確認できます。</p>`:null}
        ${candidates.map(p=>{
          const stats=officialStats.get(p.id)||emptyMatchStats(),chosen=selection.indexOf(p.id);
          const selectionLabel=chosen<0?'ベンチ外':chosen<11?`${positions[chosen]}で選択済み`:'控え';
          return html`<button key=${p.id} disabled=${busy} aria-pressed=${current?.id===p.id} onClick=${()=>select(p.id)}>
            <${Portrait} player=${p}/>
            <div class="candidate-details"><b><${PlayerLabel} player=${p} number=${true}/> · ${p.grade?`${p.grade}年 `:''}${primaryPosition(p)} <${RegBadge} player=${p}/> · ${rate(p)}</b>
              <small><strong class="candidate-status">${selectionLabel}</strong> · 適性${editingStarter?apt(slot,p):'—'} · ${pro?pro.note(p)+' · ':`${fatigueLabel(p.play.cond.fatigue)} ${Math.round(p.play.cond.fatigue)}/100 · `}${state.national||pro?'':`公式戦 ${stats.apps}試合 ${stats.min}分 · `}${stats.g}G ${stats.a}A</small></div>
            <${Radar} values=${radarValues(p,keeper??(primaryPosition(p)==='GK'))} comparison=${reference} compact=${true}
              label=${reference?`${p.name.join(' ')}と${current.name.join(' ')}の能力比較`:undefined}/>
          </button>`;
        })}
      </div>
    </div>`:null}`;
  const detailView=pro?(quick.preview||detailId?pro.detail(quick.preview?.player.id??detailId,()=>{setDetailId(null);quick.close();}):null):quick.preview?html`<${PlayerHoldDetail} player=${quick.preview.player} onClose=${quick.close}/>`:null;
  if(side)return html`<section class="lineup-workspace compact-lineup side-lineup">
    <div class="side-body">
      <div class="side-left">
        <div class=${`side-main${linksFront?' links-front':''}`} ref=${sideMain} style=${pins?`--pin-w:${pins.w}px;--pin-h:${pins.h}px`:''}>${pitchView}${badge}
          ${swapGuide}${pro?null:legend}
        </div>
        <div class="side-info">${pro?null:html`<${ExtremeOutlook} state=${state} outlook=${outlook}/><${FormationFamiliarity} state=${state} setup=${setup}/>`}<span class="side-summary"><small>控え ${reserves}/${benchCount} · ${summary}</small><${LabelHelpLink} note="先発カードをタップすると役割・選手を変更できます。カードと控えは長押しで詳細。"/></span></div>
      </div>
      <div class="side-ops">
        ${foldRow}
        <div class="side-row">${toolFormation}${toolSwap}<details class="lineup-more" onClick=${e=>{if(e.target.closest('button'))e.currentTarget.open=false;}}><summary>おまかせ・他</summary><div>${toolRec}${toolExp}${toolClear}${toolShape}</div></details></div>
        ${lead}
        ${undoSel&&!selection.some(Boolean)?html`<div class="side-row">${toolUndo}</div>`:null}
        ${fold?.closed&&fold.note?html`<p class="fold-note" role="status">${fold.note}</p>`:null}
      </div>
      <aside class="side-bench" aria-label=${`控え ${reserves}/${benchCount}`}>
        ${suspended?.length?html`<div class="bench-head"><small>出場停止</small><button type="button" class="suspended-count" aria-haspopup="dialog" onClick=${e=>e.currentTarget.nextElementSibling.showModal()}>停止${suspended.length}人</button>
          <dialog class="suspended-dialog soft-ui" aria-label="出場停止"><div class="dialog-heading"><h2>出場停止</h2><button type="button" onClick=${e=>e.currentTarget.closest('dialog').close()}>閉じる</button></div><ul>${suspended.map(x=>html`<li><b>${x.name}</b> ${x.why}</li>`)}</ul></dialog></div>`:null}
        ${benchGrid}</aside>
    </div>
    ${rosterPicker}${detailView}
  </section>`;
  return html`<section class=${`lineup-workspace${compactPitch?' compact-lineup':''}${linksFront?' links-front':''}`}>
    <div class="lineup-toolbar bar-ops">
      ${toolFormation}
      ${toolShape}
      ${toolRec}
      ${toolExp}
      ${toolSwap}
      <button aria-pressed=${bench} onClick=${()=>{setBench(!bench);setShapeEdit(false);}}>${bench?'スタメンへ':`控え ${reserves}/${benchCount}`}</button>
      ${toolClear}
      ${toolUndo}
      ${bench?html`<small>${summary}</small>`:null}
      ${bench?html`<${LabelHelpLink}/>`:null}
      <${ExtremeOutlook} state=${state} outlook=${outlook}/>
      ${compactPitch&&swapMode&&!bench?html`<p class="pitch-swap-status" role="status">${swapNote||swapStatus}</p>`:html`<${FormationFamiliarity} state=${state} setup=${setup}/>`}
    </div>
    ${!compactPitch||bench?swapGuide:null}
    ${bench?benchGrid:html`${compactPitch?null:pitchTools}
    ${pitchView}${compactPitch?pitchTools:null}
    ${matchDay||pro||state.national||!compactPitch?html`<p class="pitch-caption">${compactPitch?'先発カードで役割・選手を変更':'先発カードで役割・選手を変更 · 右上は役割（色付きは変更中） · 理解は選択中のスタイルへの習熟'}</p>`:null}`}
    ${rosterPicker}${detailView}
  </section>`;
}
// B123 6局面の再生。順序は 攻撃3→守備3→最初へ（ループ）。各局面で止まり（HOLD）、次へなめらかに動く（MOVE）
const PHASE_SEQ=[['att',0,'ビルドアップ'],['att',1,'前進'],['att',2,'仕上げ'],['def',0,'前から守備'],['def',1,'中盤守備'],['def',2,'自陣守備']];
const ANIM_HOLD=1.4,ANIM_MOVE=1.1,ANIM_SEG=ANIM_HOLD+ANIM_MOVE;
// 時刻 t（秒）の姿勢。i→j の間を u（0〜1。なめらか）。near は表示する局面（動きの中ほどで切り替える）
export function animPose(t){
  const n=PHASE_SEQ.length,total=n*ANIM_SEG,tt=((t%total)+total)%total,i=Math.floor(tt/ANIM_SEG),r=tt-i*ANIM_SEG,j=(i+1)%n;
  const x=r<ANIM_HOLD?0:Math.min(1,(r-ANIM_HOLD)/ANIM_MOVE);
  return {i,j,u:x*x*(3-2*x),near:r<ANIM_HOLD+ANIM_MOVE/2?i:j};
}
const ANIM_ICON={play:'M8 5v14l11-7z',pause:'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',stop:'M6 6h12v12H6z'};
function AnimIcon({name}){return html`<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d=${ANIM_ICON[name]} fill="currentColor"/></svg>`;}
export function ZoneEditor({state,setup,onChange,busy,excludedSlot=0,readOnly=false,head=null,standardZones,initialMode='att'}) {
  const [mode,setMode]=useState(initialMode),[phase,setPhase]=useState(1),[slot,setSlot]=useState(excludedSlot===1?1:0),[edit,setEdit]=useState(false),[note,setNote]=useState('');
  const [anim,setAnim]=useState(0),[nearIdx,setNearIdx]=useState(0); // anim: 0=止 1=再生 2=一時停止（表示だけ。setup は変えない）
  const svgRef=useRef(null),tRef=useRef(0),nearRef=useRef(-1),framesRef=useRef(null),savedRef=useRef(null);
  const history=useRef([]),[undoCount,setUndoCount]=useState(0);
  function changeZones(z){if(JSON.stringify(z)===JSON.stringify(setup.zones))return;history.current.push(setup.zones?structuredClone(setup.zones):undefined);setUndoCount(history.current.length);onChange({...setup,zones:z});}
  function undo(){if(!history.current.length)return;const z=history.current.pop();setUndoCount(history.current.length);setNote('直前の変更を取り消しました');onChange({...setup,zones:z});}
  const free=setup.shape!==undefined&&!excludedSlot&&!readOnly; // 層3 L3-2: 配置のチームも編集できる。役割らしく・位置から自動（退場時の表は対象外）
  // 自由な配置（shape）の標準の表は位置から作った表（shapeZones）
  const std=standardZones??(setup.shape!==undefined?shapeZones(setup.shape):ZONES[setup.formation]);
  const zones=setup.zones||std,rows=zones[mode][phase],counts=zoneCoverage(rows.filter((_,i)=>i!==excludedSlot-1)),mine=region(rows[slot]);
  const cw=105/ZONE_ROWS,ch=68/ZONE_COLUMNS,positions=slotPositions(setup.formation,setup.shape);
  const players=positions.slice(1).map((_,i)=>state.persons[setup.selection[i+1]]),keeper=state.persons[setup.selection[0]];
  const label=(p,i)=>p?`${p.play.no} ${p.name.join(' ')}`:`${positions[i+1]} 空き枠`;
  const optLabel=(p,i)=>p?`${label(p,i)}（${positions[i+1]}${p.grade?`・${p.grade}年`:''}）`:label(p,i);
  // 再生中は各局面の担当範囲の中心（図で選手を置く場所）を並べ、編集した表がそのまま動く
  framesRef.current=anim?PHASE_SEQ.map(([m,ph])=>zones[m][ph].map(code=>{const g=region(code);return [(g.r+.5)*cw,(g.l+.5)*ch];})):null;
  // 選手 k の移動量（基準 = 最初の局面の位置）。描画時と毎フレームで同じ式（開始の1フレームでずれない）
  const shiftOf=(f,pose,k)=>{const a=f[pose.i][k],b=f[pose.j][k],o=f[0][k];return a&&b&&o?`translate(${(a[0]+(b[0]-a[0])*pose.u-o[0]).toFixed(2)} ${(a[1]+(b[1]-a[1])*pose.u-o[1]).toFixed(2)})`:undefined;};
  const pose0=anim?animPose(tRef.current):null;
  function applyAnim(){
    const f=framesRef.current,svg=svgRef.current;if(!f||!svg)return;
    const pose=animPose(tRef.current),near=pose.near;
    svg.querySelectorAll('[data-pin]').forEach(g=>{const v=shiftOf(f,pose,+g.dataset.pin);if(v)g.setAttribute('transform',v);});
    svg.dataset.animT=tRef.current.toFixed(2);
    if(near!==nearRef.current){nearRef.current=near;setMode(PHASE_SEQ[near][0]);setPhase(PHASE_SEQ[near][1]);setNearIdx(near);}
  }
  useEffect(()=>{
    if(anim!==1)return;
    let raf=0,last=performance.now();
    applyAnim();
    const step=now=>{tRef.current+=Math.min(.1,(now-last)/1000);last=now;applyAnim();raf=requestAnimationFrame(step);};
    raf=requestAnimationFrame(step);
    return()=>cancelAnimationFrame(raf);
  },[anim]);
  function playPause(){
    if(anim===1){setAnim(2);return;}
    if(!anim){savedRef.current=[mode,phase];tRef.current=Math.max(0,PHASE_SEQ.findIndex(([m,ph])=>m===mode&&ph===phase))*ANIM_SEG;const st=Math.max(0,PHASE_SEQ.findIndex(([m,ph])=>m===mode&&ph===phase));nearRef.current=st;setNearIdx(st);}
    setAnim(1);
  }
  function stopAnim(){
    setAnim(0);
    svgRef.current?.querySelectorAll('[data-pin]').forEach(g=>g.removeAttribute('transform'));
    const sv=savedRef.current;if(sv){setMode(sv[0]);setPhase(sv[1]);}
  }
  const legends=[counts.filter(n=>n===0).length,counts.filter(n=>n===1).length,counts.filter(n=>n>1).length];
  // 役割らしく（slots: 表の番号 1〜10）。差が1マス（縦17.5m）より小さいと表は変わらない
  function like(slots){const z=roleLikeZones(setup.shape,setup.zones,setup.roles,slots);setNote(JSON.stringify(z)===JSON.stringify(setup.zones)?'変わりません（差が1マスより小さい）':slots.length>1?'全員を役割らしくしました':'役割らしくしました');changeZones(z);}
  function auto(){setNote('位置から自動に戻しました');changeZones(autoShapeZones(setup.shape,setup.zones,[slot+1]));}
    function cell(code){if(!edit||busy)return;const z=structuredClone(zones);z[mode][phase][slot]=toggleCell(rows[slot],code);changeZones(z);}
  return html`<section class="zone-workspace"><svg class="coverage-pitch" ref=${svgRef} viewBox="-2 -2 109 72" role="img" aria-label="全員の配置とカバー状況"><defs><pattern id="coach-hatch" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 2 2 0" stroke="#885b60" stroke-width=".3"/></pattern></defs><rect width="105" height="68" fill="#102b20"/>
      ${counts.map((n,i)=>{const r=Math.floor(i/ZONE_COLUMNS),l=i%ZONE_COLUMNS,code=`${r}${'abcde'[l]}`;return html`<g><rect x=${r*cw} y=${l*ch} width=${cw} height=${ch} fill=${n===0?'url(#coach-hatch)':n===1?'#285e3d':n===2?'#88701e':'#ad5e26'} stroke="#aac5a330" stroke-width=".15" role=${edit?'button':null} tabindex=${edit?0:-1} aria-label=${`升${code} ${n}人カバー`} onClick=${()=>cell(code)} onKeyDown=${e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();cell(code);}}}/>${n>1?html`<text x=${(r+1)*cw-1} y=${l*ch+2.5} text-anchor="end" fill="#ffe5ae" font-size="2" pointer-events="none">${n}</text>`:null}</g>`;})}
      ${rows[slot].split(' ').map(code=>html`<rect class="selected-zone-cell" x=${+code[0]*cw+.6} y=${'abcde'.indexOf(code[1])*ch+.6} width=${cw-1.2} height=${ch-1.2} fill="#54c3ff88" stroke="#8fddff" stroke-width=".4" pointer-events="none"/>`)}
      <path d="M0 0h105v68H0z M52.5 0v68 M0 14h16.5v40H0 M105 14H88.5v40H105" fill="none" stroke="#c6d9bf90" stroke-width=".3" pointer-events="none"/>
      <rect x=${mine.r0*cw} y=${mine.l0*ch} width=${(mine.r1-mine.r0+1)*cw} height=${(mine.l1-mine.l0+1)*ch} fill="none" stroke="#fff" stroke-width=".5" stroke-dasharray="1 1" pointer-events="none"/>
      ${players.map((p,i)=>{if(i===excludedSlot-1)return null;const g=region(anim?zones[PHASE_SEQ[0][0]][PHASE_SEQ[0][1]][i]:rows[i]),x=(g.r+.5)*cw,y=(g.l+.5)*ch;return html`<g role="img" aria-label=${`配置 ${label(p,i)}`} pointer-events=${edit?'none':'all'} style=${edit?'':'cursor:pointer'} data-pin=${i} transform=${pose0?shiftOf(framesRef.current,pose0,i):undefined} onClick=${()=>{if(!edit)setSlot(i);}}><circle cx=${x} cy=${y} r="3.3" fill=${i===slot?'#ffcf33':'#153928'} stroke=${i===slot?'white':'#b1d3b3'} stroke-width=".4"/><foreignObject x=${x-2.8} y=${y-3.2} width="5.6" height="5.6" pointer-events="none">${p?html`<${Portrait} player=${p} size=${5.6}/>`:null}</foreignObject><text x=${x} y=${y+4.7} text-anchor="middle" font-size="2" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke" pointer-events="none">${p?`${p.play.no} ${p.name[0]}`:positions[i+1]}</text></g>`;})}
      <g aria-label="GK・カバー集計の対象外"><circle cx="4" cy="34" r="3" fill="#153928" stroke="#b1d3b3" stroke-width=".4"/><foreignObject x="1.2" y="30.8" width="5.6" height="5.6">${keeper?html`<${Portrait} player=${keeper} size=${5.6}/>`:null}</foreignObject><text x="4" y="38.5" text-anchor="middle" fill="#fff" stroke="#102219" stroke-width=".5" paint-order="stroke" font-size="1.9">${keeper?`${keeper.play.no} ${keeper.name[0]} GK`:'GK 空き枠'}</text></g>
    </svg>
    <div class="zone-side"><div class="zone-toolbar">${head}<div class="phase-picker" role="group" aria-label="ポジショニングの局面">${PHASE_SEQ.map(([m,ph,label])=>html`<button disabled=${!!anim} aria-pressed=${mode===m&&phase===ph} onClick=${()=>{setMode(m);setPhase(ph);}}><small>${m==='att'?'攻撃':'守備'}</small> ${label}</button>`)}</div>${readOnly?null:html`<button aria-pressed=${edit} onClick=${()=>setEdit(!edit)}>${edit?'全体を確認':'担当範囲を編集'}</button>`}<select aria-label="ポジショニングの選手" value=${slot} onChange=${e=>setSlot(+e.currentTarget.value)}>${players.map((p,i)=>html`<option disabled=${i===excludedSlot-1} value=${i}>${optLabel(p,i)}</option>`)}</select>
    ${free?html`<div class="zone-row"><button disabled=${busy} onClick=${()=>like([slot+1])} aria-label="この選手・全局面を役割らしく"><${LineIcon} name="target"/>役割らしく</button><button disabled=${busy||!setup.zones} onClick=${auto} aria-label="この選手を位置から自動" title="位置から自動"><${LineIcon} name="skip"/>自動に</button></div>
    <div class="zone-row zone-all"><button disabled=${busy} onClick=${()=>like([1,2,3,4,5,6,7,8,9,10])}>全員を役割らしく</button><details class="role-q zone-q"><summary aria-label="役割らしくの説明"><span aria-hidden="true">？</span></summary><div class="role-q-body zone-q-body"><p>役割らしく：選手の役割（ウイングなど）に合う立ち位置を当てます。押した選手の分だけ上書きします。</p><p>配置を動かすと、動かした選手だけ位置から自動に戻ります。</p><p>前や後ろに偏った配置で全員に当てると、強さが大きく変わることがあります。</p></div></details></div>${note?html`<small class="zone-note" role="status">${note}</small>`:null}`:null}</div>
    <div class="zone-legend"><span class="zone-selected-legend"><i class="zone-key zone-key-selected" aria-hidden="true"></i> 担当　<i class="zone-key zone-key-actual" aria-hidden="true"></i> 実際に動く範囲</span><span><i class="zone-key zone-key-empty" aria-hidden="true"></i> 空き ${legends[0]}</span><span><i class="zone-key zone-key-one" aria-hidden="true"></i> 1人 ${legends[1]}</span><span><i class="zone-key zone-key-many" aria-hidden="true"></i> 2人〜 ${legends[2]}</span><span>攻める向き →</span><details class="role-q zone-key-help"><summary aria-label="配置の凡例の説明">？</summary><div class="role-q-body"><p>青は指定した升、白い点線は実際のカバー範囲です。斜線は空き、緑は1人、黄〜橙は2人以上。升数はGKを除いて数えます。</p></div></details></div>
    <footer class="zone-footer">${readOnly?null:html`<button disabled=${busy||!undoCount} onClick=${undo}>↶ 直前を取り消す</button>`}<strong>${label(players[slot],slot)}：${rows[slot]}</strong><span>${readOnly?'自由な配置では位置から自動':edit?'升をタップして1〜3升を指定':''}</span>${readOnly?null:html`<button disabled=${busy} onClick=${()=>{const z=structuredClone(zones);z[mode][phase]=structuredClone(std[mode][phase]);changeZones(z);}}>この局面を標準に</button><button disabled=${busy} onClick=${()=>{setNote('');changeZones(undefined);}}>${setup.shape!==undefined?'全て位置から自動':'全て標準に'}</button>`}</footer></div>
    <div class="zone-anim" role="group" aria-label="6局面の再生"><button aria-label=${anim===1?'一時停止':'再生'} aria-pressed=${anim===1} onClick=${playPause}><${AnimIcon} name=${anim===1?'pause':'play'}/></button>${anim?html`<button aria-label="停止" onClick=${stopAnim}><${AnimIcon} name="stop"/></button>`:null}<span class="zone-anim-dots" aria-hidden="true">${PHASE_SEQ.map((_,i)=>html`<i class=${`${i<3?'att':'def'}${anim&&i===nearIdx?' on':''}`}/>`)}</span><b aria-live="off">${anim?PHASE_SEQ[nearIdx][2]:'6局面を再生'}</b></div></section>`;
}
// 未保存の印（戦術のナビと「設定を保存」で同じ絵。色だけに頼らず形と読み上げで示す）
// 戦術画面のスタイルの浸透（先発平均）。いま＝保存中の指示、変更後＝編集中の指示
function styleFam(state,setup){
  const ids=setup.selection.slice(0,11).filter(id=>state.persons[id]),styles=styleAverages(state,ids);
  return styles&&{styles,now:teamFam(state,ids,currentTactics(state)),next:teamFam(state,ids,setup.tactics)};
}
export function UnsavedMark(){return html`<span class="unsaved-mark" role="img" aria-label="未保存" title="未保存の変更あり"><${LineIcon} name="save"/></span>`;}
// ── いま編集中（便A）。保存先はここの1つだけ ──
// edit = {slot:n}（枠を直している。J は枠が無いので 0）か {from:{slot?},name,dest?}（新規）
export const shapeLabel=setup=>setup.shape!==undefined?shapeName(setup.shape):setup.formation;
const presetShape=t=>t.shape.pos?shapeName(t.shape.pos):t.shape.def;
export const freeSlot=presets=>Array.from({length:TACTIC_PRESET_LIMIT},(_,i)=>i+1).find(n=>!presets.some(t=>t.id===tacticSlotId(n)))??null;
// お手本の名前はかっこの中を除く
export const sourceName=name=>String(name).replace(/（[^（）]*）|\([^()]*\)/g,'').trim().slice(0,24)||'戦術';
export function uniqueName(name,presets,exceptId){
  const used=new Set(presets.filter(t=>t.id!==exceptId).map(t=>t.name));
  let out=name.slice(0,24);
  for(let i=2;used.has(out);i++)out=name.slice(0,23-String(i).length)+' '+i;
  return out;
}
// 枠 n を直し始めるときの中身。選手の並びは今の保存のまま（お手本の読み込みと同じ）。保存はしない
export function slotSetup(state,n){
  const base=baseSetup(state),t=state.club.tactics.find(x=>x.id===tacticSlotId(n));
  return !t||t.id===state.club.lineup.tactic?base:loadTacticPreset(state,base,t);
}
// 元がフォーメーション: 標準の配置・標準の指示・個人指示なし。選手の並びは base のまま
export const formationSource=(state,base,formation)=>loadTacticPreset(state,base,{shape:{def:formation},team:normTactics()});
// 選手の並びが保存の先発・控えと違うか（試合用でない枠は並びを持てないので、「試合で使う」で決める）
export function lineupChanged(state,setup){
  const key=x=>{const ids=x.selection.map(id=>id||null);while(ids.length&&!ids[ids.length-1])ids.pop();return JSON.stringify([ids,x.benchPos?.some(Boolean)?x.benchPos.map(v=>v||null):null]);};
  return key(setup)!==key(baseSetup(state));
}
// いま編集中の帯。tone: slot（青）/ new（緑）/ ask（橙の枠）
export function EditBand({tone,tag,children}){
  return html`<section class=${`edit-band edit-band-${tone}`} aria-label="いま編集中"><b class="edit-tag">${tag}</b>${children}</section>`;
}
// draft: 画面の状態として App が持つ {edit, setup?, touched?, lineup?, saving?}。setup がある間だけ未保存。onDraft(null) で確定・破棄。
// lineup = 枠は保存済みで、選手の並びだけが「試合で使う」待ち。
// onSave = 試合用の枠とスタメンを書く。onEdit(state→state) = 枠だけを書き換える。history = お手本の棚に並べる歴代の代表の戦術
export function TacticsScreen({state,busy,onSave,onDelete,onEdit,history=null,draft=null,onDraft=()=>{},compact=false,initialTab='スタメン'}) {
  const pro=state.pro,slots=!pro; // 違いは「枠の一覧があるか」だけ
  const presets=state.club.tactics;
  const byId=Object.fromEntries(presets.map(t=>[t.id,t]));
  const slotNos=Array.from({length:TACTIC_PRESET_LIMIT},(_,i)=>i+1);
  const inUse=state.club.lineup.tactic,inUseNo=slots?tacticSlotNo(inUse)||1:0;
  const [cur,setCurRaw]=useState(()=>{
    let edit=draft?.edit??{slot:inUseNo};
    if(!draft?.setup&&slots&&!byId[tacticSlotId(edit.slot)])edit={slot:inUseNo};
    return {edit,setup:draft?.setup??(pro?pro.setup:slotSetup(state,edit.slot)),dirty:!!draft?.setup&&!draft.lineup,lineup:!!draft?.setup&&!!draft.lineup,touched:!!draft?.touched};
  });
  const ref=useRef(cur);ref.current=cur;
  // 編集はどのタブからでも同じ下書きへ入る
  function setCur(next){
    ref.current=next;setCurRaw(next);
    onDraft(next.dirty||next.lineup?{edit:next.edit,setup:next.setup,touched:next.touched,lineup:!next.dirty}:slots?{edit:next.edit}:null);
  }
  const {edit,setup,dirty}=cur,lineupWait=!!cur.lineup&&!dirty,fresh=edit.slot===undefined;
  const setSetup=v=>setCur({...ref.current,setup:v,dirty:true,touched:true});
  const editSlotTactic=!fresh&&slots?byId[tacticSlotId(edit.slot)]:null;
  const slotName=n=>slots?byId[tacticSlotId(n)]?.name??(n===1?'基本戦術':`戦術${n}`):'';
  const name=fresh?edit.name:slotName(edit.slot);
  // dest = 「どの枠に保存？」の画面。making = 空き枠を押した「何から作る？」。pending = 変更を残したまま移ろうとした
  const [tab,setTab]=useState(draft?.saving?'戦術帳':initialTab),[notice,setNotice]=useState(''),[libraryNote,setLibraryNote]=useState('');
  const defaultDest=(c,from)=>{const n=c.edit.dest??freeSlot(presets);return {n,name:uniqueName((c.edit.slot===undefined?c.edit.name:byId[tacticSlotId(c.edit.slot)]?.name)||'戦術',presets,n?tacticSlotId(n):undefined),from};};
  const [dest,setDest]=useState(()=>draft?.saving?defaultDest(ref.current,'スタメン'):null);
  const [making,setMaking]=useState(null),[picking,setPicking]=useState(false),[pending,setPending]=useState(null);
  const [ask,setAsk]=useState(null);
  const [lineupEntry,setLineupEntry]=useState({key:0,bench:false});
  const [barOpen,setBarOpen]=useState(true);
  const [shelf,setShelf]=useState(slots?'own':'formation'),[renaming,setRenaming]=useState(null);
  useEffect(()=>{if(draft?.saving)onDraft({...draft,saving:undefined});},[]);
  const need=selectionSize(state),complete=pro?hasStartingEleven(setup.selection):setup.selection.length>=need&&setup.selection.every(Boolean);
  const starters=setup.selection.slice(0,11).filter(Boolean).length;
  const reserves=setup.selection.slice(11,need).filter(Boolean).length;
  const shortage=11-starters+(need-11-reserves);
  const missingCounts=[starters<11?`先発 ${starters}/11`:'',reserves<need-11?`控え ${reserves}/${need-11}`:'',`あと${shortage}枠`].filter(Boolean).join(' · ');
  function openIncompleteLineup(){
    changeTab('スタメン');
    setLineupEntry(({key})=>({key:key+1,bench:starters===11}));
  }
  function closeFlows(){setDest(null);setMaking(null);setPicking(false);setPending(null);setAsk(null);setRenaming(null);}
  function changeTab(t){closeFlows();setTab(t);}
  const savedSetup=n=>pro?pro.setup:slotSetup(state,n);
  // ほかの枠・元へ移る前。調整した下書きがあれば帯で聞く。run(base) の base は選手の並びの元
  function guard(run){
    const c=ref.current;
    if(c.dirty&&c.touched){setDest(null);setAsk(null);setPending({run});return;}
    if(c.lineup&&!c.dirty){setDest(null);setAsk(null);setPending({run,lineup:true});return;}
    run(c.dirty?savedSetup(inUseNo):c.setup);
  }
  function openSlot(n,base){
    closeFlows();setNotice('');setLibraryNote('');
    setCur({edit:{slot:n},setup:loadTacticPreset(state,base,byId[tacticSlotId(n)]),dirty:false,touched:false});
  }
  // 元を選んだら「新規」になり、調整へ移る。どの枠もまだ変わらない
  function startFresh(next,sourceLabel,from={},warning=''){
    const dest=making??undefined;
    closeFlows();setNotice('');setLibraryNote(warning);
    setCur({edit:{from,name:sourceName(sourceLabel),...(dest?{dest}:{})},setup:next,dirty:true,touched:false});
    setTab('スタメン');
  }
  function pressSlot(n){
    if(dest){const from=fresh?edit.name:editSlotTactic?.name??'戦術';setDest({...dest,n,name:dest.typed?dest.name:uniqueName(from,presets,tacticSlotId(n))});setAsk(null);return;}
    const t=byId[tacticSlotId(n)];
    if(picking){
      if(t)guard(base=>startFresh(loadTacticPreset(state,base,t),t.name,{slot:n}));
      return;
    }
    if(!t){guard(()=>{if(ref.current.dirty)discard();setPending(null);setRenaming(null);setMaking(n);});return;}
    if(!fresh&&edit.slot===n){setMaking(null);setPending(null);return;}
    guard(base=>openSlot(n,base));
  }
  function openDest(){const from=tab;setPending(null);setMaking(null);setPicking(false);setAsk(null);setRenaming(null);setDest(defaultDest(ref.current,from));setShelf('own');setTab('戦術帳');}
  // 枠 n（J は 0 = 今の戦術）へ保存する。成功したらその番号の編集になる。
  // 試合用の枠はそのまま次の試合に効く（onSave）。ほかの枠は形と指示だけを書き、並びを変えていれば「試合で使う」待ちにする
  async function commit(n,nm){
    const value=ref.current.setup,used=!slots||n===inUseNo;
    const payload=slots?{...value,preset:{id:tacticSlotId(n),...(nm?{name:nm}:{})}}:value;
    if(!await(used?onSave(payload):onEdit(s=>saveTacticSlot(s,payload))))return false;
    closeFlows();setLibraryNote('');setNotice(slots?`枠${n}に保存しました`:'保存しました');
    setCur({edit:{slot:n},setup:value,dirty:false,lineup:!used&&lineupChanged(state,value),touched:false});
    return true;
  }
  const saveCurrent=()=>commit(ref.current.edit.slot??0);
  function discard(){
    const n=ref.current.edit.slot??inUseNo,value=savedSetup(n);
    setCur({edit:{slot:n},setup:value,dirty:false,touched:false});setLibraryNote('');
    return value;
  }
  async function saveDest(){
    const n=dest.n,t=byId[tacticSlotId(n)],nm=dest.name.trim()||t?.name||`戦術${n}`;
    if(t&&ask!=='over'){setAsk('over');return;}
    setAsk(null);
    await commit(n,nm);
  }
  async function pendingSave(){
    const run=pending.run,value=ref.current.setup;
    if(!await saveCurrent())return;
    if(ref.current.lineup)setPending({run,lineup:true});else run(value);
  }
  // 開いている枠を試合用にする（中身はそのまま。並びもここで決まる）
  async function useSlot(){
    const n=ref.current.edit.slot,value=ref.current.setup;
    if(!await onSave({...value,preset:{id:tacticSlotId(n)}}))return false;
    closeFlows();setNotice(`枠${n}を試合で使います`);
    setCur({edit:{slot:n},setup:value,dirty:false,touched:false});
    return true;
  }
  async function pendingUse(){const run=pending.run,value=ref.current.setup;if(await useSlot())run(value);}
  // 名前だけを変える（中身は変えない）
  async function rename(e){
    e.preventDefault();
    const id=tacticSlotId(edit.slot),value=renaming;
    if(await onEdit(s=>renameTacticSlot(s,id,value))){setRenaming(null);setNotice('名前を変えました');}
  }
  async function removeSlot() {
    const n=edit.slot,id=tacticSlotId(n);
    setAsk(null);
    if(!await onDelete(id))return;
    const next=deleteTacticPreset(state,id),no=tacticSlotNo(next.club.lineup.tactic)||1;
    setCur({edit:{slot:no},setup:slotSetup(next,no),dirty:false,touched:false});
    setNotice(`枠${n}を削除しました`);
  }
  const savable=!busy&&complete;
  const tag=fresh?'新規':slots?`枠${edit.slot}`:'今の戦術';
  const saveLabel=slots?`枠${edit.slot}に保存`:'今の戦術に保存';
  const freshSave=slots?'枠に保存':'今の戦術に保存';
  const otherButton=slots?html`<button disabled=${!savable} onClick=${openDest}>別の枠に保存</button>`:null;
  const useButton=html`<button class="primary" disabled=${!savable} onClick=${pending?.lineup?pendingUse:useSlot}>試合で使う</button>`;
  const band=pending?.lineup?html`<${EditBand} tone="ask" tag=${tag}><strong>${name}の並びは？</strong><span class="edit-actions">
      ${useButton}<button disabled=${busy} onClick=${()=>{const run=pending.run;setPending(null);run(discard());}}>捨てる</button><button onClick=${()=>setPending(null)}>戻る</button></span><//>`
    :pending?html`<${EditBand} tone="ask" tag=${tag}><strong>${name||tag}の変更は？</strong><span class="edit-actions">
      <button class="primary" disabled=${!savable} onClick=${()=>fresh&&slots?openDest():pendingSave()}>${fresh?freshSave:saveLabel}</button>${fresh?null:otherButton}
      <button disabled=${busy} onClick=${()=>{const run=pending.run;setPending(null);run(discard());}}>捨てる</button><button onClick=${()=>setPending(null)}>戻る</button></span><//>`
    :making?html`<${EditBand} tone="slot" tag=${`枠${making}`}><strong>${picking?'写す枠を押す':'何から作る？'}</strong><span class="edit-actions edit-sources">
      ${picking?html`<button onClick=${()=>setPicking(false)}>戻る</button>`:html`<button onClick=${()=>openShelf('formation')}>フォーメーション</button><button onClick=${()=>openShelf('classic')}>お手本</button><button onClick=${()=>openShelf('own')}>自分の枠</button><button onClick=${()=>openShelf('device')}>別のセーブ</button>`}</span><//>`
    :html`<${EditBand} tone=${fresh?'new':'slot'} tag=${tag}>
      <strong class="edit-name">${name}</strong>${name===shapeLabel(setup)?null:html`<small class="edit-shape">${shapeLabel(setup)}</small>`}
      ${fresh?html`${edit.from.slot?html`<small class="edit-origin">元 枠${edit.from.slot}</small>`:null}
        <ol class="edit-steps" aria-label="作る手順"><li>1 元を選ぶ</li><li aria-current=${dest?null:'step'}>2 調整</li><li aria-current=${dest?'step':null}>3 ${freshSave}</li></ol>`
      :html`<small class=${`edit-state${dirty||lineupWait?' changed':''}`} role="status">● ${dirty?'変更あり':lineupWait?'並びは未反映':!editSlotTactic&&slots?'未保存':'保存済み'}</small>`}
      <span class="edit-actions">${dest?null:fresh?html`${slots?null:html`<button disabled=${busy} onClick=${discard}>取り消す</button>`}<button class="primary" disabled=${!savable} onClick=${()=>slots?openDest():commit(0)}>${freshSave}</button>`
        :(dirty||(slots&&!editSlotTactic))?html`${slots?otherButton:html`<button disabled=${busy} onClick=${discard}>取り消す</button>`}<button class="primary" disabled=${!savable} onClick=${saveCurrent}>${saveLabel}</button>`
        :lineupWait&&tab!=='戦術帳'?html`<button disabled=${busy} onClick=${discard}>捨てる</button>${useButton}`:null}</span>
    <//>`;
  const destTactic=dest?.n?byId[tacticSlotId(dest.n)]:null;
  function openShelf(s){setShelf(s);if(making)setPicking(s==='own');setRenaming(null);setAsk(null);setTab('戦術帳');}
  const slotGrid=slots?html`<div class="slot-grid" role="group" aria-label=${dest?'どの枠に保存？':'自分の枠'}>
      ${dest?html`<strong class="slot-title">どの枠に保存？</strong>`:null}
      ${slotNos.map(n=>{const t=byId[tacticSlotId(n)],used=t?.id===inUse,editing=!fresh&&!making&&n===edit.slot,on=dest?n===dest.n:making?n===making:editing;return html`<button key=${n} class="slot-cell" data-empty=${t?'0':'1'} aria-pressed=${on} aria-label=${t?`枠${n} ${t.name} ${presetShape(t)}${used?' 試合用':''}${editing?' 編集中':''}`:`枠${n} 空き`} disabled=${busy} onClick=${()=>pressSlot(n)}>
        <span class="slot-head"><b>${n}</b>${t?html`<strong>${t.name}</strong>`:null}</span>
        ${t?html`<${FormationPreview} tactic=${t}/><span class="slot-tags"><small>${presetShape(t)}</small>${used?html`<small class="slot-use">試合用</small>`:null}</span>`:html`<small class="slot-empty">空き</small>`}
      </button>`;})}
    </div>`:null;
  const nameInput=(value,onInput)=>html`<input value=${value} maxLength="24" placeholder="戦術の名前" aria-label="戦術の名前" onInput=${e=>onInput(e.currentTarget.value)}/>`;
  const destPanel=dest?html`<aside class="slot-panel" aria-label="保存先">
      <p class="slot-count"><b>${dest.n??'–'}</b> <small>${destTactic?destTactic.name:dest.n?'空き':'枠を選ぶ'}</small>${ask==='over'?html`<strong class="slot-ask" role="alert">上書きする？</strong>`:null}</p>
      <${FormationPreview} tactic=${{shape:{pos:setup.shape,def:setup.formation}}}/>
      ${nameInput(dest.name,v=>setDest({...dest,name:v,typed:true}))}
      <div class="slot-dest"><button class="primary" disabled=${!savable||!dest.n} onClick=${saveDest}>${ask==='over'?'はい、上書き':destTactic?`枠${dest.n}『${destTactic.name}』を上書き`:dest.n?`枠${dest.n}に保存`:'枠を選ぶ'}</button>
      <button disabled=${busy} onClick=${()=>{if(ask){setAsk(null);return;}setTab(dest.from);setDest(null);}}>やめる</button></div>
    </aside>`:null;
  const shown=making?null:editSlotTactic;
  const ownPanel=!slots?null:html`<aside class="slot-panel" aria-label="枠の操作">
      <p class="slot-count">${making?html`<b>${making}</b> <small>空き</small>`:shown?html`<b>${edit.slot}</b> <strong>${shown.name}</strong>`:html`<small>枠を選ぶ</small>`}</p>
      ${shown?html`<${FormationPreview} tactic=${shown}/>
        ${shown.id===inUse?html`<small class="slot-match">試合で使用中</small>`:html`<button class="slot-match" disabled=${!savable||dirty} onClick=${useSlot}>試合で使う</button>`}
        ${renaming!==null?html`<form class="book-name" onSubmit=${rename}>${nameInput(renaming,setRenaming)}<div class="slot-actions"><button type="submit" disabled=${busy||!renaming.trim()}>決定</button><button type="button" onClick=${()=>setRenaming(null)}>やめる</button></div></form>`
        :ask==='del'?html`<p class="slot-ask" role="alert">${shown.id===inUse?'使用中。削除する？':'削除する？'}</p>
          <div class="slot-actions"><button class="danger" disabled=${busy} onClick=${removeSlot}><${LineIcon} name="check"/> はい</button><button disabled=${busy} onClick=${()=>setAsk(null)}>やめる</button></div>`
        :html`<div class="slot-actions three"><button disabled=${busy} onClick=${()=>setRenaming(shown.name)}><${LineIcon} name="report"/> 名前</button>
          <button disabled=${busy} onClick=${()=>guard(base=>startFresh(loadTacticPreset(state,base,shown),shown.name,{slot:tacticSlotNo(shown.id)}))}><${LineIcon} name="load"/> 元に作る</button>
          <button class="danger" disabled=${busy||presets.length<=1} onClick=${()=>setAsk('del')}><${LineIcon} name="trash"/> 削除</button></div>`}`:null}
    </aside>`;
  const bookTab=html`<section class=${`tactic-presets soft-card${dest?' dest':''}`}>${dest?html`<div class="book-main">${slotGrid}</div>${destPanel}`
    :html`<${TacticsBook} mode=${pro?'pro':state.national?'national':'school'} setup=${setup} busy=${busy} shelf=${shelf} onShelf=${openShelf} history=${history}
      own=${slots?{count:`${presets.length}/${TACTIC_PRESET_LIMIT}`,grid:slotGrid,panel:ownPanel}:null} strong=${!dirty} fromFormation=${(base,f)=>formationSource(state,base,f)}
      onUse=${(make,label)=>guard(base=>{const d=make(base);startFresh(d.setup,label,{},d.warning||'');})}/>`}</section>`;
  // 高校のスタメンではタブの行を開いて始め、必要なら閉じられる
  const folding=tab==='スタメン'&&!state.national,closed=folding&&!barOpen;
  const fold=folding?{closed,onToggle:()=>setBarOpen(!barOpen),primary:null,note:libraryNote||(complete?notice:'')}:null;
  const bar=html`${!complete?html`<button disabled=${busy} onClick=${openIncompleteLineup}><${LineIcon} name="team"/> ${missingCounts}</button>`:null}${libraryNote&&!closed?html`<small role="status">${libraryNote}</small>`:null}`;
  return html`<main class=${`coach-screen tactics-screen soft-ui${compact?' with-top':''}`}>${closed?null:html`<${TabRow} current=${tab} onSelect=${changeTab} items=${['スタメン','スタイル','ポジショニング','セットプレー','個人指示','戦術帳'].filter(t=>!pro||t!=='セットプレー').map(t=>({id:t,label:html`<${LineIcon} name=${TACTIC_TAB_ICONS[t]}/> ${t}`}))}><${ScreenHelp} topic=${['個人指示','セットプレー'].includes(tab)?tab:'戦術'} lines=${pro?.help}/><span role="status">${tab!=='戦術帳'&&complete?notice:''}</span></${TabRow}>`}${band}<div class="tactics-library-bar">${bar}</div><div class="screen-body">${tab==='戦術帳'?bookTab:tab==='スタメン'?html`<${LineupEditor} key=${lineupEntry.key} state=${state} setup=${setup} onChange=${setSetup} busy=${busy} compactPitch=${true} openBench=${lineupEntry.bench} fold=${fold}/>`:tab==='体調'?html`<${FitnessPlanning} state=${state} setup=${setup}/>`:tab==='10人配置'?html`<${TenPlayerZones} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='セットプレー'?html`<${SetPieces} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='個人指示'?html`<${PersonalInstructions} base=${true} state=${state} setup=${setup} disabled=${busy} onChange=${setSetup}/>`:tab==='スタイル'?html`<${TacticControls} value=${setup.tactics} onChange=${tactics=>setSetup({...setup,tactics})} disabled=${busy} fam=${styleFam(state,setup)}/>`:html`<${ZoneEditor} state=${state} setup=${setup} onChange=${setSetup} busy=${busy} initialMode=${initialTab==='ポジショニング'?'def':'att'}/>`}</div></main>`;
}

export function TenPlayerZones({state,setup,onChange,busy}) {
  const [missing,setMissing]=useState(1),positions=slotPositions(setup.formation),custom=setup.zones10?.[missing];
  function change(zones){const plans={...setup.zones10};if(zones)plans[missing]=zones;else delete plans[missing];onChange({...setup,zones10:Object.keys(plans).length?plans:undefined});}
  return html`<section class="ten-zones"><header><label>退場する持ち場<select aria-label="退場する持ち場" value=${missing} onChange=${e=>setMissing(+e.currentTarget.value)}>${positions.slice(1).map((pos,i)=>{const p=state.persons[setup.selection[i+1]];return html`<option value=${i+1}>持ち場${i+1} · ${pos} · ${p?`${p.play.no} ${p.name.join(' ')}`:'空き枠'}${setup.zones10?.[i+1]?'（設定済み）':''}</option>`;})}</select></label><strong>${custom?'個別設定':'自動'}</strong><details class="role-q"><summary aria-label="10人配置の説明"><span aria-hidden="true">？</span></summary><div class="role-q-body"><p>GKを含む10人の配置。退場する選手を除いた9人の担当範囲を編集します。</p><p>個別設定は1人退場時に適用され、交代しても持ち場に引き継がれます。GKの退場と複数退場はこの画面の設定対象外です。</p></div></details><button disabled=${busy||!custom} onClick=${()=>change(undefined)}>この退場時を自動に戻す</button></header>
    ${custom?html`<${ZoneEditor} key=${missing} state=${state} setup=${{...setup,zones:custom}} onChange=${next=>change(next.zones)} busy=${busy} excludedSlot=${missing}/>`:html`<div class="empty-state"><h3>退場時は自動でカバー</h3><p>近い2人が空いた所を守ります。</p><button disabled=${busy} onClick=${()=>change(structuredClone(setup.zones||ZONES[setup.formation]))}>自分で決める</button></div>`}
  </section>`;
}
