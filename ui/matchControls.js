import {html,render,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {usePreference} from './preferences.js';
import {AttackBadge,PitchButtons} from './matchView.js';
import {BGM_KEY,EFFECTS_KEY,audioDiagnostics} from './sound.js';
import {GOAL_SOUND_KEY,CROWD_SOUND_KEY} from './crowdSound.js';
import {matchStory,recentStoryCues} from '../sim/matchStory.js';

export const STORY_KEY='match.story';
export const FINISH_CONFIRM_MS=8000;
// 帯を開いた時点より後の見せ場だけを表示する。
export function useMatchStory(view){
  const [enabled,setEnabled]=usePreference(STORY_KEY,false,{valid:v=>typeof v==='boolean'});
  const [story,setStory]=useState(null),seen=useRef(0),cues=useRef([]);
  useEffect(()=>{
    if(!view)return;
    if(!enabled||view.finished){seen.current=view.events.length;cues.current=[];setStory(null);return;}
    const all=cues.current.concat(view.cues??[]);
    if(view.events.length>seen.current){
      const next=matchStory(view.input,view.events,all,seen.current);
      if(next)setStory(next);
    }
    seen.current=view.events.length;
    cues.current=recentStoryCues(cues.current,view.cues,view.frame.t);
  },[view,enabled]);
  useEffect(()=>{if(!story)return;const t=setTimeout(()=>setStory(null),5000);return()=>clearTimeout(t);},[story]);
  return {story:enabled?story:null,storyEnabled:enabled,setStoryEnabled:setEnabled};
}
export function MatchStoryBand({story}){
  return story?html`<p class="match-story" role="status"><span>${story.text}</span></p>`:null;
}

export function SoundSettings({diagnostic=true}={}){
  const [bgm,setBgm]=usePreference(BGM_KEY,true,{valid:v=>typeof v==='boolean'});
  const [effects,setEffects]=usePreference(EFFECTS_KEY,true,{valid:v=>typeof v==='boolean'});
  const [goal,setGoal]=usePreference(GOAL_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});
  const [crowd,setCrowd]=usePreference(CROWD_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});
  return html`<div class="sound-settings">
    <label>BGM<input type="checkbox" checked=${bgm} onChange=${e=>setBgm(e.currentTarget.checked)}/></label>
    <label>効果音<input type="checkbox" checked=${effects} onChange=${e=>setEffects(e.currentTarget.checked)}/></label>
    <label>ゴール音<input type="checkbox" checked=${goal} onChange=${e=>setGoal(e.currentTarget.checked)}/></label>
    <label>歓声<input type="checkbox" checked=${crowd} onChange=${e=>setCrowd(e.currentTarget.checked)}/></label>
    ${diagnostic?html`<${AudioDiag}/>`:null}
  </div>`;
}
// 不具合の報告用（画面を撮って送る）。押すと今の状態に更新する。
export function AudioDiag(){
  const [d,setD]=useState(null);
  return html`<button type="button" class="sound-diag" onClick=${()=>setD(audioDiagnostics())}>${d?html`音の状態 ${d.state}（${d.time}秒） ・ BGM ${d.bgm} ・ 効果音 ${d.effects}<br/>再開 ${d.resumes}回 ・ 作り直し ${d.recreated}回 ・ 直近の中断 ${d.interrupted||'なし'}<br/>直近のエラー ${d.error||'なし'}`:'音の診断（押すと表示・更新）'}</button>`;
}

// 2D・3Dで操作と設定の入口を共有する。3D固有の設定は settings に渡す。
// 画面最大のとき、下の操作バーの ☰ メニュー（.bar-menu-slot）の中に出す（バーどうしが重ならないように）。
// メニューが無い画面（試合終了後など）は、操作バーの上に出す。
export const MENU_SLOT='.match-screen .bar-menu-slot';
export function MatchControls({controls,camera,settings}){
  const [panel,setPanel]=useState(false),[slot,setSlot]=useState(null);
  const {ex,attack,onAttack,arrowRef,mode3d,color,max,onMode,onMax,storyEnabled,setStoryEnabled,hideAttack,closeMenu}=controls??{};
  useEffect(()=>{const e=max?document.querySelector(MENU_SLOT):null;if(e!==slot)setSlot(e);}); // 子の描画が終わってから探す
  const close=f=>()=>{f?.();closeMenu?.();};
  const body=html`<div class=${`pitch-controls${slot?' in-menu':''}`} onClick=${slot?e=>e.stopPropagation():null}>
    ${camera}
    <button aria-expanded=${panel} aria-controls="match-display-panel" aria-label="表示設定" onClick=${()=>setPanel(v=>!v)}>⚙</button>
    ${!hideAttack?html`<${AttackBadge} ex=${ex} on=${attack} onToggle=${onAttack} arrowRef=${arrowRef} mode3d=${mode3d} color=${color}/>`:null}
    <${PitchButtons} mode3d=${mode3d} onMode=${slot?close(onMode):onMode} max=${max} onMax=${slot?close(onMax):onMax}/>
    ${panel?html`<div class="pitch3d-panel" id="match-display-panel" role="group" aria-label="表示設定">
      ${settings}
      <label>実況帯<input type="checkbox" checked=${!!storyEnabled} onChange=${e=>setStoryEnabled?.(e.currentTarget.checked)}/></label>
      <${SoundSettings}/>
      <button onClick=${()=>setPanel(false)}>閉じる</button></div>`:null}
  </div>`;
  // ☰ メニューは別の木なので、毎回その中へ描き直す（外れたら消す）
  useEffect(()=>{if(!slot)return;render(body,slot);});
  useEffect(()=>{if(!slot)return;return()=>render(null,slot);},[slot]);
  return slot?null:body;
}
