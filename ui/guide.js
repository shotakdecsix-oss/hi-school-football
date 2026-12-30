// 案内役の女子マネージャーの吹き出し（ホームの本文内。操作ボタンには重ねない）。条件とセリフは ui/guideRules.js。
import {html,useState,useEffect} from './vendor/preact-htm.js';
import {usePreference} from './preferences.js';
import {GUIDE_NAME,LEVEL_KEY,LEVELS,validLevel,gameKey,readRecord,writeRecord,startTour,nextStep,skipTour,visitPage,guideView,closeTip} from './guideRules.js';

const face=name=>new URL(`../assets/guide/${name}.webp`,import.meta.url).href;
export const useGuideLevel=()=>usePreference(LEVEL_KEY,'normal',{valid:validLevel});

export function beginGuide(state) {
  const key=gameKey(state);
  writeRecord(key,startTour({said:[],today:null},state.clock.day));
}
export function guideVisit(state,page) {
  const key=gameKey(state),before=readRecord(key),after=visitPage(before,state.clock.day,page);
  if(after!==before)writeRecord(key,after);
}

export function GuidePopup({face:name='normal',text,onGo,onClose,onSkip}) {
  return html`<aside class="guide-pop" role="status" aria-label=${`マネージャー ${GUIDE_NAME}の案内`}>
    <img class="guide-face" src=${face(name)} alt="" width="92" height="100"/>
    <div class="guide-body"><p><b>${GUIDE_NAME}</b>${text}</p>
      <div class="guide-actions">${onSkip?html`<button type="button" class="guide-skip" onClick=${onSkip}>スキップ</button>`:null}
        <button type="button" onClick=${onClose}>閉じる</button>
        ${onGo?html`<button type="button" class="guide-go" onClick=${onGo}>そこへ行く →</button>`:null}</div></div>
  </aside>`;
}

// 報告画面に埋め込む案内。進行ボタンには重ねない。
export function GuideMessage({children}) {
  return html`<aside class="guide-message" aria-label=${`マネージャー ${GUIDE_NAME}の案内`}><img src=${face('normal')} alt="" width="60" height="66"/><div><b>${GUIDE_NAME}</b><div>${children}</div></div></aside>`;
}

// ホームに置く。todo は「今日やること」の並び（{key,kind,to|act}）
export function HomeGuide({state,todo,onNavigate}) {
  const [level]=useGuideLevel(),[,setTick]=useState(0);
  const key=gameKey(state),day=state.clock.day,before=readRecord(key);
  const {view,record}=guideView(before,day,level,todo);
  useEffect(()=>{if(record!==before)writeRecord(key,record);});
  if(!view)return null;
  const save=next=>{writeRecord(key,next);setTick(n=>n+1);};
  if(view.type==='tour')return html`<${GuidePopup} face=${view.face} text=${view.text}
    onGo=${view.page?()=>onNavigate(view.page):null} onClose=${()=>save(nextStep(record,day))} onSkip=${()=>save(skipTour(record,day))}/>`;
  const item=todo.find(t=>t.key===view.key);
  return html`<${GuidePopup} face=${view.face} text=${view.text} onClose=${()=>save(closeTip(record))}
    onGo=${()=>{save(closeTip(record));if(item.act)item.act();else onNavigate(item.to);}}/>`;
}

export function GuideSetting() {
  const [level,setLevel]=useGuideLevel();
  return html`<label class="muted">${GUIDE_NAME}の案内 <select value=${level} onChange=${e=>setLevel(e.currentTarget.value)}>${LEVELS.map(([id,name])=>html`<option key=${id} value=${id}>${name}</option>`)}</select></label>`;
}
