// 全国優勝の演出用。音源は端末内で作り、音量設定とブラウザーの許可に従う。
import {effectsEnabled,playSample} from './sound.js';
import {readPreference} from './preferences.js';

export const CROWD_SOUND_KEY='crowdSound';
export const GOAL_SOUND_KEY='match.goalSound';
let context;
function audioContext(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio)return null;
  try{return context??=new Audio();}catch{return null;}
}
function enabled(){return readPreference(CROWD_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});}
function goalEnabled(){return readPreference(GOAL_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});}
export function primeCrowdSound(){
  const unlock=()=>{if(!enabled()&&!goalEnabled())return;const c=audioContext();if(c&&c.state!=='running')c.resume().catch(()=>{});};
  // iOS のタッチ操作では pointerdown より後に再生が許可される場合がある。
  const events=['pointerdown','pointerup','touchend','click','keydown'];
  for(const event of events)document.addEventListener(event,unlock,true);
  return()=>{for(const event of events)document.removeEventListener(event,unlock,true);};
}
export function playCrowdSound(){
  if(!effectsEnabled()||!enabled())return;
  const c=audioContext();if(!c||c.state!=='running')return;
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
  const c=audioContext();if(!c||c.state!=='running')return;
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
