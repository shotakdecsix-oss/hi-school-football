import assert from 'node:assert/strict';
import {CROWD_SOUND_KEY,GOAL_SOUND_KEY,primeCrowdSound,playCrowdSound,playGoalSound} from '../../ui/crowdSound.js';
import {installAudio} from './audioMock.js';
import {BGM} from '../../ui/bgmScenes.js';
BGM.base=''; // ここは Blob が無いときの動き（同梱の音）を見る
const entries=new Map(),savedFetch=globalThis.fetch;globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};globalThis.document=new EventTarget();
const audio=installAudio();
assert.equal(playGoalSound(),undefined);const unbind=primeCrowdSound();document.dispatchEvent(new Event('touchend'));await audio.tick();
const stop=playGoalSound();assert.equal(typeof stop,'function');await audio.tick();assert.equal(audio.samples().at(-1),'goal');stop();assert.ok(audio.sources.at(-1).stopped);playCrowdSound();await audio.tick();assert.equal(audio.samples().at(-1),'cheer');
entries.set('hsf:ui:'+GOAL_SOUND_KEY,'false');entries.set('hsf:ui:'+CROWD_SOUND_KEY,'false');assert.equal(playGoalSound(),undefined);assert.equal(playCrowdSound(),undefined);unbind();globalThis.fetch=savedFetch;
console.log('OK ゴール・歓声の素材と設定');
