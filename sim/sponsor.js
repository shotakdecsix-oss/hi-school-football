// スポンサー（B70-3・SHO 決定 2026-12-08）。年度替わりに打診が1社届く。受けると年額を予算へ一括で加える。万円単位。
// 1年契約（途中の打ち切りなし・見返りなし・同時1社）。公立と私立は同じ条件。格とカップの勝数は前年度の結果。
// 保存は任意項目 club.sponsor={year,tier,name,status} と archive.records['sponsor:年度']（版は変えない）。遡っては払わない。
import {cloneState} from './cold.js';
import {hash4,hashStr} from '../engine/core/rng.js';
import {SPONSORS} from '../data/sponsors.js';
import {calendar} from './clock.js';
import {standingOf} from './standing.js';
import {addGenerationNotice} from './generation.js';

export const SPONSOR={amount:[24,48,72],midStanding:30,midWins:3,bigStanding:70};
export const SPONSOR_TIERS=['小','中','大'];
const STATUS=['offer','accepted','declined'];

export const sponsorTierOf=(standing,wins)=>standing>=SPONSOR.bigStanding?2:standing>=SPONSOR.midStanding||wins>=SPONSOR.midWins?1:0;
export const sponsorName=({tier,name})=>SPONSORS[tier][name];
// 今年度の打診（前の年度のものは無効）。
export const sponsorOf=state=>{
  const s=state.club.sponsor;
  return s&&s.year===calendar(state.clock.day).season?s:null;
};
// 年度替わりに呼ぶ（state を直接書く）。season＝新しい年度、wins＝前年度のカップの勝数。格は更新済みのもの。
export function offerSponsor(state,season,wins) {
  if(!state.club.finance||state.club.sponsor?.year===season)return;
  const tier=sponsorTierOf(standingOf(state),wins);
  const name=hash4(state.meta.seed,hashStr('sponsor'),season,tier)%SPONSORS[tier].length;
  state.club.sponsor={year:season,tier,name,status:'offer'};
  addGenerationNotice(state,'sponsor',{year:season,tier,name},false);
}
export function answerSponsor(state,accept) {
  const offer=sponsorOf(state);
  if(!offer||offer.status!=='offer'||!state.club.finance)throw new Error('返事をする打診がありません');
  const next=cloneState(state);
  next.club.sponsor.status=accept?'accepted':'declined';
  if(accept){
    const amount=SPONSOR.amount[offer.tier];
    next.club.finance.budget+=amount;
    next.archive.records[`sponsor:${offer.year}`]={year:offer.year,tier:offer.tier,name:offer.name,amount};
  }
  return next;
}
const validOffer=p=>!!p&&Number.isSafeInteger(p.year)&&p.year>=2026&&Number.isInteger(p.tier)&&p.tier>=0&&p.tier<SPONSORS.length&&
  Number.isInteger(p.name)&&p.name>=0&&p.name<SPONSORS[p.tier].length;
export const validSponsor=s=>s===undefined||validOffer(s)&&STATUS.includes(s.status);
export const validSponsorNotice=item=>item?.need===false&&validOffer(item.params);
