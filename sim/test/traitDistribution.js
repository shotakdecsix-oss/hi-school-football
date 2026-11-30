// B案の分布測定。実エンジンの試合/怪我/能力成長を代替した値ではない。
// 全員が所定の週予定に参加し、週1試合の出場分を与える固定人員の条件で発現を測る。
import {newGame} from '../state.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {baseSetup} from '../friendly.js';
import {calendar,dayFromDate} from '../clock.js';
import {recordTraitTraining,recordTraitMatch,reviewTraitMonth,NEGATIVE_TRAITS,validTraits} from '../traits.js';
const seeds=Number(process.argv[2]||30),week=['basic','pass','rest','defense','tactics','scrimmage','rest'];
for(const level of ['weak','standard','strong']){
  const counts=[0,0,0,0],yearly=[0,0,0],acquired=[0,0,0];let negative=0,total=0,max=0;
  for(let seed=1;seed<=seeds;seed++){
    const s=newGame(seed,{pref:'kanagawa',schoolKind:'public',level}),players=ownPlayers(s),selection=baseSetup(s).selection;
    const bench=selection.slice(11).filter(id=>primaryPosition(s.persons[id])!=='GK').slice(0,5);
    for(const p of players){counts[p.play.traits.length]++;negative+=p.play.traits.filter(t=>NEGATIVE_TRAITS.includes(t)).length;total+=p.play.traits.length;}
    let monthStart=0;const who=[new Set(),new Set(),new Set()];
    for(let day=0;day<dayFromDate(2029,4,1);day++){
      const c=calendar(day),next=calendar(day+1),year=Math.min(2,c.season-2026);
      if(c.weekday===0){
        for(let i=0;i<11;i++)recordTraitMatch(s.persons[selection[i]],`m${day}`,(i>=6?60:90)*1200,day);
        for(const id of bench)recordTraitMatch(s.persons[id],`m${day}`,30*1200,day);
      }else{
        const menu=week[(c.weekday+6)%7];for(const p of players)recordTraitTraining(p,[{menu},{menu}],day);
      }
      s.clock.day=day+1;
      if(c.month!==next.month){
        const gains=reviewTraitMonth(s,monthStart,day+1);for(const e of gains)who[year].add(e.id);acquired[year]+=gains.length;monthStart=day+1;
      }
    }
    for(let i=0;i<3;i++)yearly[i]+=who[i].size;
    for(const p of players){if(!validTraits(p.play.traits))throw Error('重複・排他・上限違反');max=Math.max(max,p.play.traits.length);}
  }
  console.log(JSON.stringify({level,seeds,players:seeds*36,initial:counts,initialNegativePercent:+(negative/total*100).toFixed(1),
    yearlyPlayerPercent:yearly.map(n=>+(n/(seeds*36)*100).toFixed(1)),yearlyAcquisitions:acquired,maxTraits:max}));
}
