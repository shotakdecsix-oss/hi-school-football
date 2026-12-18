import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {usePreference} from './preferences.js';
import {AttackBadge,PitchButtons} from './matchView.js';
import {GOAL_SOUND_KEY,CROWD_SOUND_KEY} from './crowdSound.js';
import {matchStory,recentStoryCues} from '../sim/matchStory.js';

export const STORY_KEY='match.story';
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

export function SoundSettings(){
  const [goal,setGoal]=usePreference(GOAL_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});
  const [crowd,setCrowd]=usePreference(CROWD_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});
  return html`<div class="sound-settings">
    <label>ゴール音を出す<input type="checkbox" checked=${goal} onChange=${e=>setGoal(e.currentTarget.checked)}/></label>
    <label>歓声を出す<input type="checkbox" checked=${crowd} onChange=${e=>setCrowd(e.currentTarget.checked)}/></label>
  </div>`;
}

// 2D・3Dで操作と設定の入口を共有する。3D固有の設定は settings に渡す。
export function MatchControls({controls,camera,settings}){
  const [panel,setPanel]=useState(false);
  const {ex,attack,onAttack,arrowRef,mode3d,color,max,onMode,onMax,storyEnabled,setStoryEnabled,hideAttack}=controls??{};
  return html`<div class="pitch-controls">
    ${camera}
    <button aria-expanded=${panel} aria-controls="match-display-panel" onClick=${()=>setPanel(v=>!v)}>⚙ 表示設定</button>
    ${!hideAttack?html`<${AttackBadge} ex=${ex} on=${attack} onToggle=${onAttack} arrowRef=${arrowRef} mode3d=${mode3d} color=${color}/>`:null}
    <${PitchButtons} mode3d=${mode3d} onMode=${onMode} max=${max} onMax=${onMax}/>
    ${panel?html`<div class="pitch3d-panel" id="match-display-panel" role="group" aria-label="表示設定">
      ${settings}
      <label>実況帯<input type="checkbox" checked=${!!storyEnabled} onChange=${e=>setStoryEnabled?.(e.currentTarget.checked)}/></label>
      <${SoundSettings}/>
      <button onClick=${()=>setPanel(false)}>閉じる</button></div>`:null}
  </div>`;
}
