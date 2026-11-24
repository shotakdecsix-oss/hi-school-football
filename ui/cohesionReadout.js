import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {famOf,tacticKey} from '../sim/cohesion.js';
const pct=v=>`${Math.round(v*100)}%`;
// 選手詳細の「連携」: いま使う陣形の戦術浸透と、連携の深い味方（古いセーブは未導入）
export function CohesionDetails({state,player}) {
  const c=state.club.cohesion;
  if(!c)return html`<p>戦術浸透・連携は、新しく始めたセーブで育ちます。</p>`;
  const key=tacticKey(state),fam=famOf(state,player.id,key);
  const mates=Object.entries(c.link).filter(([k])=>k.split('|').includes(player.id)).map(([k,v])=>[k.split('|').find(i=>i!==player.id),v]).filter(([id])=>state.persons[id]&&state.persons[id].school===state.ownSchool).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return html`<div class="cohesion-details"><p>戦術浸透（${key}）<b> ${pct(fam)}</b>　練習（戦術練習・紅白戦）とその陣形での出場で伸び、使わない陣形は少しずつ下がります。新入生・新しい陣形は低い値から始まります。</p>
    <p>連携の深い味方</p>${mates.length?html`<ul class="alumni-news">${mates.map(([id,v])=>html`<li key=${id}><${PlayerLabel} player=${state.persons[id]}/>（${state.persons[id].grade}年）: ${pct(v)}</li>`)}</ul>`:html`<p>まだ連携が育っていません。一緒に練習し、同じ試合に出ると深まります（同学年は速い）。</p>`}</div>`;
}
