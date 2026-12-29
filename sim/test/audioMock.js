// 音の試験で使う最小の AudioContext・fetch。
export function installAudio({callbackOnly=false}={}){
 const env={contexts:[],sources:[],fetched:[],fail:false,resumeFails:false};
 const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=()=>({connect(){},disconnect(){},start(){},stop(){}});
 const buffer=(channels,length,rate)=>{const data=Array.from({length:channels},()=>new Float32Array(length));return {numberOfChannels:channels,length,sampleRate:rate,duration:length/rate,getChannelData:i=>data[i]}};
 class Context{
  constructor(){env.contexts.push(this);this.state='suspended';this.currentTime=0;this.sampleRate=44100;this.destination={}}
  set(state){this.state=state;this.onstatechange?.()}
  resume(){if(env.resumeFails)return Promise.reject(new Error('resume refused'));this.set('running');return Promise.resolve()}
  close(){this.state='closed';return Promise.resolve()}
  createGain(){const g={...node(),gain:param()};g.gain.ramps=[];g.gain.linearRampToValueAtTime=(v,t)=>g.gain.ramps.push([v,t]);return g}
  createOscillator(){const o={...node(),frequency:param()};env.sources.push(o);return o}
  createBiquadFilter(){return {...node(),frequency:param(),Q:param(),connect(to){this.next=to}}}
  createBuffer(c,n,r){return buffer(c,n,r)}
  createBufferSource(){const s={...node(),connect(to){this.to=to},start(w,offset){this.started=true;this.offset=offset;env.sources.push(this)},stop(at){if(at===undefined)this.stopped=true;else this.stopAt=at},end(){this.stopped=true;this.onended?.()}};return s}
  decodeAudioData(data,ok){const out={...(env.seconds?buffer(1,env.seconds*100,100):buffer(2,100,this.sampleRate)),name:data.name};if(callbackOnly){queueMicrotask(()=>ok(out));return undefined}return Promise.resolve(out)}
 }
 const named=name=>({name,slice(){return named(name)}});
 globalThis.AudioContext=Context;delete globalThis.OfflineAudioContext;
 globalThis.fetch=async url=>{const name=String(url).split('/').at(-1).replace('.mp3','');env.fetched.push(name);return env.fail?{ok:false,status:503}:{ok:true,arrayBuffer:async()=>named(name)}};
 env.tick=()=>new Promise(r=>setTimeout(r,0));
 env.playing=()=>env.sources.filter(s=>s.started&&!s.stopped&&s.loop);
 env.finishFades=()=>env.sources.filter(s=>s.stopAt!==undefined&&!s.stopped).forEach(s=>s.end());
 env.samples=()=>env.sources.filter(s=>s.started&&s.buffer?.name).map(s=>s.buffer.name);
 return env;
}
