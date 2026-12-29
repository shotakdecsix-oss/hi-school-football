// Web Audio による共通効果音。端末設定のみを使い、試合やセーブには影響しない。
import {useEffect,useRef} from './vendor/preact-htm.js';
import {readPreference} from './preferences.js';
import {EV} from '../engine/consts.js';
import {CUE,PLAYC} from '../engine/cue.js';
export const EFFECTS_KEY='sound.effects', BGM_KEY='sound.bgm';
let ctx,master,unlocked=false,installed=false,last=-Infinity,lastSelect=-Infinity;const variants=Object.create(null);
const kinds=new Set(['whistleStart','whistleFoul','whistleEnd','kick','shot','net','save','select','level']);
export function effectsEnabled(){return readPreference(EFFECTS_KEY,true,{valid:v=>typeof v==='boolean'});}
export function primeEffects(){
 if(installed||typeof document==='undefined')return;installed=true;
 const unlock=()=>{try{const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return;if(!ctx){ctx=new A();master=ctx.createGain();master.gain.value=.25;master.connect(ctx.destination)}unlocked=true;if(ctx.state!=='running'){ctx.resume().then(syncMusic).catch(()=>{});syncMusic();}else syncMusic();}catch{}};
 for(const event of ['pointerdown','pointerup','touchend','click','keydown'])document.addEventListener(event,unlock,true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMusic();else syncMusic();});
 globalThis.addEventListener?.('pagehide',stopMusic);
 globalThis.addEventListener?.('pageshow',syncMusic);
 globalThis.addEventListener?.('storage',e=>{if(e.key==='hsf:ui:'+BGM_KEY||e.key===null)syncMusic();});
 globalThis.addEventListener?.('hsf:preference',e=>{if(e.detail===BGM_KEY)syncMusic();});
 document.addEventListener('click',e=>{const button=e.target?.closest?.('button');if(button&&!button.disabled&&e.isTrusted)playEffect('select');});
}
export function playEffect(kind){
 if(!kinds.has(kind)||!effectsEnabled()||!unlocked||!ctx||ctx.state!=='running'||globalThis.document?.hidden)return false;
 const now=ctx.currentTime;if(kind==='select'?now-lastSelect<.12:now-last<.12)return false;
 try{const variant=variants[kind]??0;if(kind==='whistleStart'||kind==='whistleFoul'||kind==='whistleEnd'){playSample(kind==='whistleEnd'?'whistle-long':'whistle-short',()=>synth(kind,variant));}else if(kind!=='net')synth(kind,variant);variants[kind]=1-variant;if(kind==='select')lastSelect=now;else last=now;return true;}catch{return false;}
}
// 再生中の新着のみ。まとめて到着したときは重大な場面を優先し、音の洪水を防ぐ。
export function matchSound(events,cues=[]){
 const types=new Set(events.map(e=>e[1]));
 if(types.has(EV.FULL)||types.has(EV.HALF))return 'whistleEnd';
 if(types.has(EV.GOAL))return 'net';
 if(types.has(EV.FOUL)||types.has(EV.OFFSIDE))return 'whistleFoul';
 if(types.has(EV.SAVE))return 'save';
 if(types.has(EV.SHOT)||events.some(e=>e[1]===EV.PKK))return 'shot';
 if(cues.some(c=>c[1]===CUE.PLAY&&[PLAYC.THROUGH,PLAYC.CROSS,PLAYC.LOB,PLAYC.CLEAR,PLAYC.ONETOUCH,PLAYC.FORWARD].includes(c[4])))return 'kick';
 return null;
}
export function playMatchSound(events,cues){const kind=matchSound(events,cues);if(kind)playEffect(kind);}
function tone(t,f,d,amp=.14,type='sine',end=f){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,end),t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.01);o.onended=()=>{o.disconnect();g.disconnect()}}
function noise(t,d,amp,frequency,type='bandpass'){const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*d),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=buffer;f.type=type;f.frequency.value=frequency;f.Q.value=.8;g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(g);g.connect(master);s.start(t);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect()}}
function whistle(t,d,v){tone(t,v?1700:2100,d,.12,'sine',v?1900:2000);tone(t,v?2300:2700,d,.035,'sine',v?2500:2600);noise(t,d,.025,v?2000:2600)}
function synth(kind,v){const t=ctx.currentTime+.02;if(kind==='whistleStart')whistle(t,v?.28:.19,v);else if(kind==='whistleFoul'){whistle(t,.14,v);if(v)whistle(t+.22,.14,v)}else if(kind==='whistleEnd'){if(v){whistle(t,.14,v);whistle(t+.22,.14,v);whistle(t+.44,.48,v)}else whistle(t,.7,v)}else if(kind==='kick'||kind==='shot'){const shot=kind==='shot';noise(t,shot?.2:.13,shot?.19:.13,v?450:900);tone(t,v?140:210,shot?.22:.13,.17,'sine',55)}else if(kind==='net'){noise(t,v?.65:.38,.13,v?800:1600);noise(t+.1,v?.46:.25,.07,2400)}else if(kind==='save'){noise(t,v?.24:.13,.18,v?500:1100);tone(t,v?180:260,.17,.09,'sine',90)}else if(kind==='select'){tone(t,v?740:880,.14,.12,v?'triangle':'sine',v?950:1100)}else {tone(t,v?440:520,.18,.11,'sine',v?550:660);tone(t+.12,v?660:780,.25,.1,'triangle',v?900:1040);if(v)tone(t+.26,1100,.3,.06)}}

// 音声は操作後に再生し、失敗時は画面を止めない。
export function playSample(name,fallback){
 try{let stopped=false;const audio=new Audio(new URL('../assets/audio/'+name+'.mp3',import.meta.url));audio.volume=.6;
 const fail=()=>{if(!stopped)try{fallback?.();}catch{}};const result=audio.play();result?.catch(fail);return()=>{stopped=true;audio.pause();};
 }catch{try{fallback?.();}catch{}return()=>{};}
}
let scene=null,selected=-1,music=null,musicGain=null,musicSource=null;
export function bgmEnabled(){return readPreference(BGM_KEY,true,{valid:v=>typeof v==='boolean'});}
// 曲は「試合」と「それ以外」が入れ替わるときだけ選び直す。タブや画面の移動では同じ曲を続ける。
let group=null;
export function setMusicScene(next){
 next=next?(next==='match'?'match':'menu'):null;
 if(scene===next)return;
 scene=next;
 if(!next){stopMusic();return;}
 if(group!==next){group=next;let index=Math.floor(Math.random()*(selected<0?9:8));if(selected>=0&&index>=selected)index++;selected=index;}
 syncMusic();
}
const owners=new Map();
function updateOwners(){setMusicScene(Array.from(owners.values()).at(-1)??null);}
export function useMusicScene(next){
 const id=useRef(null);if(!id.current)id.current={};
 useEffect(()=>{const key=id.current;if(next)owners.set(key,next);else owners.delete(key);updateOwners();return()=>{owners.delete(key);updateOwners();};},[next]);
}
function stopMusic(){if(music)music.pause();}
// 再生用の要素は1つを使い回す（iPhone は操作で始めた要素でないと、あとから鳴らせない）。鳴っていれば何もしない。
function syncMusic(){
 if(!scene||!bgmEnabled()||!unlocked||!ctx||globalThis.document?.hidden){stopMusic();return;}
 try{const src=new URL('../assets/audio/bgm'+String(selected+1).padStart(2,'0')+'.mp3',import.meta.url).href;
 if(!music){music=new Audio(src);music.loop=true;music.addEventListener?.('ended',()=>{music.currentTime=0;syncMusic();});
 try{if(!ctx.createMediaElementSource)throw new Error('unavailable');musicSource=ctx.createMediaElementSource(music);musicGain=ctx.createGain();musicGain.gain.value=.12;musicSource.connect(musicGain);musicGain.connect(ctx.destination);}catch{musicSource=null;musicGain=null;music.volume=.12;}}
 else if(music.src!==src)music.src=src;
 else if(music.error)music.load();
 else if(music.paused===false&&!music.ended)return;
 const result=music.play();result?.catch(()=>{});
 }catch{}
}
