import {html} from './vendor/preact-htm.js';
import {PlayerLabel,playerTypeShort,usePlayerTypeReference} from './playerLabel.js';
import {starsLabel} from '../sim/playerPresentation.js';

// マネージャーの体力交代の提案（追H）。ピッチの右端に出す小さな吹き出し1つ。判定は sim/fatigueSuggest.js。
// 負けているとき（suggestion.deficit。B218）は、点差と残りの人数を見出しにして目立たせ、「ほかを選ぶ」「閉じる」を出す。
export function FatigueBubble({suggestion,view,persons,ratings,busy,onAccept,onLater,onChoose}) {
  const typeReference = usePlayerTypeReference();
  if(!suggestion)return null;
  const team=view.input.teams[0],out=view.players?.[0]?.[suggestion.slot]??team.players[suggestion.slot],inc=team.bench[suggestion.bench];
  const label=p=>{
    const person=persons?.[p.id]||p,stars=ratings?.[p.id]?.stars;
    return html`<b><${PlayerLabel} player=${person} name=${`${p.no}番 ${p.name}`} grade=${true}/>${stars?html`<span class="fatigue-stars" aria-label=${`部内相対評価 ${stars}/5`}>${starsLabel(stars)}</span>`:null}</b><small class="fatigue-type">${playerTypeShort(person, typeReference)}</small>`;
  };
  // 2行で読ませる（番号と姓だけ。学年・★・タイプは出さない。SHO 2026-12-22）
  const short=p=>`${p.no}番 ${p.name.split(/\s/)[0]}`;
  if(suggestion.deficit)return html`<div class="fatigue-bubble chase" role="status" aria-label="負けているときの交代の提案">
    <p class="chase-head">⚠ ${suggestion.deficit}点ビハインド<small>交代あと${suggestion.left}人</small></p>
    <p class="chase-pair"><span>下げる: <b>${short(out)}</b>（<b class="fatigue-pct">${suggestion.percent}%</b>）</span><span>入れる: <b>${short(inc)}</b></span></p>
    <div class="fatigue-actions"><button class="primary" disabled=${busy} onClick=${()=>onAccept(suggestion)}>交代する</button><button disabled=${busy} onClick=${()=>onChoose(suggestion)}>ほかを選ぶ</button><button onClick=${()=>onLater(suggestion)}>閉じる</button></div>
  </div>`;
  return html`<div class="fatigue-bubble" role="status" aria-label="マネージャーからの交代の提案">
    <p class="fatigue-text"><span class="fatigue-who">マネージャー</span>${label(out)}の体力が<b class="fatigue-pct">${Math.min(49,suggestion.percent)}%</b>です。${suggestion.position}の適性が高い${label(inc)}と交代しますか？</p>
    <div class="fatigue-actions"><button class="primary" disabled=${busy} onClick=${()=>onAccept(suggestion)}>交代する</button><button disabled=${busy} onClick=${()=>onLater(suggestion)}>あとで</button></div>
  </div>`;
}
