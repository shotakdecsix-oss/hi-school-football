// 性格の見える化（設計8 A案。2026-11-29 SHO決定）。既存の隠し値 `person.pers` から性格の言葉を1つと短い寸評を毎回導く。
// 保存項目は作らない・数値（練習・調子・試合）は変えない。乱数・日付に依存せず、同じ選手はいつも同じタイプになる。
// 「性格」と試合中に発動する気質の特性（data/traits.js）は別物で、連動しない。
import {playerMood} from './playerMood.js';
import {injured} from './injuries.js';

export const PERSONALITY={
  competitive:{name:'負けず嫌い'},careful:{name:'慎重'},jolly:{name:'お調子者'},
  diligent:{name:'努力家'},steady:{name:'マイペース'},leader:{name:'リーダー気質'}
};
const v=(p,k)=>p.pers?.[k]??50;
// 既存の値の組み合わせ。慎重（計画・疲れへの敏感さ）とお調子者（気分の動きやすさ）は専用の値が無いので、近いもので代用する:
//  慎重 = 学力（計画・準備を好む）＋負傷しやすさ（疲れ・変化に敏感）／お調子者 = 気持ちの不安定さ＋協調性（周りの反応に左右される）／マイペース = 安定性＋地元志向（環境の変化に動じにくい）
const SCORE={
  competitive:p=>v(p,'amb')+.5*v(p,'clutch'),careful:p=>v(p,'acad')+.5*v(p,'inj'),jolly:p=>100-v(p,'stab')+.5*v(p,'coop'),
  diligent:p=>v(p,'work')+.3*v(p,'acad'),steady:p=>v(p,'stab')+.5*v(p,'local'),leader:p=>v(p,'coop')+.5*v(p,'amb')
};
// 名簿 2160 人（60 試合ぶんの新規ゲーム）の平均・標準偏差で標準化し、各タイプが約 1/6 になるよう偏りを足した定数
const MEAN={competitive:74.7,careful:75.3,jolly:75.2,diligent:64.8,steady:74.7,leader:74.8};
const SD={competitive:13.1,careful:13.0,jolly:13.4,diligent:12.3,steady:13.4,leader:12.9};
const BIAS={competitive:.06,careful:.06,jolly:-.10,diligent:-.03,steady:-.12,leader:.13};
export const CLOSE_MARGIN=.2; // 1位と2位の差がこれ未満なら「僅差」（穏当な言い方にする）
export function personalityOf(player) {
  const z=Object.keys(SCORE).map(k=>[k,(SCORE[k](player)-MEAN[k])/SD[k]+BIAS[k]]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const [type,top]=z[0],[second,next]=z[1];
  return {type,name:PERSONALITY[type].name,close:top-next<CLOSE_MARGIN,second,secondName:PERSONALITY[second].name};
}
const BASE={
  competitive:'向上心が強く、出場機会や周りとの比較を気にする。',
  careful:'準備や計画を大事にし、疲れや変化にも気づきやすい。',
  jolly:'気分が乗ると力を出しやすく、周りの反応にも左右されやすい。',
  diligent:'地道に練習を重ねるタイプで、同じ取り組みを続けるほど伸びが見えやすい。',
  steady:'気持ちが安定していて、起用の浮き沈みがあっても自分のペースを保つ。',
  leader:'周りへの気配りがあり、後輩や戻ってきた仲間に声をかけられる。'
};
const CLOSE={
  competitive:'粘り強く、悔しさを力に変えるところがある。',careful:'慎重に物事を進めるところがある。',jolly:'場の空気で気持ちが動きやすいところがある。',
  diligent:'コツコツ取り組むところがある。',steady:'マイペースなところがある。',leader:'周りを気にかけるところがある。'
};
// 人物の画面: 性格の言葉と短い寸評（状況に依らない。僅差のときは2つの傾向を穏当に述べる）
export function personalityNote(player) {
  const p=personalityOf(player);
  return {...p,note:p.close?`${BASE[p.type]}${CLOSE[p.second]}`:BASE[p.type]};
}
// 気持ちの画面: 現在の状況（意欲・不満・離脱・奮起）に合わせた一言と、できる声かけの案内（説明のみ。効果は playerMood.js のまま）
export function moodNote(player,day) {
  const mood=playerMood(player,day),p=personalityOf(player),has=key=>mood.concerns.some(c=>c.key===key);
  const hurt=injured(player,day);
  let line,tip=null;
  if(hurt){
    line=({careful:'離脱中。状態の説明を聞いて、納得して回復に専念したい様子。',competitive:'離脱中で、早く戻りたい気持ちが強い。',
      jolly:'離脱中で、気分が沈みやすい時期。',diligent:'離脱中も、できる範囲の取り組みを探している。',steady:'離脱中でも落ち着いて回復に向き合っている。',
      leader:'離脱中も、チームの様子を気にかけている。'})[p.type];
    if(mood.dissatisfied)tip={kind:'listen',text:'「不満を聞く」で気持ちを聞く場面。'};
    return {type:p.type,name:p.name,line,tip};
  }
  if(has('playingTime')){
    line=({competitive:'出場機会が少なく、悔しさを抱えている。',careful:'出場機会が少ないことを気にして、理由を知りたがっている。',
      jolly:'出番が少なく、気持ちが落ちかけている。',diligent:'出番が少なくても練習は続けているが、気持ちは揺れている。',
      steady:'出番は少ないが、自分のペースは崩していない。',leader:'出番が少ない中でも、周りへの気配りは続けている。'})[p.type];
    tip=p.type==='competitive'?{kind:'challenge',text:'悔しさを力に変えたい場面。「奮起を促す」が合いそう。'}:
      p.type==='steady'?null:{kind:'listen',text:'「不満を聞く」で気持ちを聞く場面。'};
  }else if(has('workload')){
    line=({competitive:'疲れていても、休むことに不安を感じている。',careful:'疲れの変化に気づいて、負荷を気にしている。',
      jolly:'疲れで気分が乗らない。',diligent:'頑張りすぎて疲れをためている。',steady:'疲れを感じているが、落ち着いている。',leader:'疲れていても周りに気を遣っている。'})[p.type];
    tip={kind:'listen',text:'「不満を聞く」で疲れの具合を聞く場面。'};
  }else if(mood.driveDays){
    line='奮起中。気持ちが前を向いている。';
  }else if(mood.motivation>=70){
    line=({competitive:'意欲が高く、結果を求めている。',careful:'意欲は高く、手応えを確かめながら進めている。',jolly:'意欲が高く、調子に乗っている。',
      diligent:'意欲が高く、練習に打ち込んでいる。',steady:'意欲は高く、落ち着いて取り組んでいる。',leader:'意欲が高く、周りにも良い影響を与えている。'})[p.type];
  }else if(mood.motivation<=35){
    line=({competitive:'意欲が下がっている。結果が出ずに焦りがある。',careful:'意欲が下がっている。先の見通しが立たず不安そう。',jolly:'意欲が下がっている。気分の波が出ている。',
      diligent:'意欲が下がっているが、練習は休まず続けている。',steady:'意欲が下がっているが、表には出していない。',leader:'意欲が下がっているが、周りには気丈にふるまっている。'})[p.type];
    tip={kind:'meeting',text:'「励ます」で気持ちを持ち上げられる場面。'};
  }else line=({competitive:'ふつうの状態。次の出番を意識している。',careful:'ふつうの状態。いつもの準備を進めている。',jolly:'ふつうの状態。きっかけがあれば乗ってくる。',
      diligent:'ふつうの状態。いつもどおり取り組んでいる。',steady:'ふつうの状態。落ち着いている。',leader:'ふつうの状態。周りの様子を見ている。'})[p.type];
  return {type:p.type,name:p.name,line,tip};
}
