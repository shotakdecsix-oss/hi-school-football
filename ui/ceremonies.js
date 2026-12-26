import {NewTeamGoal} from './newTeamGoal.js';
import {html,useMemo,useState} from './vendor/preact-htm.js';
import {graduationNotice,retirementCeremony,graduationCards} from '../sim/ceremonies.js';
import {dateLabel} from '../sim/clock.js';
import {opponentId} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {destinationOf} from '../sim/careers.js';
import {careerLabel} from '../sim/generation.js';
import {primaryPosition} from '../sim/players.js';
import {competitionTitle} from './competitionTitle.js';
import {Portrait} from './portrait.js';
import {schoolPortraitKit} from './schoolPortraitKit.js';
import {LineIcon} from './lineIcon.js';
import {AutumnKickoff} from './autumn.js';
import {INTRO_LINES,INTRO_NEEDS} from '../data/introLines.js';
import {voiceOf} from './intro.js';

export function matchLabel(state, match) {
  const comp = competitionTitle(state.comps[match.comp].name);
  return `${comp}・${schoolDisplayName(state,opponentId(state,match))}戦`;
}

// 引退の日（B207）: 全員のカードを1画面に並べてスクロールで見る。
// 定期報告の下のボタンはホームでは隠れる（dashboard.css）ので、1枚ずつ送る形にはしない。
export function RetirementCeremony({state,report,onAcknowledge,onChange,busy,readOnly}) {
  const {lastMatch,cards} = useMemo(()=>retirementCeremony(state,report),[state,report]);
  return html`<section class="period-report coach-report soft-ui" aria-label="引退の日">
    <header><h2><${LineIcon} name="team"/> 引退の日</h2><small>${dateLabel(report.day)}${lastMatch?` · ${matchLabel(state,lastMatch)}`:''}${cards.length?` · 3年生${cards.length}人`:''}</small></header>
    <div class="report-body">
      ${cards.length?html`<div class="farewell-list">${cards.map(card=>html`<article key=${card.player.id} class="farewell-card soft-card">
        <${Portrait} player=${card.player} size=${56} kit=${schoolPortraitKit(state,card.player)}/>
        <div><small>3年生 · ${primaryPosition(card.player)}</small>
          <h3>${card.player.name.join(' ')}</h3>
          <p>総合力 ${card.initial===null?'':`${card.from} ${(card.initial/10).toFixed(1)} → `}${(card.current/10).toFixed(1)}</p>
          <p>公式戦通算 ${card.apps}試合 · ${card.goals}得点</p>
          ${card.highlight?html`<p>思い出の試合 · ${matchLabel(state,card.highlight.match)}
            ${[card.highlight.goals?`${card.highlight.goals}得点`:'',card.highlight.isMom?'MOM':''].filter(Boolean).join('・')}</p>`:''}
          <blockquote>「${card.quote}」</blockquote>
        </div>
      </article>`)}</div>`:html`<p>3年生が引退しました。</p>`}
      ${readOnly?null:html`<${AutumnKickoff} state=${state}/><${NewTeamGoal} state=${state} busy=${busy} onChange=${onChange}/>`}
    </div>
    <footer class="actions">
      <button class="primary" disabled=${busy} onClick=${()=>onAcknowledge(report.id)}>${readOnly?'ニュースへ戻る':'確認して続ける'}</button>
    </footer>
  </section>`;
}

// 入部のころの一言。1年生向けの行のうち、名指し（ポジション・背番号など）の無いものから、選手ごとに決まった1行。
function firstWords(player) {
  const rows=INTRO_LINES.hope[voiceOf(player)].mid.filter(([grade,text])=>grade===1&&!INTRO_NEEDS[text]);
  return rows.length?rows[[...player.id].reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,7)%rows.length][1]:null;
}
function GraduationCard({state,card,year}) {
  const player=card.player,destination=destinationOf(state,player.id,year),words=firstWords(player);
  return html`<article class="farewell-card soft-card graduation-card">
    <${Portrait} player=${player} size=${72} kit=${schoolPortraitKit(state,player)}/>
    <div><small>${primaryPosition(player)}${card.no===null?'':` · 背番号${card.no}`}${card.captain?' · 主将':''}</small>
      <h3>${player.name.join(' ')}</h3>
      ${card.entered||card.scouted?html`<p>${card.entered?`${card.entered}年度入部`:'入部'}${card.scouted?' · 監督が声をかけて入った':''}</p>`:''}
      ${words?html`<blockquote>入部のころ「${words}」</blockquote>`:''}
      <p>総合力 ${card.initial===null?'':`${card.from} ${(card.initial/10).toFixed(1)} → `}${(card.current/10).toFixed(1)}</p>
      <p>公式戦通算 ${card.apps}試合 · ${card.goals}得点</p>
      ${card.highlight?html`<p>思い出の試合 · ${matchLabel(state,card.highlight.match)}
        ${[card.highlight.goals?`${card.highlight.goals}得点`:'',card.highlight.isMom?'MOM':''].filter(Boolean).join('・')}</p>`:''}
      <p>進路 · ${careerLabel(player)}${destination?` · ${destination}`:''}</p>
    </div></article>`;
}

// 卒業式: 1人ずつ「3年間の1枚」を送り、最後に全員の進路をまとめて出す。「まとめて飛ばす」で最後の一覧へ。
export function GraduationCeremony({state,onAnswer}) {
  const notice = graduationNotice(state), year = notice.params.year-1;
  const cards = useMemo(()=>graduationCards(state,notice),[state,notice]), [at,setAt] = useState(0);
  const card = cards[at];
  return html`<h2 id="graduation-title" class="soft-ui"><${LineIcon} name="team"/> 卒業式</h2>
    <p>${dateLabel(state.clock.day-1)} · ${notice.params.graduates.length}人が卒業${card?` · ${at+1}人目`:''}</p>
    ${card?html`<div class="graduation-one soft-ui" key=${card.player.id}><${GraduationCard} state=${state} card=${card} year=${year}/></div>`:html`<ul class="graduation-list soft-ui" aria-label="卒業生の進路">
      ${notice.params.graduates.map(id=>{
        const player = state.persons[id], role = careerLabel(player), destination = destinationOf(state,id,year);
        return html`<li key=${id}><${Portrait} player=${player} size=${35} kit=${schoolPortraitKit(state,player)}/>
          <div><strong>${player.name.join(' ')}</strong><small>${role}${destination?` · ${destination}`:''}</small></div>
        </li>`;
      })}
    </ul>`}
    <p>${card?'':`翌年度へ進むと、在校生が進級し、新入生${notice.params.entrants.length}人が加わります。`}</p>
    <div class="actions"><button onClick=${()=>onAnswer(false)}>戻る</button>
      ${card?html`<button onClick=${()=>setAt(cards.length)}>まとめて飛ばす</button>
      <button class="primary" onClick=${()=>setAt(at+1)}>${at+1<cards.length?'次の1人':'全員の進路へ'}</button>`:html`<button class="primary" onClick=${()=>onAnswer(true)}>卒業・入部して翌年度へ</button>`}</div>`;
}
