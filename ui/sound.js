// Web Audio による共通効果音。端末設定のみを使い、試合やセーブには影響しない。
import {useEffect,useRef} from './vendor/preact-htm.js';
import {readPreference} from './preferences.js';
import {BGM,TRACKS,POOL,POOL_START} from './bgmScenes.js';
import {EV} from '../engine/consts.js';
import {CUE,PLAYC} from '../engine/cue.js';
export const EFFECTS_KEY='sound.effects', BGM_KEY='sound.bgm';
// すべての音を1つの AudioContext で鳴らす。iPhone は <audio> と混ぜると context が止まりやすいので使わない。
let ctx,master,musicGain,sampleGain,unlocked=false,unbind=null,last=-Infinity,lastSelect=-Infinity;const variants=Object.create(null);
const kinds=new Set(['whistleStart','whistleFoul','whistleEnd','kick','shot','net','save','near','select','ok','cancel','level','hirameki']);
// 'sfx/…' は再配布できない素材。BGM と同じ Blob（BGM.base）に置く。空の間・読めないときは合成音か無音。
const SFX={shot:'shot',save:'sfx/save',near:'sfx/save',select:'ui-select',ok:'ui-ok',cancel:'ui-cancel',level:'sfx/levelup',net:'goal-net',post:'goal-post',hirameki:'sfx/hirameki'};
// 今の素材の置き換え先（Blob）。割り当てはこの表だけで変えられる。空の間・読めないときは今の素材。
// ゴール=歓声と拍手1、全国優勝の歓声=歓声と拍手2、短い笛=警官のホイッスル1、長い笛=警官のホイッスル2
const REPLACE={goal:'sfx/goal',cheer:'sfx/cheer-champion','whistle-short':'sfx/whistle-short','whistle-long':'sfx/whistle-long'};
const VOLUME={shot:.7,select:.2,ok:.25,cancel:.2,save:.7,near:.55,level:.7,net:1.2,post:1.2,hirameki:.7};
const UI=new Set(['select','ok','cancel']),CANCEL=/戻る|閉じる|キャンセル|取り?消|やめる|✕|×/;
const SAVE_GAP=6;let lastSave=-Infinity,lastNet=-Infinity;
const BGM_RATE=22050,STUCK_MS=1000,RETRY_MS=5000,LATE_MS=1500,LOAD_MS=20000,FADE_S=1;
// 試合の段と会場による倍率（crowdSound.js が渡す）。セーブ・惜しいシュートの反応と、終了の拍手にかける。
let reactionMix=1,applauseMix=.8;
export function setReactionMix(reaction,applause){reactionMix=reaction;applauseMix=Math.min(1.1,applause);}
export function effectsEnabled(){return readPreference(EFFECTS_KEY,true,{valid:v=>typeof v==='boolean'});}
export function bgmEnabled(){return readPreference(BGM_KEY,true,{valid:v=>typeof v==='boolean'});}

// --- context の状態と回復 ---
let ran=false,lost=false,stale=false,waitingSince=0,probe={t:-1,at:0};
const report={resumes:0,recreated:0,error:'',interrupted:''};
const clock=()=>new Date().toTimeString().slice(0,8);
function note(where,e){report.error=`${clock()} ${where}: ${e?.name&&e.name!=='Error'?e.name+' ':''}${e?.message||e||'失敗'}`;}
// iPhone のマナーモードでも鳴らす（SHO 2026-12-30）。Web Audio は既定だと消音されるので「再生」扱いにする。
// BGM も効果音も切ってあるときは既定に戻し、ほかのアプリの音楽を止めない。対応しない端末では何もしない。
function setSession(){
 try{const session=globalThis.navigator?.audioSession;if(session)session.type=effectsEnabled()||bgmEnabled()?'playback':'auto';}
 catch(e){note('音の種類',e);}
}
function createContext(){
 const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return;
 setSession();
 ctx=new A();
 const gain=v=>{const g=ctx.createGain();g.gain.value=v;g.connect(ctx.destination);return g};
 master=gain(.25);musicGain=gain(.12);sampleGain=gain(.6);
 ctx.onstatechange=onState;
 last=lastSelect=lastKick=lastSave=lastNet=-Infinity;dropAfterPost();stale=false;waitingSince=0;probe={t:-1,at:0};
}
function onState(){
 if(!ctx)return;
 probe={t:-1,at:0};
 if(ctx.state==='running'){if(lost){lost=false;report.resumes++;}ran=true;waitingSince=0;syncMusic();return;}
 if(!ran)return;
 if(!lost){lost=true;report.interrupted=`${clock()} ${ctx.state}`;}
 wake();
}
// 止まっていたら再開を試す。閉じられていたら作り直す。
function wake(){
 if(!unlocked||!ctx||globalThis.document?.hidden)return;
 try{
  if(ctx.state==='closed')rebuild();
  if(ctx&&ctx.state!=='running')Promise.resolve(ctx.resume()).then(onState).catch(e=>note('再開',e));
 }catch(e){note('再開',e);}
}
function rebuild(){
 stopMusic();
 const old=ctx;old.onstatechange=null;
 if(ran&&!lost){lost=true;report.interrupted=`${clock()} ${old.state}`;}
 try{if(old.state!=='closed')Promise.resolve(old.close?.()).catch(()=>{});}catch{}
 ctx=null;createContext();report.recreated++;
}
// 復帰直後、running のままで時計が進まないことがある。次の操作で作り直す。
function checkClock(){
 const c=ctx;if(!c||c.state!=='running')return;
 const t=c.currentTime;setTimeout(()=>{if(ctx===c&&c.state==='running'&&c.currentTime===t&&!globalThis.document?.hidden)stale=true;},700);
}
// 操作のたびに確認する。再開できないまま、または running なのに時計が進まないときは作り直す。
function stuck(){
 if(stale)return true;
 const at=Date.now();
 if(ctx.state!=='running'){if(!waitingSince)waitingSince=at;return at-waitingSince>STUCK_MS;}
 if(probe.t!==ctx.currentTime){probe={t:ctx.currentTime,at};return false;}
 return at-probe.at>STUCK_MS;
}
export function primeEffects(){
 if(unbind||typeof document==='undefined')return unbind;
 const unlock=()=>{try{
  if(!ctx)createContext();else if(ctx.state==='closed'||stuck())rebuild();
  if(!ctx)return;
  unlocked=true;
  // 古い iOS は、操作中に一度音源を鳴らすと解禁される。
  if(ctx.state!=='running'&&ctx.createBufferSource){const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,22050);s.connect(ctx.destination);s.start(0);}
  wake();syncMusic();
  // 遅れが目立つ音は、先に読み込んでおく。
  for(const name of ['whistle-short','whistle-long','goal','cheer','pass1','pass2',...new Set(Object.values(SFX))])if(name)loadSample(name)?.catch(()=>{});
 }catch(e){note('解除',e);}};
 // iOS はタッチの pointerdown では再生を許可しない。指を離した後の操作だけを使う。
 const events=['pointerup','touchend','click','keydown'];
 for(const event of events)document.addEventListener(event,unlock,true);
 const back=()=>{wake();syncMusic();checkClock();};
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopSamples();syncMusic();waitingSince=0;probe={t:-1,at:0};}else back();});
 globalThis.addEventListener?.('pagehide',()=>{stopSamples();stopMusic();});
 globalThis.addEventListener?.('pageshow',back);
 globalThis.addEventListener?.('focus',back);
 globalThis.addEventListener?.('storage',e=>{if(e.key==='hsf:ui:'+BGM_KEY||e.key===null)syncMusic();});
 globalThis.addEventListener?.('hsf:preference',e=>{if(e.detail===BGM_KEY||e.detail===EFFECTS_KEY)setSession();if(e.detail===BGM_KEY)syncMusic();if(e.detail===EFFECTS_KEY&&!effectsEnabled())stopSamples();});
 document.addEventListener('click',e=>{const button=e.target?.closest?.('button');if(button&&!button.disabled&&e.isTrusted)playEffect(buttonSound(button));});
 unbind=()=>{for(const event of events)document.removeEventListener(event,unlock,true);};
 return unbind;
}
export function buttonSound(button){
 if(CANCEL.test(`${button.textContent??''} ${button.getAttribute?.('aria-label')??''}`))return 'cancel';
 return button.classList?.contains('primary')?'ok':'select';
}
// 合成音・素材を鳴らせる状態か。止まっていれば再開を試す（止まっている間の音は、ためずに捨てる）。
export function liveContext(){
 if(!unlocked||!ctx||globalThis.document?.hidden)return null;
 if(ctx.state!=='running')wake();
 return ctx?.state==='running'?ctx:null;
}
export function playEffect(kind){
 if(!kinds.has(kind)||!effectsEnabled()||!liveContext())return false;
 if((kind==='net'||kind==='save'||kind==='near')&&ctx.currentTime<postUntil){afterPost(kind);return true;}
 const now=ctx.currentTime,ui=UI.has(kind);// ネットは得点の合図なので、直前の蹴りに消されないよう別の間隔で数える。
 if(kind==='net'?now-lastNet<1:ui?now-lastSelect<.12:now-last<.12)return false;
 // 歓声は長いので、続けて起きても重ねない（早送り・ハイライトで連打にしない）。
 const cheer=(kind==='save'||kind==='near')&&!!BGM.base;if(cheer&&now-lastSave<SAVE_GAP)return false;
 if(kind==='near'&&!BGM.base)return false;
 try{const variant=variants[kind]??0,fallback=()=>synth(ui?'select':kind==='hirameki'?'level':kind,variant);
  if(kind==='whistleStart'||kind==='whistleFoul'||kind==='whistleEnd')playSample(kind==='whistleEnd'?'whistle-long':'whistle-short',()=>synth(kind,variant));
  else if(kind==='kick')synth(kind,variant);
  else if(kind==='near')playSample(SFX.near,null,VOLUME.near*reactionMix);
  else playReady(SFX[kind],fallback,VOLUME[kind]*(kind==='save'?reactionMix:1));
  variants[kind]=1-variant;if(cheer)lastSave=now;if(ui)lastSelect=now;else{last=now;if(kind==='net')lastNet=now;}return true;}catch(e){note('効果音',e);return false;}
}
// ポスト・バー直撃。直前のシュート音に消されないよう、間隔は別に数える（早送りでは長くあける）。
// 鳴らしたあと POST_LEAD 秒は、ネットと歓声を待たせる（ポスト → ネット → 歓声 の順）。
export const POST_LEAD=.5;
let lastPost=-Infinity,postUntil=-Infinity,held=null;
export function playPost(speed=1){
 if(!effectsEnabled()||!liveContext())return false;
 const now=ctx.currentTime;if(now>=lastPost&&now-lastPost<(speed>=30?4:1.5))return false;
 try{const t=now+.02;
  playReady(SFX.post,()=>{noise(t,.05,.12,2500);tone(t,520,.6,.16,'triangle',505);tone(t,1370,.35,.06,'sine',1350);},VOLUME.post);
  lastPost=now;postUntil=now+POST_LEAD;return true;}catch(e){note('効果音',e);return false;}
}
// 待たせる反応は1つだけ。ネットを最優先（惜しい歓声の予定は、入ったら取り消す）。
function afterPost(kind){
 if(held){if(held.kind==='net'||kind==='near')return;clearTimeout(held.timer);}
 held={kind,timer:setTimeout(()=>{held=null;postUntil=-Infinity;playEffect(kind);},Math.max(0,postUntil-ctx.currentTime)*1000)};
}
function dropAfterPost(){clearTimeout(held?.timer);held=null;lastPost=postUntil=-Infinity;}
// 再生中の新着のみ。まとめて到着したときは重大な場面を優先し、音の洪水を防ぐ。
export function matchSound(events,cues=[]){
 const types=new Set(events.map(e=>e[1]));
 if(types.has(EV.FULL)||types.has(EV.HALF))return 'whistleEnd';
 if(types.has(EV.GOAL))return 'net';
 if(types.has(EV.FOUL)||types.has(EV.OFFSIDE))return 'whistleFoul';
 if(types.has(EV.SAVE))return 'save';
 if(types.has(EV.SHOT)||events.some(e=>e[1]===EV.PKK))return 'shot';
 if(cues.some(c=>c[1]===CUE.PLAY&&[PLAYC.THROUGH,PLAYC.CROSS,PLAYC.LOB,PLAYC.CLEAR,PLAYC.ONETOUCH,PLAYC.FORWARD].includes(c[4])))return 'kick';
 if(types.has(EV.MISS))return 'near';
 return null;
}
// kicks = [tick, 球の速さ]。あれば蹴りの音はすべてここから出す（短いパスは控えめ、早送りは間引く）。
// posts = 枠に当たった tick。飛ばした区間の分は渡さない。
export function playMatchSound(events,cues,kicks,speed=1,posts){
 const kind=matchSound(events,cues);
 // 入らなければ惜しい歓声。あとから得点が届けばネットに差し替わる。
 if(posts?.length&&playPost(speed)&&!events.some(e=>e[1]===EV.GOAL))afterPost('near');
 if(kind&&!(kind==='kick'&&kicks))playEffect(kind);
 if(kicks?.length&&kind!=='shot'&&kind!=='save'&&kind!=='near')playKick(Math.max(...kicks.map(k=>k[1])),speed);
}
let lastKick=-Infinity;
export function playKick(power,speed=1){
 if(!effectsEnabled()||!liveContext())return false;
 const hard=power>=16,fast=speed>=30;
 if(fast&&!hard)return false;
 const now=ctx.currentTime;if(now>=lastKick&&now-lastKick<(fast?.35:.1))return false;
 try{const v=variants.kick??0,t=now+.02,k=hard?1.8:.9;
  // パスは2つの素材を交互に。読み込み前は合成音。
  playReady(v?'pass2':'pass1',()=>{noise(t,hard?.13:.08,.13*k,v?450:900);tone(t,v?140:210,hard?.13:.08,.17*k,'sine',55);},hard?.4:.25);
  variants.kick=1-v;lastKick=now;return true;}catch(e){note('効果音',e);return false;}
}
function tone(t,f,d,amp=.14,type='sine',end=f){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,end),t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.01);o.onended=()=>{o.disconnect();g.disconnect()}}
function noise(t,d,amp,frequency,type='bandpass'){const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*d),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=buffer;f.type=type;f.frequency.value=frequency;f.Q.value=.8;g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(g);g.connect(master);s.start(t);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect()}}
function whistle(t,d,v){tone(t,v?1700:2100,d,.12,'sine',v?1900:2000);tone(t,v?2300:2700,d,.035,'sine',v?2500:2600);noise(t,d,.025,v?2000:2600)}
function synth(kind,v){const t=ctx.currentTime+.02;if(kind==='whistleStart')whistle(t,v?.28:.19,v);else if(kind==='whistleFoul'){whistle(t,.14,v);if(v)whistle(t+.22,.14,v)}else if(kind==='whistleEnd'){if(v){whistle(t,.14,v);whistle(t+.22,.14,v);whistle(t+.44,.48,v)}else whistle(t,.7,v)}else if(kind==='kick'||kind==='shot'){const shot=kind==='shot';noise(t,shot?.2:.13,shot?.19:.13,v?450:900);tone(t,v?140:210,shot?.22:.13,.17,'sine',55)}else if(kind==='net'){noise(t,v?.65:.38,.13,v?800:1600);noise(t+.1,v?.46:.25,.07,2400)}else if(kind==='save'){noise(t,v?.24:.13,.18,v?500:1100);tone(t,v?180:260,.17,.09,'sine',90)}else if(kind==='select'){tone(t,v?740:880,.14,.12,v?'triangle':'sine',v?950:1100)}else {tone(t,v?440:520,.18,.11,'sine',v?550:660);tone(t+.12,v?660:780,.25,.1,'triangle',v?900:1040);if(v)tone(t+.26,1100,.3,.06)}}


// --- 音声素材（fetch して AudioBuffer にする） ---
const assetUrl=name=>new URL('../assets/audio/'+name+'.mp3',import.meta.url).href;
// 場面の曲は別ドメイン（Blob）から読む。元の9曲と効果音はゲームと同じ場所。
const musicUrl=key=>/^bgm\d/.test(key)?assetUrl(key):`${BGM.base}/bgm/${key}.mp3`;
const sampleUrl=name=>!name.startsWith('sfx/')?assetUrl(name):BGM.base?`${BGM.base}/${name}.mp3`:null;
function fetchSample(name){
 if(!BGM.base||!REPLACE[name])return fetchData(name,sampleUrl(name));
 return fetchData(name,sampleUrl(REPLACE[name])).catch(()=>fetchData(name));
}
async function fetchData(name,url=assetUrl(name)){const r=await fetch(url);if(!r.ok)throw new Error(`HTTP ${r.status} ${name}`);return r.arrayBuffer();}
// 古い webkit は callback 形式だけ。新しい形式の Promise も受ける。
function decode(c,data){return new Promise((ok,no)=>{const fail=e=>no(e||new Error('decode 失敗'));c.decodeAudioData(data,ok,fail)?.then?.(ok,fail);});}
const samples=new Map();
export function loadSample(name){
 if(!ctx?.decodeAudioData||typeof fetch!=='function'||!sampleUrl(name))return null;
 let entry=samples.get(name);
 if(!entry){entry={};samples.set(name,entry);entry.promise=fetchSample(name).then(d=>decode(ctx,d)).then(b=>entry.buffer=b).catch(e=>{samples.delete(name);note('読込 '+name,e);throw e;});}
 return entry.promise;
}
const playing=new Set();
// done は鳴り終わったか、鳴らせなかったときに1回呼ぶ。
export function playSample(name,fallback,volume=1,done){
 let stopped=false,finished=false,source=null;const asked=Date.now();
 const end=()=>{playing.delete(stop);if(!finished){finished=true;done?.();}};
 const stop=()=>{stopped=true;try{source?.stop();}catch{}end();};
 const fail=()=>{if(!stopped&&liveContext())try{fallback?.();}catch{}end();};
 const start=buffer=>{
  if(stopped||Date.now()-asked>LATE_MS||!liveContext())return end();
  try{source=ctx.createBufferSource();source.buffer=buffer;const s=source;let out=null;
   if(volume!==1){out=ctx.createGain();out.gain.value=volume;out.connect(sampleGain);}
   s.connect(out??sampleGain);s.onended=()=>{s.disconnect();out?.disconnect();end();};playing.add(stop);s.start(0);}catch(e){note('再生 '+name,e);fail();}
 };
 const ready=samples.get(name)?.buffer;
 if(ready)start(ready);else{const loading=loadSample(name);if(loading)loading.then(start,fail);else fail();}
 return stop;
}
// すぐ鳴らせないと意味のない音（蹴り・ボタン）。読み込み前は待たずに代わりの音。
function playReady(name,fallback,volume){
 if(samples.get(name)?.buffer)return playSample(name,fallback,volume);
 loadSample(name)?.catch(()=>{});fallback?.();
}
// 試合終了の拍手と勝利・優勝のジングル（Blob の素材だけ。無ければ何もしない）。
let fanfare=null;
function stopFanfare(){
 const f=fanfare;if(!f)return;fanfare=null;clearTimeout(f.timer);f.stop?.();if(f.muted)setMusicMuted('fanfare',false);
}
function stopSamples(){dropAfterPost();stopFanfare();for(const stop of [...playing])stop();}
function playSequence(list,delay){
 stopFanfare();
 if(!BGM.base||!list.length||!effectsEnabled()||!liveContext())return false;
 const f=fanfare={timer:0,stop:null,muted:false};
 const next=i=>{
  if(fanfare!==f)return;
  if(i>=list.length){stopFanfare();return;}
  const [name,volume]=list[i];
  if(name!=='sfx/applause'){f.muted=true;setMusicMuted('fanfare',true);}
  f.stop=playSample(name,null,volume,()=>next(i+1));
 };
 f.timer=setTimeout(()=>next(0),delay);return true;
}
const WHISTLE_MS=1800;
// 終了の笛 → 拍手 → ジングル。cheerLater = このあと優勝の歓声が出る（拍手もジングルも歓声のあとに回す）。
export function playMatchEnd({win=false,official=false,champion=false,cheerLater=false}={}){
 if(cheerLater)return false;
 const list=[['sfx/applause',applauseMix]];
 if(win&&official)list.push([champion?'sfx/champion':'sfx/win',.8]);
 return playSequence(list,WHISTLE_MS);
}
export function playChampionJingle(){return playSequence([['sfx/champion',.8]],0);}

// --- BGM（展開した音は大きいので、持つのは今の1曲だけ。切り替えの間だけ前後の2曲） ---
// bgm=いまの曲、pending=読み込み中の次の曲、fading=下げている途中の前の曲。
const positions=new Map(); // 曲ごとの続きの位置（場面の曲だけ）
// ふだんプール: いまの曲の番号と、その曲が鳴った秒数（裏に回っている間・他の場面の間は数えない）。
export const ROTATE={after:180,lead:30,decode:6};
const pools=Object.fromEntries(Object.entries(POOL_START).map(([name,index])=>[name,{index,played:0}]));
const trackOf=name=>pools[name]?POOL[pools[name].index]:TRACKS[name];
let turn=null; // 次の曲への切り替えの予定（鳴っているプールの曲があるときだけ）
let scene=null,selected=null,oldIndex=-1,bgm=newTrack(null),pending=null,fading=null;
// 試合画面では BGM を鳴らさない。戻るのは場面の反映（SETTLE_MS）を待ってから。
const mutes=new Set(),listeners=new Set();let muted=false,fadeIn=false,unmute=null;
export function setMusicMuted(key,on){
 if(on)mutes.add(key);else mutes.delete(key);
 clearTimeout(unmute);
 if(mutes.size){muted=true;syncMusic();}
 else unmute=setTimeout(()=>{muted=false;fadeIn=true;if(bgm.key!==selected&&!bgm.source)bgm=newTrack(null);syncMusic();},SETTLE_MS+50);
}
// 場内の音（crowdSound.js）が、context の回復・作り直し・表示の切替に合わせるための窓口。
export function onAudioSync(fn){listeners.add(fn);}
export function audioBus(){return ctx&&unlocked&&ctx.state!=='closed'&&!globalThis.document?.hidden?ctx:null;}
function fadeOutMusic(){
 const s=bgm.source;if(!s)return;
 if(ctx.state!=='running'){stopMusic();return;}
 endFade();
 const g=bgm.gain,t=ctx.currentTime;bgm.source=null;keep(t+FADE_S,s);
 fading={source:s,gain:g};
 s.onended=()=>{release(s,g);if(fading?.source===s){fading=null;syncMusic();}};
 g.gain.setValueAtTime(1,t);g.gain.linearRampToValueAtTime(0,t+FADE_S);s.stop(t+FADE_S);
}
// 前の組に戻ったら続きから。
function keep(at,source){
 disarm();
 if(bgm.pool){pools[bgm.pool].played+=Math.max(0,at-bgm.from);bgm.from=at;}
 bgm.offset=(at-bgm.startedAt)%(source.buffer.duration||1)||0;
 if(BGM.base)positions.set(bgm.key,bgm.offset);
}
function newTrack(key){return {key,pool:null,from:0,turnAt:0,buffer:null,source:null,gain:null,startedAt:0,offset:BGM.base?positions.get(key)??0:0,loading:false,since:0,failedAt:0};}
function compact(b){
 if(!b.getChannelData)return b;
 const step=Math.max(1,Math.floor(b.sampleRate/BGM_RATE));if(step===1&&b.numberOfChannels===1)return b;
 const length=Math.floor(b.length/step),out=ctx.createBuffer(1,length,b.sampleRate/step),to=out.getChannelData(0),n=b.numberOfChannels;
 for(let c=0;c<n;c++){const from=b.getChannelData(c);for(let i=0;i<length;i++){let v=0;for(let j=0;j<step;j++)v+=from[i*step+j];to[i]+=v/(step*n);}}
 return out;
}
async function decodeMusic(data){
 const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 // 低い周波数の context で展開すると、一時的なメモリも半分で済む。使えなければ通常の context で。
 if(Offline)try{return compact(await decode(new Offline(1,1,BGM_RATE),data.slice(0)));}catch{}
 return compact(await decode(ctx,data));
}
async function loadMusic(track){
 track.loading=true;track.since=Date.now();
 try{
  if(!ctx.decodeAudioData||typeof fetch!=='function')throw new Error('このブラウザーは非対応');
  const data=await fetchData(track.key,musicUrl(track.key));
  if(track!==pending)return;
  const buffer=await decodeMusic(data);
  if(track!==pending)return;
  track.buffer=buffer;track.failedAt=0;
 }catch(e){track.failedAt=Date.now();note('BGM読込',e);}
 finally{track.loading=false;}
 if(track===pending&&track.buffer)syncMusic();
}
// 曲は場面の組が変わるときだけ替える。同じ組の中の移動では続ける。
// 土台の URL が空の間は今まで通り:「試合」と「それ以外」の2組で、9曲から選ぶ。
let group=null;
export function setMusicScene(next){
 next=next?(BGM.base?(next in TRACKS||next in POOL_START?next:'title'):next==='match'?'match':'menu'):null;
 if(scene===next)return;
 scene=next;
 if(!next){stopMusic();return;}
 if(BGM.base){group=next;selected=trackOf(next);}
 else if(group!==next){group=next;let index=Math.floor(Math.random()*(oldIndex<0?9:8));if(oldIndex>=0&&index>=oldIndex)index++;oldIndex=index;selected='bgm'+String(index+1).padStart(2,'0');}
 wake();syncMusic();
}
// 画面を移ると、古い指定が消えてから新しい指定が入る（部品の入れ替えでは描画をまたぐ）。
// すぐ反映すると「曲なし」が一瞬はさまって BGM が途切れるので、落ち着くまで待つ。
// priority が大きい指定（VS紹介など）を優先し、同じなら後から入れたもの。
const owners=new Map(),SETTLE_MS=250;let settle=null;
function updateOwners(){clearTimeout(settle);settle=setTimeout(()=>{let best=null;for(const o of owners.values())if(!best||o.priority>=best.priority)best=o;setMusicScene(best?.next??null);},SETTLE_MS);}
export function holdMusicScene(key,next,priority=0){
 if(next)owners.set(key,{next,priority});else owners.delete(key);updateOwners();
 return()=>{owners.delete(key);updateOwners();};
}
export function useMusicScene(next,priority=0){
 const id=useRef(null);if(!id.current)id.current={};
 useEffect(()=>holdMusicScene(id.current,next,priority),[next]);
}
function stopMusic(){
 disarm();endFade();
 const s=bgm.source;if(!s)return;
 bgm.source=null;keep(ctx.currentTime,s);
 try{s.stop();}catch{}release(s,bgm.gain);
}
function release(source,gain){try{source.disconnect();gain.disconnect();}catch{}}
function endFade(){
 const f=fading;if(!f)return;
 fading=null;f.source.onended=null;try{f.source.stop();}catch{}release(f.source,f.gain);
}
function start(track,fade){
 const s=ctx.createBufferSource(),g=ctx.createGain(),t=ctx.currentTime;
 s.buffer=track.buffer;s.loop=true;s.connect(g);g.connect(musicGain);
 if(fade){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+FADE_S);}else g.gain.value=1;
 s.start(0,track.offset);track.startedAt=t-track.offset;track.source=s;track.gain=g;
 claim(track);
}
// いまの場面のプールの曲なら、鳴った時間を数え始めて、切り替えを予定する。
function claim(track){
 const name=pools[scene]&&POOL[pools[scene].index]===track.key?scene:null;
 if(track.pool===name&&(!name||turn?.track===track))return;
 disarm();
 const t=ctx.currentTime;
 if(track.pool)pools[track.pool].played+=Math.max(0,t-track.from);
 track.pool=name;track.from=t;
 if(!name)return;
 // 3分に届いたあとの、最初の曲の切れ目。
 const length=track.buffer.duration||1,first=track.startedAt+(Math.floor((t-track.startedAt)/length)+1)*length;
 const need=t+Math.max(0,ROTATE.after-pools[name].played);
 track.turnAt=first+Math.max(0,Math.ceil((need-first)/length))*length;
 turn={track,timer:0,data:null,buffer:null,loading:false,failed:false};rotationTick();
}
function disarm(){if(turn){clearTimeout(turn.timer);turn=null;}}
// 次の曲は、先に読み込むだけにして、展開は切り替えの直前にする（展開した2曲を持つ時間を短くする）。
export function rotationTick(){
 const r=turn;if(!r)return;
 clearTimeout(r.timer);
 const track=r.track,pool=pools[track.pool];
 if(bgm!==track||!track.source||!pool){turn=null;return;}
 const now=ctx.currentTime,length=track.buffer.duration||1,key=POOL[(pool.index+1)%POOL.length];
 let left=track.turnAt-now;
 // 読めなかったら、次の切れ目まで読み直さない。
 const skip=()=>{r.failed=false;do{track.turnAt+=length;left+=length;}while(left<=FADE_S);};
 if(left<-.5)skip(); // タイマーが遅れて切れ目を過ぎた
 if(left<=FADE_S){
  if(r.buffer&&!fading){
   pool.index=(pool.index+1)%POOL.length;pool.played=0;track.pool=null;turn=null;positions.delete(key);
   selected=key;const next=newTrack(key);next.buffer=r.buffer;crossfade(next);return;
  }
  skip(); // 読めていなければ今の曲を続け、次の切れ目でもう一度
 }
 if(left<=ROTATE.lead&&!r.failed&&!r.data&&!r.buffer&&!r.loading){
  r.loading=true;
  fetchData(key,musicUrl(key)).then(d=>{r.data=d;}).catch(e=>{r.failed=true;note('BGM読込',e);}).finally(()=>{r.loading=false;if(turn===r)rotationTick();});
 }
 if(left<=ROTATE.decode&&r.data&&!r.buffer&&!r.loading){
  r.loading=true;const data=r.data;r.data=null;
  decodeMusic(data).then(b=>{r.buffer=b;}).catch(e=>{r.failed=true;note('BGM読込',e);}).finally(()=>{r.loading=false;if(turn===r)rotationTick();});
 }
 const at=left>ROTATE.lead?ROTATE.lead:left>ROTATE.decode?ROTATE.decode:FADE_S;
 r.timer=setTimeout(rotationTick,Math.max(50,(left-at)*1000||500));
 r.timer?.unref?.();
}
// 前の曲を下げながら次の曲を上げる。下げ終えた source は止めて手放す。
function crossfade(next){
 const old=bgm.source,gain=bgm.gain,t=ctx.currentTime;if(old)keep(t+(ctx.state==='running'?FADE_S:0),old);bgm=next;next.offset=BGM.base?positions.get(next.key)??0:0;
 if(!old){start(bgm,fadeIn);fadeIn=false;return;}
 if(ctx.state!=='running'){try{old.stop();}catch{}release(old,gain);return start(bgm,false);}
 fading={source:old,gain};
 old.onended=()=>{release(old,gain);if(fading?.source===old){fading=null;syncMusic();}};
 gain.gain.setValueAtTime(1,t);gain.gain.linearRampToValueAtTime(0,t+FADE_S);old.stop(t+FADE_S);
 start(bgm,true);
}
// 鳴っていれば何もしない。context が止まっている間は音源も止まったままで、再開すると続きから鳴る。
function syncMusic(){
 for(const fn of listeners)try{fn();}catch(e){note('場内の音',e);}
 if(!scene||!bgmEnabled()||!unlocked||!ctx||ctx.state==='closed'||globalThis.document?.hidden){stopMusic();return;}
 try{
  if(muted||selected===null){pending=null;fadeOutMusic();return;}
  if(fading&&!bgm.source)return;
  if(bgm.key===selected){pending=null;if(bgm.source)claim(bgm);}
  // フェード中は次に進まない（終わってから切り替える。3曲以上は重ならない）。
  else if(!fading){
   disarm(); // 別の曲へ移る途中では、順送りしない
   // 通信が返らないままの読込は、あきらめて読み直す。
   if(pending?.key!==selected||pending.loading&&Date.now()-pending.since>LOAD_MS)pending=newTrack(selected);
   if(pending.buffer){const next=pending;pending=null;crossfade(next);return;}
   if(!pending.loading&&Date.now()-pending.failedAt>=RETRY_MS)loadMusic(pending);
  }
  // 次の曲の準備ができるまでは、前の曲を流し続ける。
  if(bgm.buffer&&!bgm.source){start(bgm,fadeIn);fadeIn=false;}
 }catch(e){note('BGM再生',e);}
}
// 設定の「音の診断」用。
export function audioDiagnostics(){
 const label=track=>track?.key?' '+track.key:'';
 const now=bgm.source?(ctx?.state==='running'?'再生中':'停止中'):pending?.loading?'読込中':pending?.failedAt?'読込失敗':'停止中';
 const next=bgm.source&&pending?`（次${label(pending)} ${pending.loading?'読込中':pending.failedAt?'読込失敗':'待ち'}）`:'';
 const music=!bgmEnabled()?'オフ':muted||selected===null?'試合中は停止':!scene?'曲なしの画面':!unlocked?'操作待ち':now+label(bgm.source?bgm:pending??bgm)+next;
 return {state:ctx?.state??'未作成',time:ctx?Math.round(ctx.currentTime??0):0,bgm:music,effects:effectsEnabled()?'オン':'オフ',...report};
}
