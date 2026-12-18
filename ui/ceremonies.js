import {html,useMemo,useState} from './vendor/preact-htm.js';
import {graduationNotice,retirementCeremony} from '../sim/ceremonies.js';
import {dateLabel} from '../sim/clock.js';
import {opponentId} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {destinationOf} from '../sim/careers.js';
import {careerLabel} from '../sim/generation.js';
import {primaryPosition} from '../sim/players.js';
import {competitionTitle} from './competitionTitle.js';
import {TrainingScene} from './trainingScene.js';
import {schoolKit} from '../data/kits.js';
import {Portrait} from './portrait.js';
import {LineIcon} from './lineIcon.js';

function matchLabel(state, match) {
  const comp = competitionTitle(state.comps[match.comp].name);
  return `${comp}・${schoolDisplayName(state,opponentId(state,match))}戦`;
}

export function RetirementCeremony({state,report,onAcknowledge,busy,readOnly}) {
  const [index,setIndex] = useState(0);
  const {lastMatch,cards} = useMemo(()=>retirementCeremony(state,report),[state,report]);
  const card = cards[index], done = ()=>onAcknowledge(report.id);
  return html`<section class="period-report coach-report soft-ui" aria-label="引退の日">
    <header><h2><${LineIcon} name="team"/> 引退の日</h2><small>${dateLabel(report.day)}${lastMatch?` · ${matchLabel(state,lastMatch)}`:''}</small></header>
    <div class="report-body">
      ${card?html`<article class="farewell-card soft-card">
        <${Portrait} player=${card.player} size=${72}/>
        <div><small>3年生 · ${primaryPosition(card.player)} · ${index+1} / ${cards.length}人</small>
          <h3>${card.player.name.join(' ')}</h3>
          <p>総合力 ${card.initial===null?'':`${card.from} ${(card.initial/10).toFixed(1)} → `}${(card.current/10).toFixed(1)}</p>
          <p>公式戦通算 ${card.apps}試合 · ${card.goals}得点</p>
          ${card.highlight?html`<p>思い出の試合 · ${matchLabel(state,card.highlight.match)}
            ${[card.highlight.goals?`${card.highlight.goals}得点`:'',card.highlight.isMom?'MOM':''].filter(Boolean).join('・')}</p>`:''}
          <blockquote>「${card.quote}」</blockquote>
        </div>
      </article>`:html`<p>3年生が引退しました。</p>`}
    </div>
    <footer class="actions">
      ${cards.length>1?html`<button disabled=${busy||index===0} onClick=${()=>setIndex(index-1)}>前の選手</button>`:null}
      ${index<cards.length-1?html`<button disabled=${busy} onClick=${()=>setIndex(index+1)}>次の選手</button>`:null}
      <button class="primary" disabled=${busy} onClick=${done}>${readOnly?'ニュースへ戻る':index<cards.length-1?'全員分を飛ばす':'確認して続ける'}</button>
    </footer>
  </section>`;
}

export function GraduationCeremony({state,onAnswer}) {
  const notice = graduationNotice(state), year = notice.params.year-1;
  return html`<h2 id="graduation-title" class="soft-ui"><${LineIcon} name="team"/> 卒業式</h2>
    <p>${dateLabel(state.clock.day-1)} · ${notice.params.graduates.length}人が卒業</p>
    <ul class="graduation-list soft-ui" aria-label="卒業生の進路">
      ${notice.params.graduates.map(id=>{
        const player = state.persons[id], role = careerLabel(player), destination = destinationOf(state,id,year);
        return html`<li key=${id}><${Portrait} player=${player} size=${35}/>
          <div><strong>${player.name.join(' ')}</strong><small>${role}${destination?` · ${destination}`:''}</small></div>
        </li>`;
      })}
    </ul>
    <details class="joining-ceremony"><summary>🌸 入部の日を見る</summary>
      <${TrainingScene} menu="basic" animated=${true} label="春のグラウンド" players=${notice.params.entrants.map(id=>state.persons[id])} kit=${schoolKit(state.schools[state.ownSchool],state.ownSchool)}/>
      <ol>${notice.params.entrants.map((id,i)=>{const p=state.persons[id];return html`<li style=${{'--entry':i}}><${Portrait} player=${p} size=${34}/><b>${p.name.join(' ')}</b><small>${primaryPosition(p)}</small></li>`;})}</ol></details>
    <p>翌年度へ進むと、在校生が進級し、新入生${notice.params.entrants.length}人が加わります。</p>
    <div class="actions"><button onClick=${()=>onAnswer(false)}>戻る</button>
      <button class="primary" onClick=${()=>onAnswer(true)}>卒業・入部して翌年度へ</button></div>`;
}
