import assert from 'node:assert/strict';
import {CROWD_SOUND_KEY,GOAL_SOUND_KEY,primeCrowdSound,playCrowdSound,playGoalSound} from '../../ui/crowdSound.js';

// Safari と同じく、操作前は suspended のままにする。
const entries=new Map(),calls={resume:0,goal:0,crowd:0};
globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};
globalThis.document=new EventTarget();
const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){}});
const node=()=>({connect(){},disconnect(){},start(){},stop(){}});
globalThis.AudioContext=class {
  state='suspended';sampleRate=100;currentTime=0;destination={};
  resume(){calls.resume++;this.state='running';return Promise.resolve();}
  createOscillator(){calls.goal++;return {...node(),frequency:param()};}
  createGain(){return {...node(),gain:param()};}
  createBiquadFilter(){return {...node(),frequency:param(),Q:param()};}
  createBuffer(_,length){return {getChannelData:()=>new Float32Array(length)};}
  createBufferSource(){calls.crowd++;return node();}
};
const pref=(key,value)=>localStorage.setItem('hsf:ui:'+key,JSON.stringify(value));
assert.equal(playGoalSound(),undefined);
const unbind=primeCrowdSound();
document.dispatchEvent(new Event('touchend'));
assert.equal(calls.resume,1);
assert.equal(typeof playGoalSound(),'function');
assert.equal(typeof playCrowdSound(),'function');
assert.deepEqual([calls.goal,calls.crowd],[1,1]);
pref(GOAL_SOUND_KEY,false);pref(CROWD_SOUND_KEY,false);
assert.equal(playGoalSound(),undefined);assert.equal(playCrowdSound(),undefined);
unbind();document.dispatchEvent(new Event('click'));assert.equal(calls.resume,1);
console.log('OK 音声の操作時解禁・ゴール音・歓声・設定オフ');
