import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {createSeason,previewLineups,nextOwnMatch,prepareOfficial} from '../competitions.js';
import {dayFromDate} from '../clock.js';
import {ownPlayers,roleScore,primaryPosition} from '../players.js';
import {annualGrowth} from '../playerPresentation.js';
import {coachAction} from '../clubActivities.js';
import {setTeamFocus,setPlayerFocus,focusKeys} from '../trainingFocus.js';
import {baseSetup,slotPositions} from '../friendly.js';
import {recordTrainingMatch,POSITION_TICKS_PER_LEVEL} from '../training.js';
import {serialize,deserialize,unpack} from '../save.js';

const legacy=JSON.parse(await readFile(new URL('../fixtures/v14.json',import.meta.url),'utf8'));
const migrated=unpack(legacy);
assert.equal(migrated.meta.schemaVersion,SCHEMA_VERSION);
assert.deepEqual(migrated.persons,legacy.world.persons);

const weak=newGame(4),strong=newGame(4,{pref:'kanagawa',schoolKind:'private',level:'strong',schoolName:'川崎帆風'});
assert.equal(strong.schools[strong.ownSchool].name,'川崎帆風高校');
assert.equal(strong.schools[strong.ownSchool].kind,'private');
const total=s=>ownPlayers(s).reduce((sum,p)=>sum+roleScore(p),0);
assert.ok(total(strong)>total(weak));
assert.deepEqual(deserialize(serialize(strong)),strong);

const world=createSeason(strong),fixture=nextOwnMatch(world),setup=baseSetup(world);
const preview=previewLineups(world,fixture,setup);
const vacant={...setup,selection:setup.selection.map((id,i)=>i===0?null:id)};
assert.equal(previewLineups(world,fixture,vacant),null);
assert.deepEqual(previewLineups(world,fixture,{...setup,selection:setup.selection.slice(0,11)}),preview);
const matchDay=structuredClone(world);matchDay.clock.day=fixture.day;
const session=prepareOfficial(matchDay,setup,fixture.id);
assert.deepEqual(preview.own,session.input.teams[0].players.map(p=>p.ab));
assert.deepEqual(preview.other,session.input.teams[1].players.map(p=>p.ab));

const position=slotPositions(setup.formation)[1];
const replaced=matchDay.persons[setup.selection[1]],incoming=matchDay.persons[setup.selection[11]];
for(const p of [replaced,incoming]){
  p.play.pos[position]=6;
  p.play.positionExperience={[position]:POSITION_TICKS_PER_LEVEL-25*1200};
}
const before=replaced.play.ab.slice(),mainPosition=primaryPosition(replaced);
recordTrainingMatch(matchDay,{input:session.input,events:[[30*1200,10,0,1,0,1]]});
assert.equal(replaced.play.pos[position],7);
assert.equal(incoming.play.pos[position],7);
assert.equal(primaryPosition(replaced),mainPosition);
assert.deepEqual(replaced.play.ab,before);
assert.equal(replaced.play.positionExperience[position],5*1200);
assert.equal(incoming.play.positionExperience[position],(2*fixture.rules.half-55)*1200);

const player=ownPlayers(world)[0];
const grade=coachAction(world,'instruction',player.id,0);
assert.deepEqual(grade.persons[player.id].play.interactions,[{day:0,kind:'instruction',said:'今日も練習を頑張ります。',ability:0}]);
assert.deepEqual(deserialize(serialize(grade)),grade);

const all=setTeamFocus(world,'strength');
assert.ok(ownPlayers(all).every(p=>p.play.focus==='strength'&&focusKeys(p.play.focus,p).length===3));
assert.notDeepEqual(focusKeys('strength',all.persons[player.id]),focusKeys('weakness',all.persons[player.id]));
const individual=setPlayerFocus(all,player.id,'ability:PAS');
assert.deepEqual(focusKeys(individual.persons[player.id].play.focus),['PAS']);
assert.equal(ownPlayers(individual)[1].play.focus,'strength');

const cutoff=dayFromDate(2027,4,1);
const growth={clock:{day:dayFromDate(2028,4,1)},inbox:[
  {kind:'growth',day:cutoff,params:{changes:[[player.id,0,50,54]]}},
  {kind:'growth',day:cutoff+1,params:{changes:[[player.id,0,54,56],[player.id,1,60,63]]}},
  {kind:'growth',day:cutoff+7,params:{changes:[[player.id,0,56,59]]}}
]};
assert.deepEqual(annualGrowth(growth).get(player.id).slice(0,3),[5,3,0]);
console.log('OK 自校設定・スタメン比較の試合入力一致・交代前後の位置経験・会話記録・一括重点と個別変更・1年間の成長・v14移行');
