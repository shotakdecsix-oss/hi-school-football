// B219: 引退後の山場の表示部品。中身は ui/autumnInfo.js。
import {html} from './vendor/preact-htm.js';
import {autumnInfo,leagueRace,ownAutumnResult} from './autumnInfo.js';

function Goals({info}) {
  const {league,rookie}=info;
  return html`<ul class="autumn-goals">
    ${rookie?html`<li><b>${rookie.name}</b><span>${rookie.next?`${rookie.next.month}/${rookie.next.date} `:''}${rookie.word}</span>${rookie.goal?html`<em>${rookie.goal}</em>`:null}</li>`:null}
    ${league?html`<li><b>${league.name}</b><span>${league.rank}位 ${league.word}${league.done?'':` · 残り${league.left}試合`}</span>${league.gap?html`<em>${league.gap}</em>`:null}${league.stake?html`<strong class="autumn-stake">${league.stake}</strong>`:null}</li>`:null}
  </ul>`;
}
// ホーム用
export function AutumnCard({state}) {
  const info=autumnInfo(state);
  if(!info||(!info.league&&!info.rookie))return null;
  return html`<section class=${`autumn-card${info.league?.stake?' crunch':''}`} aria-label="後半の目標">
    <h3>${info.retired?'新チームの目標':'大詰め'}</h3><${Goals} info=${info}/></section>`;
}
// 引退の日の一覧の末尾に出す、後半の始まりの告知
export function AutumnKickoff({state}) {
  const info=autumnInfo(state);
  if(!info?.retired||(!info.league&&!info.rookie))return null;
  return html`<section class="autumn-card autumn-kickoff" aria-label="新チーム始動"><h3>新チーム始動 — ここからが後半の山場</h3><${Goals} info=${info}/></section>`;
}
// 試合準備の見出し用
export function StakeChip({state,fixture}) {
  const comp=state.comps[fixture?.comp];
  if(comp?.code!=='league'||fixture.res)return null;
  const stake=leagueRace(state,comp)?.stake;
  return stake?html`<strong class="autumn-stake">${stake}</strong>`:null;
}
export function CompEndOwn({state,comp}) {
  const r=ownAutumnResult(state,comp);
  return r?html`<p class=${`autumn-verdict ${r.tone}`}>${r.text}</p>`:null;
}
// 年度末の「県リーグの昇降格」の見出し
export function LeagueVerdict({params}) {
  const word={up:`昇格！ ${params.to}へ`,down:`降格… ${params.to}へ`,stay:`${params.to}に残留`}[params.move];
  return html`<p class=${`autumn-verdict big ${params.move}`}>${word}</p>`;
}
