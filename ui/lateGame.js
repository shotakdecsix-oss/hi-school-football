// 終盤の戦い方（クロージング／ステイ／パワープレー）のポップアップと、選択の扱い（純関数）。エンジンの入力は tactics.late（v50）。
// 将来のハイライトモードの「自動（目安どおり）」は、lateHint の結果を applyLateChoice に渡す（モードの扱いはこの1か所）。
import {html} from './vendor/preact-htm.js';
import {LATE_GAME,lateGameTactics} from '../data/lateGame.js';

export const LATE_SUGGEST_KEY='match.lateSuggest';
const MINUTE=1200, RISK={stay:'いまの指示のまま続けます。',closing:'リスク: ほとんど攻めません。',power:'リスク: 後ろが薄くなり、カウンターを受けやすくなります。'};

// 提案を出す tick（その区間の規定の終わり pend から、前半の長さの 1/3 手前）。後半（half 2）だけ。延長・PK戦・前半では null
export function lateGameTick(rules,frame){
  if(!rules||!frame||frame.half!==2||!(frame.pend>0)||!(rules.half>0))return null;
  return frame.pend-Math.round(rules.half/3*MINUTE);
}
// 出すか: 自校がライブで采配する試合・設定オン・まだ出していない・時刻に達した・終わっていない
export function lateGameDue({rules,frame,enabled=true,live=true,shown=false,finished=false}){
  const t=lateGameTick(rules,frame);
  return !!(enabled&&live&&!shown&&!finished&&t!==null&&frame.t>=t);
}
// 状況の目安（点差 = 自校 − 相手）。選択は制限しない
export function lateHint(diff){return diff>0?'closing':diff<0?'power':'stay';}
export function lateScoreLabel(diff){return diff===0?'同点':diff>0?`${diff}点リード`:`${-diff}点ビハインド`;}
export function lateRemainingMinutes(frame){return Math.max(0,Math.ceil((frame.pend-frame.t)/MINUTE));}
export const LATE_CHOICES=['closing','stay','power'].map(id=>{const p=LATE_GAME.find(x=>x.id===id);return {id,name:p.name,desc:p.desc,risk:RISK[id]};});
export const lateChoicesFor=diff=>{const hint=lateHint(diff);return [...LATE_CHOICES.filter(c=>c.id===hint),...LATE_CHOICES.filter(c=>c.id!==hint)];};

// 選択を指示へ。pre は最初に選ぶ前の指示（ステイで戻す）。返す: {tactics, pre, changed}
export function applyLateChoice({current,pre,id}){
  const base=pre??current;
  if(id==='stay'){const tactics={...base};delete tactics.late;return {tactics,pre:null,changed:JSON.stringify(tactics)!==JSON.stringify(current)};}
  const clean={...base};delete clean.late;
  return {tactics:lateGameTactics(clean,id),pre:clean,changed:true};
}
export const lateNotice=id=>id==='closing'?'クロージング開始':id==='power'?'パワープレー開始':'ステイ（元の指示に戻しました）';

export function LatePopup({diff,remaining,onChoose}){
  const hint=lateHint(diff);
  return html`<div class="late-pop-back"><section class="late-pop" role="dialog" aria-label="終盤の戦い方">
    <h2>終盤の戦い方</h2><p class="late-pop-sub">${lateScoreLabel(diff)} · 残り約${remaining}分</p>
    <div class="late-pop-list">${lateChoicesFor(diff).map(c=>html`<button key=${c.id} class=${`late-opt${c.id===hint?' hint':''}`} onClick=${()=>onChoose(c.id)}>
      <b>${c.name}${c.id===hint?html`<em>目安</em>`:null}</b><span>${c.desc}</span><small>${c.risk}</small></button>`)}</div>
    <button class="late-pop-close" onClick=${()=>onChoose('stay')}>閉じる（ステイ）</button></section></div>`;
}
export function LateModeBar({mode,disabled,onChoose}){
  return html`<section class="late-mode" aria-label="終盤の戦い方"><strong>終盤の戦い方</strong><div>${LATE_CHOICES.map(c=>html`<button key=${c.id} aria-pressed=${mode===c.id} disabled=${disabled} onClick=${()=>onChoose(c.id)}>${c.name}</button>`)}</div></section>`;
}
