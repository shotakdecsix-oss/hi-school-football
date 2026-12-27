import assert from 'node:assert/strict';
import {setMusicScene,primeEffects,BGM_KEY} from '../../ui/sound.js?music-test';
const entries=new Map(),doc=new EventTarget(),windowEvents=new EventTarget();doc.hidden=false;globalThis.document=doc;
globalThis.addEventListener=(...args)=>windowEvents.addEventListener(...args);
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
let starts=0,disconnects=0,frequencies=[];
const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}});
function node(){let v=0;return {gain:param(),frequency:{...param(),get value(){return v},set value(n){v=n;frequencies.push(n)}},Q:param(),connect(){},disconnect(){disconnects++},start(){starts++},stop(){}};}
globalThis.AudioContext=class{state='suspended';sampleRate=1000;currentTime=0;destination={};resume(){this.state='running';return Promise.resolve()}createGain(){return node()}createOscillator(){return node()}createWaveShaper(){return node()}createBiquadFilter(){return node()}createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}createBufferSource(){return node()}};
primeEffects();setMusicScene('home');assert.equal(starts,0);doc.dispatchEvent(new Event('touchend'));await Promise.resolve();assert.ok(starts>0);assert.ok(frequencies.includes(110));
frequencies=[];setMusicScene('match');assert.ok(frequencies.includes(82.41));const before=disconnects;doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.ok(disconnects>before);doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
setMusicScene(null);frequencies=[];setMusicScene('home');assert.ok(frequencies.includes(98));setMusicScene(null);frequencies=[];setMusicScene('home');assert.ok(frequencies.includes(123.47));setMusicScene(null);frequencies=[];setMusicScene('match');assert.ok(frequencies.includes(110));
localStorage.setItem('hsf:ui:'+BGM_KEY,'false');const beforeOff=disconnects;const changed=new Event('hsf:preference');changed.detail=BGM_KEY;windowEvents.dispatchEvent(changed);assert.ok(disconnects>beforeOff);const n=starts;setMusicScene('match');assert.equal(starts,n);setMusicScene(null);
console.log('OK BGM 操作時解禁・曲順・裏で停止・設定オフ');
