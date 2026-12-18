import {html,useRef} from './vendor/preact-htm.js';
import {matchTargetTick} from '../sim/matchClock.js';

// 観戦を止めて、表示時計の指定分へ進める。
export function useMatchCalculation({view,busy,onOpen,onCalculate}) {
  const ref=useRef(null),f=view?.frame,rules=view?.input?.rules;
  const last=rules?2*(rules.half+(rules.et||0)):0;
  const minutes=f&&!view.finished&&f.half!==5?[...new Set([...Array.from({length:Math.floor(last/5)},(_,i)=>(i+1)*5),rules.half,last])]
    .sort((a,b)=>a-b).filter(n=>matchTargetTick(rules,f,n)>f.t):[];
  const open=()=>{onOpen();ref.current?.showModal();};
  const dialog=html`<dialog ref=${ref} aria-label="指定分まで計算"><form onSubmit=${e=>{e.preventDefault();const n=Number(new FormData(e.currentTarget).get('target'));if(!minutes.includes(n))return;ref.current.close();onCalculate(n);}}>
    <div class="dialog-heading"><h2>指定分まで計算</h2><button type="button" onClick=${()=>ref.current.close()}>閉じる</button></div>
    <p>表示時計の指定分で止めます。</p><label>停止する分 <select name="target" required><option value="">選んでください</option>${minutes.map(n=>html`<option value=${n}>${n}分</option>`)}</select></label>
    <button class="primary" type="submit" disabled=${busy||!minutes.length}>計算する</button></form></dialog>`;
  return {open,disabled:busy||!minutes.length,dialog};
}
