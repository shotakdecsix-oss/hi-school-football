import {html} from './vendor/preact-htm.js';
import {PlayerLabel,playerTypeShort} from './playerLabel.js';

// マネージャーの体力交代の提案（追H）。ピッチの右端に出す小さな吹き出し1つ。判定は sim/fatigueSuggest.js。
export function FatigueBubble({suggestion,view,persons,busy,onAccept,onLater}) {
  if(!suggestion)return null;
  const team=view.input.teams[0],out=team.players[suggestion.slot],inc=team.bench[suggestion.bench];
  const label=p=>{const person=persons?.[p.id]||p;return html`<b><${PlayerLabel} player=${person} name=${`${p.no}番 ${p.name}`} grade=${true}/></b><small class="fatigue-type">${playerTypeShort(person)}</small>`;};
  return html`<div class="fatigue-bubble" role="status" aria-label="マネージャーからの交代の提案">
    <p class="fatigue-text"><span class="fatigue-who">マネージャー</span>${label(out)}の体力が<b class="fatigue-pct">${Math.min(49,suggestion.percent)}%</b>です。${suggestion.position}の適性が高い${label(inc)}と交代しますか？</p>
    <div class="fatigue-actions"><button class="primary" disabled=${busy} onClick=${()=>onAccept(suggestion)}>交代する</button><button disabled=${busy} onClick=${()=>onLater(suggestion)}>あとで</button></div>
  </div>`;
}
