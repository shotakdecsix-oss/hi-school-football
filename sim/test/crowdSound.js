import assert from 'node:assert/strict';
import {CROWD_SOUND_KEY,GOAL_SOUND_KEY,primeCrowdSound,playCrowdSound,playGoalSound} from '../../ui/crowdSound.js';
const entries=new Map(),sounds=[];globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};globalThis.document=new EventTarget();
globalThis.Audio=class{constructor(src){this.src=String(src);sounds.push(this)}play(){return Promise.resolve()}pause(){this.paused=true}};
globalThis.AudioContext=class{state='suspended';resume(){this.state='running';return Promise.resolve()}};
assert.equal(playGoalSound(),undefined);const unbind=primeCrowdSound();document.dispatchEvent(new Event('touchend'));
const stop=playGoalSound();assert.equal(typeof stop,'function');assert.match(sounds[0].src,/goal\.mp3$/);stop();assert.ok(sounds[0].paused);playCrowdSound();assert.match(sounds[1].src,/cheer\.mp3$/);
entries.set('hsf:ui:'+GOAL_SOUND_KEY,'false');entries.set('hsf:ui:'+CROWD_SOUND_KEY,'false');assert.equal(playGoalSound(),undefined);assert.equal(playCrowdSound(),undefined);unbind();
console.log('OK ゴール・歓声の素材と設定');
