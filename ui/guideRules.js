// 案内役の女子マネージャー（高校モードだけ。固定の1人で、雇う女子マネージャーの人数・費用・効果には数えない）。
// 出す条件とセリフ（ここは画面を持たない部分。表示は ui/guide.js）。保存データは変えず、既読は端末の localStorage に置く。
export const GUIDE_NAME='みお'; // 名前はここだけで変える
export const LEVEL_KEY='guide.level',SEEN_KEY='hsf:ui:guide.seen';
export const LEVELS=[['normal','ふつう'],['low','控えめ（初回だけ）'],['off','出さない']];
export const validLevel=v=>LEVELS.some(([id])=>id===v);
export const FACES=['normal','smile','surprise','worry','cheer'];

// 初回の3歩。page を開くと次の歩へ進む
export const TOUR=[
  {face:'smile',page:'選手',text:`はじめまして、マネージャーの${GUIDE_NAME}です。まずは部員の顔ぶれを見ましょう！`},
  {face:'normal',page:'戦術',text:'次は先発の確認です。戦術の画面で保存先を確認して保存してください。'},
  {face:'cheer',page:null,text:'準備OKです！右上の「1日進める」で練習を始めましょう。'},
];
// ホームの「今日やること」1件分の一言
export const TIPS={
  visit:{face:'smile',text:'卒業した先輩が来ています！話を聞いてみませんか？'},
  big:{face:'surprise',text:'監督、部員に変化の兆しがあります！どう関わるか決めてあげてください。'},
  succession:{face:'worry',text:'引き継ぎがまだ決まっていません。次の主将と背番号を確認しましょう。'},
  setup:{face:'normal',text:'今季の戦術がまだ保存されていません。先発を確認して保存しましょう。'},
  trainingSeason:{face:'cheer',text:'鍛錬期の重点を決めましょう！練習画面で選べます。'},
  goal:{face:'cheer',text:'今年の目標を決めましょう！みんなの励みになりますよ。'},
  achieved:{face:'smile',text:'やりました、目標達成です！部の画面で確認しましょう。'},
  talk:{face:'worry',text:'部員が話したいことがあるみたいです。聞いてあげてください。'},
  birthday:{face:'smile',text:'今日は部員の誕生日です！声をかけてあげましょう。'},
};

const KEEP=8,memory=new Map(); // localStorage が使えないときは、開いている間だけ覚える
export const gameKey=state=>`${state.meta.createdAt??0}:${state.schools[state.ownSchool].name}`;
function readAll(storage) {
  try{const v=JSON.parse((storage??globalThis.localStorage).getItem(SEEN_KEY));if(v&&typeof v==='object'&&!Array.isArray(v))return v;}catch{}
  return {};
}
export function readRecord(key,storage) {
  const r=readAll(storage)[key]??memory.get(key);
  return {tour:r?.tour??null,said:Array.isArray(r?.said)?r.said:[],today:r?.today??null};
}
export function writeRecord(key,record,storage) {
  memory.set(key,record);
  try{
    const all=readAll(storage);delete all[key];all[key]=record;
    for(const old of Object.keys(all).slice(0,-KEEP))delete all[old];
    (storage??globalThis.localStorage).setItem(SEEN_KEY,JSON.stringify(all));
  }catch{}
}

// 新しく始めたときだけ呼ぶ（読み込んだセーブには初回の案内を出さない）
export const startTour=(record,day)=>({...record,tour:{step:0,day}});
// いまの歩（0〜2）。案内が無い・終わった・日が進んだら null
export function tourStep(record,day) {
  const t=record.tour;
  return t&&t.day===day&&t.step>=0&&t.step<TOUR.length?t.step:null;
}
// 案内を終えた日は、ほかの案内を重ねない
const closedDay=day=>({day,key:'tour',closed:true});
export function nextStep(record,day) {
  const step=tourStep(record,day);
  if(step===null)return record;
  return step+1<TOUR.length?{...record,tour:{step:step+1,day}}:{...record,tour:null,today:closedDay(day)};
}
export const skipTour=(record,day)=>({...record,tour:null,today:closedDay(day)});
export function visitPage(record,day,page) {
  const step=tourStep(record,day);
  return step!==null&&TOUR[step].page===page?nextStep(record,day):record;
}

// いま出す一言。candidates は「今日やること」を大事な順に {key,kind} で渡す。
// 同じ内容（key）は一度だけ、1ゲーム内日に最大1件。閉じるまでは同じ日のうちは出したままにする。
export function guideView(record,day,level,candidates=[]) {
  if(level==='off')return {view:null,record};
  const step=tourStep(record,day);
  if(step!==null)return {view:{type:'tour',step,...TOUR[step]},record};
  if(level!=='normal')return {view:null,record};
  const view=c=>c?{type:'tip',key:c.key,...TIPS[c.kind]}:null;
  if(record.today?.day===day)return {view:record.today.closed?null:view(candidates.find(c=>c.key===record.today.key)),record};
  const fresh=candidates.find(c=>!record.said.includes(c.key));
  if(!fresh)return {view:null,record};
  return {view:view(fresh),record:{...record,said:[...record.said,fresh.key].slice(-60),today:{day,key:fresh.key,closed:false}}};
}
export const closeTip=record=>record.today?{...record,today:{...record.today,closed:true}}:record;
