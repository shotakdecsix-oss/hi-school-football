import {html} from './vendor/preact-htm.js';
import {TACTIC_STYLES} from '../data/tacticStyles.js';
import {cohesionInput,styleWeights,mainStyle,currentTactics} from '../sim/cohesion.js';

// 習熟度のスタイル別化 段階2（docs/design/cohesion-by-style.md §8）の画面の部品。値は試合へ渡す値（cohesionInput の丸め）と同じ。
const pct=v=>Math.round(v*100);
export const styleOf=tactics=>TACTIC_STYLES.find(s=>s.id===mainStyle(styleWeights(tactics)));
export const leanName=(tactics,short=false)=>`${styleOf(tactics)[short?'short':'name']}寄り`;
const mean=(state,ids,tactics)=>{const fam=cohesionInput(state,ids,tactics).fam;return ids.reduce((a,id)=>a+(fam[id]??1),0)/ids.length;};
// 先発平均の浸透（その指示のとき）。古いセーブ（cohesion なし）・先発なしは null
export const teamFam=(state,ids,tactics)=>state.club.cohesion&&ids.length?mean(state,ids,tactics):null;
// 先発平均の浸透を6つのスタイルそれぞれで（{id: 0〜1}）
export const styleAverages=(state,ids)=>state.club.cohesion&&ids.length?Object.fromEntries(TACTIC_STYLES.map(s=>[s.id,mean(state,ids,s.tac)])):null;

// TacticControls の fam（先発平均）。いま＝保存中（ベース設定）の指示、変更後＝編集中（当日）の指示。古いセーブ・先発なしは null
export function styleFamFor(state,setup){
  const ids=setup.selection.slice(0,11).filter(id=>state.persons[id]),styles=styleAverages(state,ids);
  return styles&&{styles,now:teamFam(state,ids,currentTactics(state)),next:teamFam(state,ids,setup.tactics)};
}
// 小さなゲージ。next があれば「いま→変更後」（減る分は斜線の赤・増える分は斜線の緑。色だけに頼らず ▼▲ と数字も出す）
export function FamGauge({value,next,label='浸透',number=true}){
  const a=pct(value),b=next==null?a:pct(next),dir=b<a?'down':b>a?'up':'',lo=Math.min(a,b);
  const aria=dir?`${label} いま${a}% 変更後${b}%`:`${label} ${a}%`;
  return html`<span class=${`fam-gauge${dir?` ${dir}`:''}`} role="img" aria-label=${aria} title=${aria}><span class="fam-bar"><i style=${{width:`${lo}%`}}/>${dir?html`<i class="fam-delta" style=${{left:`${lo}%`,width:`${Math.abs(b-a)}%`}}/>`:null}</span>${number?html`<small aria-hidden="true">${dir?html`${a}%<b>${dir==='down'?'▼':'▲'}</b>${b}%`:`${a}%`}</small>`:null}</span>`;
}
// 「？」を押すと出る小さな説明
export function MiniHelp({label,children}){
  return html`<details class="mini-help" onClick=${e=>e.stopPropagation()}><summary aria-label=${label} title=${label}>?</summary><div class="mini-help-pop">${children}</div></details>`;
}
// 戦術画面のスタイル・指示の上の行: 「〇〇寄り」＋ゲージ（いま→変更後）＋「？」（6つの数字）
export function StyleFamRow({fam,tactics}){
  return html`<div class="style-fam-row"><span class="style-lean">${leanName(tactics)}</span><${FamGauge} value=${fam.now} next=${fam.next} label="先発平均の浸透"/><${MiniHelp} label="スタイルの浸透の見方">
    <p>先発平均の、スタイルへの習熟。練習と出場で伸び、使わないスタイルは少しずつ下がります。体力系の練習では伸びません。陣形・配置では変わりません。指示を変えると、近いスタイルの値になります。</p>
    <ul>${TACTIC_STYLES.map(s=>html`<li key=${s.id}><span>${s.name}</span><b>${pct(fam.styles[s.id])}%</b></li>`)}</ul>
  </${MiniHelp}></div>`;
}
