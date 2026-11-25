import {PROMOTE_Q} from '../sim/leagueTiers.js';
import {PROFILES} from '../sim/seasonProfile.js';

// 枠は各組ごとではなく同じ段の合計。端数は同順位どうしを組間比較する。
export function leagueLines(comp) {
  const tiers=PROFILES.find(p=>p.id===comp?.profile)?.tiers, tier=comp?.tier;
  if(comp?.kind!=='league'||!tiers||!Number.isInteger(tier)||!tiers[tier]) return null;
  const blocks=tiers[tier].blocks, count=comp.table.length;
  function zone(total,fromTop) {
    if(!Number.isInteger(total)||total<=0||blocks<=0||count===0)return null;
    const fixed=Math.min(count,Math.floor(total/blocks)),extra=total%blocks;
    return {fixed,extra,boundary:fromTop?fixed:count-fixed,compare:extra?(fromTop?fixed+1:count-fixed):null};
  }
  return {up:tier>0?zone(PROMOTE_Q[tier-1]??2,true):null,
    down:tier<tiers.length-1?zone(PROMOTE_Q[tier]??2,false):null};
}
export function leagueZoneText(z,label) {
  if(!z)return '';
  const fixed=z.fixed?`各組${label==='昇格'?'上位':'下位'}${z.fixed}校`:'';
  const comparison=z.extra?`${z.compare}位を組間比較（${z.extra}枠）`:'';
  return `${label}: ${[fixed,comparison].filter(Boolean).join('・')}`;
}
