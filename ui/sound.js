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
 const unlock=()=>{try{const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return;if(!ctx){ctx=new A();master=ctx.createGain();master.gain.value=.25;master.connect(ctx.destination)}unlocked=true;if(ctx.state!=='running')ctx.resume().then(syncMusic).catch(()=>{});else syncMusic();}catch{}};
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
 try{const variant=variants[kind]??0;synth(kind,variant);variants[kind]=1-variant;if(kind==='select')lastSelect=now;else last=now;return true;}catch{return false;}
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

// 曲を切り替えるのは画面に新しく入った時だけ。背景化からの復帰は同じ曲を再開。
const pieces={home:[{bpm:142,roots:[110,130.81,98,146.83],rhythm:[0,1,3,4,6,7],bass:[0,0,7,0,12,7,0,7]},{bpm:126,roots:[98,123.47,130.81,110],rhythm:[0,2,3,5,6],bass:[0,7,0,7,0,12,7,0]},{bpm:154,roots:[123.47,98,110,146.83],rhythm:[0,1,2,4,5,7],bass:[0,7,12,7,0,7,10,7]}],match:[{bpm:148,roots:[82.41,98,110,87.31],rhythm:[0,1,2,3,5,6,7],bass:[0,0,0,7,0,0,12,7]},{bpm:164,roots:[110,87.31,98,82.41],rhythm:[0,2,3,4,6,7],bass:[0,0,7,0,12,7,0,0]}]};
let scene=null,selected=null,musicBus=null,musicTimer=null;const nextIndex={home:0,match:0};
export function bgmEnabled(){return readPreference(BGM_KEY,true,{valid:v=>typeof v==='boolean'});}
export function setMusicScene(next){
 if(next!=='home'&&next!=='match')next=null;
 if(scene===next)return;
 stopMusic();scene=next;
 if(scene){selected=nextIndex[scene];nextIndex[scene]=(selected+1)%pieces[scene].length;}else selected=null;
 syncMusic();
}
const owners=new Map();
function updateOwners(){setMusicScene(Array.from(owners.values()).at(-1)??null);}
export function useMusicScene(next){
 const id=useRef(null);if(!id.current)id.current={};
 useEffect(()=>{const key=id.current;if(next)owners.set(key,next);else owners.delete(key);updateOwners();return()=>{owners.delete(key);updateOwners();};},[next]);
}
function stopMusic(){if(musicTimer!==null)clearInterval(musicTimer);musicTimer=null;if(musicBus){musicBus.gain.cancelScheduledValues(ctx.currentTime);musicBus.gain.setValueAtTime(0,ctx.currentTime);musicBus.disconnect();musicBus=null;}}
function syncMusic(){
 if(!scene||!bgmEnabled()||!unlocked||!ctx||ctx.state!=='running'||globalThis.document?.hidden){stopMusic();return;}
 if(musicBus)return;
 try{const piece=pieces[scene][selected],beat=60/piece.bpm,bar=beat*4;let next=ctx.currentTime+.04,barIndex=0;const bus=ctx.createGain();bus.gain.value=.42;bus.connect(master);musicBus=bus;
// 波形整形で歪ませた2音のパワーコード。各音は個別に切って輪郭を作る。
const curve=new Float32Array(1024);for(let i=0;i<curve.length;i++){const x=i*2/(curve.length-1)-1;curve[i]=Math.tanh(x*5)}
function guitar(t,f,d){const mix=ctx.createGain(),dist=ctx.createWaveShaper(),filter=ctx.createBiquadFilter(),env=ctx.createGain();dist.curve=curve;dist.oversample='2x';filter.type='lowpass';filter.frequency.value=2300;env.gain.setValueAtTime(.0001,t);env.gain.exponentialRampToValueAtTime(.047,t+.009);env.gain.exponentialRampToValueAtTime(.0001,t+d);mix.connect(dist);dist.connect(filter);filter.connect(env);env.connect(bus);[f,f*1.4983].forEach(freq=>{const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=freq;o.connect(mix);o.start(t);o.stop(t+d+.01);o.onended=()=>o.disconnect()});setTimeout(()=>{mix.disconnect();dist.disconnect();filter.disconnect();env.disconnect()},Math.max(0,(t+d-ctx.currentTime)*1000+100))}
function bass(t,f,d){const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(bus);o.start(t);o.stop(t+d+.01);o.onended=()=>{o.disconnect();g.disconnect()}}
function drum(t,kind){if(kind==='kick'){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(145,t);o.frequency.exponentialRampToValueAtTime(42,t+.14);g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.0001,t+.18);o.connect(g);g.connect(bus);o.start(t);o.stop(t+.19);o.onended=()=>{o.disconnect();g.disconnect()};return}const d=kind==='snare'?.16:.045,buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*d),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();source.buffer=buffer;filter.type='highpass';filter.frequency.value=kind==='snare'?1000:6500;g.gain.setValueAtTime(kind==='snare'?.075:.025,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);source.connect(filter);filter.connect(g);g.connect(bus);source.start(t);source.onended=()=>{source.disconnect();filter.disconnect();g.disconnect()}}
function schedule(){while(next<ctx.currentTime+.25){const root=piece.roots[barIndex%4];for(let j=0;j<8;j++){const t=next+j*beat/2;if(piece.rhythm.includes(j))guitar(t,root,beat*(j===7?.27:.39));bass(t,root/2*Math.pow(2,piece.bass[(j+(barIndex>=4?2:0))%8]/12),beat*.4);drum(t,'hat');if(j===0||j===4||(barIndex%2&&j===3))drum(t,'kick');if(j===2||j===6)drum(t,'snare')}next+=bar;barIndex=(barIndex+1)%8}}schedule();musicTimer=setInterval(schedule,100)}

 catch{stopMusic();}
}
