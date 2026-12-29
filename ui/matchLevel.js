// 試合中の場内の音の段（SHO 2026-12-30）。大会の種類・回戦・会場から決めるだけで、試合・保存には関わらない。
import {standings} from '../sim/success/league.js';
import {ROUNDS} from '../sim/success/consts.js';

export const DEFAULT_LEVEL=3;
// bed = ざわめきの [ふだん, 最高潮, 得点直後]、goal = 得点の歓声の音量、layer = 重ねる歓声（0=無し）、
// reaction = セーブ・惜しいシュートの反応の倍率、applause = 試合終了の拍手。笛と蹴る音は全段で同じ。
export const LEVELS={
 1:{bed:[.03,.09,.2],goal:.55,layer:0,reaction:.3,applause:.3},     // 練習試合・合宿
 2:{bed:[.18,.36,.5],goal:1,layer:0,reaction:.7,applause:.6},       // 県リーグ・県大会の序盤
 3:{bed:[.3,.55,.7],goal:1.5,layer:0,reaction:1,applause:.8},       // 県の準決勝・決勝、Jの通常戦
 4:{bed:[.38,.67,.84],goal:1.4,layer:.45,reaction:1.15,applause:.9},// 全国大会、Jの優勝が決まる試合・カップ決勝、代表の親善
 5:{bed:[.45,.8,1],goal:1.5,layer:.7,reaction:1.3,applause:1},      // 全国の準決勝・決勝、代表の大会
};
// 高校の会場（sim/venue.js の id）。ざわめきと反応にかける倍率。会場の無いモードは 1。
export const VENUE_GAIN={yard:.8,dirt:.9,turf:1,turf2:1.05,pro:1.15};

// 高校。spectator = タイトルからの「世界最高峰の試合を観戦」。
export function hsCrowd(state,session,spectator=false){
 const mix=level=>({level,venue:session?.venue??null});
 if(spectator)return mix(4);
 const fixture=state?.matches?.[session?.id],comp=fixture&&state.comps[fixture.comp];
 if(!comp||session.practice||comp.code==='friendly')return mix(1);
 if(comp.kind!=='cup')return mix(2);
 const last=(comp.plan?.days?.length??fixture.round)-fixture.round<=1; // 準決勝・決勝
 if(comp.code==='national'||comp.code==='interhighNational')return mix(last?5:4);
 if(comp.code==='regional')return mix(3); // 地域大会（関東大会など）
 return mix(last?3:2);
}
// このリーグ戦で、どちらかのクラブの優勝が決まりうるか。
function titleMatch(state,names){
 const league=state?.league;if(!league?.results)return false;
 const table=standings(league,state.seed);
 return names.some(name=>{
  const own=table.find(t=>t.name===name);if(!own)return false;
  const rest=table.filter(t=>t!==own),best=games=>Math.max(...rest.map(t=>t.points+3*Math.max(0,games-t.played)));
  return own.points<=best(ROUNDS)&&own.points+3>best(ROUNDS-1);
 });
}
// Jリーグ（サクセス・Jリーグモード共通）。CUP_STAGES の 3 が決勝。
function clubLevel(state,prepared){
 if(prepared.cup)return prepared.cup.stage===3?4:3;
 return titleMatch(state,[state?.club?.name,prepared.opponent])?4:3;
}
export function proCrowd(state,prepared){return {level:clubLevel(state,prepared),venue:null};}
export function successCrowd(state,prepared){
 const level=prepared.camp||prepared.sub?1:prepared.ntCup?5:prepared.ntGame!==undefined?4:clubLevel(state,prepared);
 return {level,venue:null};
}
// 日本代表。game = sim/national/cycle.js の nextGame（friendly だけが親善）。
export function nationalCrowd(game){return {level:game?.label==='friendly'?4:5,venue:null};}
