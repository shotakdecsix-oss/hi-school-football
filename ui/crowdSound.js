// 全国優勝の演出用。音源は端末内で作り、音量設定とブラウザーの許可に従う。
import {readPreference} from './preferences.js';

export const CROWD_SOUND_KEY='crowdSound';
let context;
function audioContext(){
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio)return null;
  try{return context??=new Audio();}catch{return null;}
}
function enabled(){return readPreference(CROWD_SOUND_KEY,true,{valid:v=>typeof v==='boolean'});}
export function primeCrowdSound(){
  const unlock=()=>{if(!enabled())return;const c=audioContext();if(c?.state==='suspended')c.resume().catch(()=>{});};
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('keydown',unlock,true);
  return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('keydown',unlock,true);};
}
export function playCrowdSound(){
  if(!enabled())return;
  const c=audioContext();if(!c||c.state!=='running')return;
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
