// 通知の条件分岐を実部品で確認するための撮影テスト専用データ。
import {h, render} from './vendor/preact-htm.js';
import {newGame} from '../sim/state.js';
import {CampOpenPopup} from './campPopup.js';
import {BirthdayPopup} from './birthdayPopup.js';
import {BreakthroughPopup} from './breakthroughPopup.js';
import {CompEndPopup} from './compEndPopup.js';
import {ProNewsPopup} from './alumni.js';
import {SuccessionPopup} from './succession.js';
import {TalkPopup} from './talk.js';
import {ArcPopup} from './arc.js';

export function prepareFixtures() {
  const state=newGame(123456), players=Object.values(state.persons).filter(p=>p.school===state.ownSchool&&p.play);
  const [a,b]=players, id=a.id;
  state.comps.fixture={name:'県大会'};
  const noop=()=>{}, common={state,busy:false,onClose:noop,onPlan:noop,onAct:noop,onCaptain:noop,onInherit:noop,onChoose:noop,onLater:noop};
  const fixtures={
    spring:[CampOpenPopup,{report:{params:{period:'spring'}}}], summer:[CampOpenPopup,{report:{params:{period:'summer'}}}],
    birthday:[BirthdayPopup,{report:{params:{players:[id]}}}],
    growth:[BreakthroughPopup,{report:{params:{breakthroughs:[{id,trigger:'training'}],changes:[[id,0,100,110]]}},error:'保存できませんでした。'}],
    cup:[CompEndPopup,{report:{params:{comp:'fixture',champion:state.ownSchool,runnerUp:null}}}],
    alumni:[ProNewsPopup,{news:{rows:[{id,age:18,note:'gradpro',to:1}]}}],
    succession:[SuccessionPopup,{busy:true,error:'処理中です。'}],
    talk:[TalkPopup,{notice:{id:'fixture',kind:'talk',day:0,params:{player:id,topic:'positionCompetition',expires:3}},error:'保存できませんでした。'}],
    arc:[ArcPopup,{notice:{params:{}},result:{a,b,title:'先輩と後輩',ep:3,choiceLabel:'聞く',text:'話を聞いた。',final:true,ok:true,ending:'3話を良い形で終えた。'}}],
  };
  const mount=document.createElement('div');mount.dataset.themeFixture='';document.body.append(mount);
  return {names:Object.keys(fixtures),show(name){render(null,mount);const [Component,props]=fixtures[name];render(h(Component,{...common,...props}),mount);},
    close(){render(null,mount);mount.remove();}};
}
