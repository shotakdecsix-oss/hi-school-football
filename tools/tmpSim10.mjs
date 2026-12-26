const [level,seed]=process.argv.slice(2),R=process.cwd()+'/sim/';
const {newSeasonState}=await import(R+'session.js');
const {prepareOfficial,completeOfficial,dueMatch,eligibleFor,seasonCompetitions}=await import(R+'competitions.js');
const {advanceDay}=await import(R+'advance.js');
const {readReports}=await import(R+'test/reportHelpers.js');
const {baseSetup}=await import(R+'friendly.js');
const {MatchSession}=await import(R+'matchSession.js');
const {seasonEnded}=await import(R+'seasonReview.js');
const {startNextSeason}=await import(R+'seasonTransition.js');
const {ownPlayers}=await import(R+'players.js');
const {calendar}=await import(R+'clock.js');
let s=newSeasonState(+seed,{pref:'kanagawa',schoolKind:'public',level});
for(let y=1;y<=10;y++){
  const year=calendar(s.clock.day).season;
  const start=new Map(ownPlayers(s).map(p=>[p.id,p.play.ab.reduce((a,b)=>a+b,0)/p.play.ab.length]));
  let retired=null,games=0;
  while(!seasonEnded(s)){
    s=readReports(s);const m=dueMatch(s);
    if(m){const setup=baseSetup(s,eligibleFor(s,m));const o=prepareOfficial(s,{...setup,selection:setup.selection.filter(Boolean)},m.id),x=new MatchSession(o.input);x.advance(Infinity);s=completeOfficial(s,o,x.result());games++;}
    else {const r=advanceDay(s,{force:true});if(!r.advanced)throw new Error(r.reason);s=r.state;}
    if(!retired&&s.archive.retired?.[year]){const c=calendar(s.clock.day);retired=[c.month,c.date];}
  }
  const young=ownPlayers(s).filter(p=>p.grade<3&&p.status!=='graduate');
  const min=young.reduce((a,p)=>a+(p.play.season?.min??0),0)/young.length;
  const grow=young.reduce((a,p)=>a+(p.play.ab.reduce((x,v)=>x+v,0)/p.play.ab.length-(start.get(p.id)??0)),0)/young.length/10;
  const cup=seasonCompetitions(s).find(c=>c.code==='championship');
  console.log('ROW '+JSON.stringify({y,retired,games,min,grow,young:young.length,direct:cup.plan.entries?Object.values(cup.plan.entries).some(e=>e.ids.includes(s.ownSchool)):null,seeded:0}));
  if(y<10){s=readReports(s);for(const e of s.inbox)e.done=true;s=startNextSeason(s);}
}
