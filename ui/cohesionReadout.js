import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {famOf,styleWeights,mainStyle,currentTactics,FAM_NEW} from '../sim/cohesion.js';
import {FamGauge,MiniHelp,leanName} from './styleFamiliarity.js';
import {LineIcon} from './lineIcon.js';
import {TACTIC_STYLES} from '../data/tacticStyles.js';
import {playerCombos} from '../sim/comboDex.js';
import {COMBOS} from '../data/combos.js';
import {traitIcons} from './playerLabel.js';
import {Portrait} from './portrait.js';
const pct=v=>`${Math.round(v*100)}%`;
// 選手詳細の「連携」: 6つのスタイルの戦術浸透（ミニゲージ）と、連携の深い味方（古いセーブは未導入）
// B83: この選手のコンビ（認定されたスキルの組の相手と回数）。2人が決まった場面だけ。0件なら何も出さない
const traitOf=id=>traitIcons({traits:[id]})[0];
export function PlayerCombos({state,player}){
  const list=playerCombos(state,player.id).filter(x=>state.persons[x.mate]).slice(0,4);
  if(!list.length)return null;
  return html`<div class="player-combos soft-card" role="group" aria-label="この選手のエクストリームコンビ"><span class="home-eyebrow">エクストリームコンビ</span><ul>${list.map(x=>{
    const c=COMBOS.find(k=>k.id===x.combo),a=traitOf(c.a),b=traitOf(c.b),mate=state.persons[x.mate];
    return html`<li key=${x.combo+x.mate} aria-label=${`${mate.name.join(' ')} ${a?.name}と${b?.name} ${x.n}回`}><span class="combo-pair" aria-hidden="true"><span>${a?.icon??'◆'}</span><span>${b?.icon??'◆'}</span></span><${Portrait} player=${mate} size=${28}/><small>${mate.name[0]}</small><b>${x.n}</b></li>`;})}</ul></div>`;
}
export function CohesionDetails({state,player}) {
  const c=state.club.cohesion;
  if(!c)return html`<${PlayerCombos} state=${state} player=${player}/><p>戦術浸透・連携は、新しく始めたセーブで育ちます。</p>`;
  const now=currentTactics(state),main=mainStyle(styleWeights(now)),fam=famOf(state,player.id);
  const mates=Object.entries(c.link).filter(([k])=>k.split('|').includes(player.id)).map(([k,v])=>[k.split('|').find(i=>i!==player.id),v]).filter(([id])=>state.persons[id]&&state.persons[id].school===state.ownSchool).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return html`<${PlayerCombos} state=${state} player=${player}/><div class="cohesion-details"><div class="style-fam-list" role="group" aria-label="スタイルごとの戦術浸透"><p class="style-fam-head"><span class="home-eyebrow">戦術浸透</span><span class="style-lean">${leanName(now)}</span><${FamGauge} value=${fam} label=${`いまの指示での戦術浸透`}/><${MiniHelp} label="戦術浸透の見方"><p>スタイル（チーム指示）への習熟。練習（戦術練習・紅白戦）とそのスタイルでの出場で伸び、使わないスタイルは少しずつ下がります。陣形・配置を替えても変わりません。<${LineIcon} name="target"/> がいまの指示に一番近いスタイル。</p></${MiniHelp}></p>
    <ul>${TACTIC_STYLES.map(s=>html`<li key=${s.id} class=${s.id===main?'current':''}><span>${s.id===main?html`<${LineIcon} name="target"/>`:null}${s.short}</span><${FamGauge} value=${c.fam[s.id]?.[player.id]??FAM_NEW} label=${`${s.name}の戦術浸透`}/></li>`)}</ul></div>
    <p>連携の深い味方</p>${mates.length?html`<ul class="alumni-news">${mates.map(([id,v])=>html`<li key=${id}><${PlayerLabel} player=${state.persons[id]}/>（${state.persons[id].grade}年）: ${pct(v)}</li>`)}</ul>`:html`<p>まだ連携が育っていません。一緒に練習し、同じ試合に出ると深まります（同学年は速い）。</p>`}</div>`;
}
