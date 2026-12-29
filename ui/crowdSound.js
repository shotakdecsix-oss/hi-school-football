// 全国優勝の演出用。音源は端末内で作り、音量設定とブラウザーの許可に従う。
import {effectsEnabled,playSample,primeEffects,liveContext,audioBus,onAudioSync,loadSample,setMusicMuted,EFFECTS_KEY} from './sound.js';
import {BGM} from './bgmScenes.js';
import {readPreference} from './preferences.js';

export const CROWD_SOUND_KEY='crowdSound';
export const GOAL_SOUND_KEY='match.goalSound';
function enabled(){return readPreference(CROWD_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});}
function goalEnabled(){return readPreference(GOAL_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});}
// 効果音・BGM と同じ context を使う（解禁と回復は sound.js）。
export function primeCrowdSound(){return primeEffects();}
export function playCrowdSound(){
  if(!effectsEnabled()||!enabled())return;
  const c=liveContext();if(!c)return;
  return playSample('cheer',()=>synthCrowd(c));
}
function synthCrowd(c){
  try{
    const seconds=2.5,rate=c.sampleRate,buffer=c.createBuffer(1,Math.ceil(rate*seconds),rate),samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),now=c.currentTime;
    source.buffer=buffer;filter.type='bandpass';filter.Q.value=.7;
    filter.frequency.setValueAtTime(520,now);filter.frequency.linearRampToValueAtTime(1150,now+.8);
    filter.frequency.linearRampToValueAtTime(760,now+seconds);
    gain.gain.setValueAtTime(0,now);gain.gain.setValueAtTime(0,now+.3);
    gain.gain.linearRampToValueAtTime(.14,now+.7);gain.gain.linearRampToValueAtTime(.09,now+1.6);
    gain.gain.linearRampToValueAtTime(0,now+seconds);
    source.connect(filter);filter.connect(gain);gain.connect(c.destination);
    const stop=()=>{try{source.stop();}catch{}};
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};source.start(now);return stop;
  }catch{return;}
}

export function playGoalSound(){
  if(!effectsEnabled()||!goalEnabled())return;
  const c=liveContext();if(!c)return;
  // 試合画面では場内の音ごと爆発させ、演出が消えても余韻を残す（画面を出るときに止める）。
  if(screens.size){burst(c);return ()=>{};}
  return playSample('goal',()=>synthGoal(c));
}
function synthGoal(c){
  try{
    const now=c.currentTime,osc=c.createOscillator(),gain=c.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(720,now);
    osc.frequency.linearRampToValueAtTime(1080,now+.16);
    osc.frequency.linearRampToValueAtTime(920,now+.34);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.075,now+.025);
    gain.gain.linearRampToValueAtTime(0,now+.4);
    osc.connect(gain);gain.connect(c.destination);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start(now);osc.stop(now+.42);
    return()=>{try{osc.stop();}catch{}};
  }catch{return;}
}

// --- 試合中の場内の音 ---
// level: 0=ふだんのざわめき 〜 1=ゴール前の最高潮。得点はさらに上の爆発。
const screens=new Set();
let level=0,burstUntil=0,bed=null,roar=[],settle=null;
const BED_MIN=.1,BED_MAX=.5,BED_GOAL=.8,GOAL_MS=3500,RISE_S=.3,FALL_S=1.6;
export function setCrowd(key,next){
  if(next===null){
    if(!screens.delete(key))return;
    setMusicMuted(key,false);
    if(!screens.size){level=0;burstUntil=0;stopRoar();stopBed();}
    return;
  }
  if(!screens.has(key)){screens.add(key);setMusicMuted(key,!BGM.matchMusic);}
  level=Math.max(0,Math.min(1,next));syncCrowd();
}
function stopRoar(){clearTimeout(settle);for(const stop of roar)stop?.();roar=[];}
function burst(c){
  stopRoar();
  roar=[playSample('goal',()=>synthGoal(c),1.5)];
  if(enabled())roar.push(playSample('cheer',()=>synthCrowd(c),1.5));
  burstUntil=Date.now()+GOAL_MS;syncCrowd();
  settle=setTimeout(syncCrowd,GOAL_MS+20);
}
function stopBed(){
  const b=bed;if(!b)return;bed=null;
  for(const s of b.sources)try{s.stop();s.disconnect();}catch{}
  try{b.filter.disconnect();b.gain.disconnect();}catch{}
}
// 歓声の素材の中ほどを、つなぎ目を重ねて輪にする。読めないときは雑音で作る。
function loopBuffer(c,from){
  const rate=from?.sampleRate??c.sampleRate;
  if(!from?.getChannelData){const b=c.createBuffer(1,Math.ceil(rate*3),rate),d=b.getChannelData(0);let v=0;for(let i=0;i<d.length;i++){v=v*.9+(Math.random()*2-1)*.1;d[i]=v*2;}return b;}
  const data=from.getChannelData(0),start=Math.min(Math.floor(rate*.3),Math.floor(data.length/10)),span=Math.min(Math.floor(rate*4),data.length-start),join=Math.min(Math.floor(rate*.5),Math.floor(span/4)),length=span-join;
  const b=c.createBuffer(1,length,rate),d=b.getChannelData(0);
  for(let i=0;i<length;i++){const x=data[start+i];if(i>=join){d[i]=x;continue;}const a=i/join*Math.PI/2;d[i]=x*Math.sin(a)+data[start+length+i]*Math.cos(a);}
  return b;
}
function startBed(c){
  const b=bed={ctx:c,sources:[],target:-1};
  b.filter=c.createBiquadFilter();b.filter.type='lowpass';b.filter.frequency.value=900;
  b.gain=c.createGain();b.gain.gain.value=0;b.filter.connect(b.gain);b.gain.connect(c.destination);
  const run=from=>{
    if(bed!==b)return;
    const buffer=loopBuffer(c,from);
    // 速さの違う2本を重ねて、繰り返しを目立たなくする。
    for(const [speed,at] of [[1,0],[.83,.45]]){const s=c.createBufferSource();s.buffer=buffer;s.loop=true;if(s.playbackRate)s.playbackRate.value=speed;s.connect(b.filter);s.start(0,buffer.duration*at||0);b.sources.push(s);}
  };
  const loading=loadSample('cheer');
  if(loading)loading.then(run,()=>run(null));else run(null);
}
function syncCrowd(){
  const c=audioBus();
  if(!c||!screens.size||!effectsEnabled()||!enabled()){stopBed();return;}
  if(bed&&bed.ctx!==c)stopBed();
  if(!bed)startBed(c);
  const goal=Date.now()<burstUntil,target=goal?2:level;
  // 同じ大きさなら触らない（早送りで何度呼ばれても、なめらかなまま）。
  if(Math.abs(target-bed.target)<.02)return;
  const tau=target>bed.target?(goal?.08:RISE_S):FALL_S,t=c.currentTime;bed.target=target;
  const set=(p,v)=>{p.cancelScheduledValues?.(t);if(p.setTargetAtTime)p.setTargetAtTime(v,t,tau);else p.value=v;};
  set(bed.gain.gain,goal?BED_GOAL:BED_MIN+(BED_MAX-BED_MIN)*level);
  set(bed.filter.frequency,goal?8000:900+4100*level);
}
onAudioSync(syncCrowd);
globalThis.addEventListener?.('hsf:preference',e=>{if(e.detail===CROWD_SOUND_KEY||e.detail===EFFECTS_KEY)syncCrowd();});
