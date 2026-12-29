import {html,useEffect} from './vendor/preact-htm.js';
import {importantMatchCue} from './importantMatch.js';
import {competitionTitle} from './competitionTitle.js';
import {schoolKit} from '../data/kits.js';
import {isRetirementLoss,roundLabel,opponentId,isOwnMatch,winnerOf} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {emblemOf} from '../data/emblem.js';
import {Emblem} from './emblem.js';
import {onAccent} from './onAccent.js';
import {usePreference} from './preferences.js';
import {dateLabel} from '../sim/clock.js';
import {playCrowdSound} from './crowdSound.js';
import {playChampionJingle} from './sound.js';

// 試合終了直後の演出（公式戦のみ）。画面用の一時情報で、保存や試合入力には含めない。
// 準備画面で resultInfo を作って session.resultInfo に持たせ、MatchScreen が終了時に resultCue で種類を決める。
// 練習試合に出したいときは、準備画面の `session.resultInfo = …` を practice でも作るだけでよい（ここは練習かどうかを見ない）。
export const RESULT_ANIM_KEY = 'resultAnim';
export const RESULT_MS = 2800;

export function resultInfo(state, fixture, selection = []) {
  const comp = state.comps[fixture?.comp];
  if (!comp || comp.code === 'friendly') return null;
  const cue = importantMatchCue(state, fixture), seniors = selection.map(id => state.persons[id]).filter(p => p?.grade === 3).map(p => Array.isArray(p.name) ? p.name.join(' ') : String(p.name || '')).filter(Boolean);
  const ownAway = fixture.away === state.ownSchool;
  function retires([a,b], pk) {
    const res = ownAway ? {h:b,a,pk:pk && [pk[1],pk[0]]} : {h:a,a:b,pk};
    return isRetirementLoss(state, {...fixture,res});
  }
  const opp = ownAway ? fixture.home : fixture.away, own = state.schools[state.ownSchool];
  return {competition: competitionTitle(comp.name), stage: stageLabel(comp, fixture.round), next: comp.kind === 'cup' && fixture.round < comp.plan.days.length ? roundLabel(comp, fixture.round + 1) : '',
    names: [schoolDisplayName(state, state.ownSchool), opp ? schoolDisplayName(state, opp) : '相手'], emblem: own ? emblemOf(own, state.ownSchool) : null,
    oppColor: state.schools[opp] ? schoolKit(state.schools[opp], opp).main : '', ko: !!fixture.rules?.ko, final: !!cue && cue.reward.startsWith('優勝'), national:['national','interhighNational'].includes(comp.code), reward: cue?.reward || '', seniors, retires,
    color: schoolKit(state.schools[state.ownSchool], state.ownSchool).main};
}

// 回戦・節の呼び名。回戦の無い大会（回戦番号なし）は空。
function stageLabel(comp, round) {
  if (!round) return '';
  return comp.kind === 'cup' ? roundLabel(comp, round) : `第${round}節`;
}

// 週報の「今週の試合」: 期間内の自校の試合（from 以上 to 未満。集計 periodSummary と同じ範囲）。保存はせず、試合の記録から毎回作る。
export function weekMatches(state, from, to) {
  return Object.values(state.matches).filter(m => isOwnMatch(state, m) && m.res && m.day >= from && m.day < to)
    .sort((a, b) => a.day - b.day).map(m => {
      const comp = state.comps[m.comp], friendly = !comp || comp.code === 'friendly', winner = winnerOf(m);
      let progress = '';
      if (!friendly && comp.kind === 'cup' && winner) {
        const last = m.round >= comp.plan.days.length;
        if (winner !== state.ownSchool) progress = `${roundLabel(comp, m.round)}で敗退`;
        else progress = last ? (comp.champion === state.ownSchool ? '優勝' : `${roundLabel(comp, m.round)}を突破`) : `${roundLabel(comp, m.round + 1)}へ進出`;
      }
      return {id: m.id, date: dateLabel(m.day), competition: friendly ? '練習試合' : [competitionTitle(comp.name), stageLabel(comp, m.round)].filter(Boolean).join(' '),
        opponent: schoolDisplayName(state, opponentId(state, m)), progress, ...fixtureScore(m, state.ownSchool)};
    });
}

// score・pk は自校が先。引き分けでPKがあるときはPKで勝敗。
export function resultCue(info, score, pk) {
  if (!info || !Array.isArray(score)) return null;
  const [a, b] = score;
  let type = a > b ? 'win' : a < b ? 'lose' : 'draw';
  if (type === 'draw' && info.ko && pk && pk[0] !== pk[1]) type = pk[0] > pk[1] ? 'win' : 'lose';
  const text = `${a} - ${b}${a === b && pk && pk[0] !== pk[1] ? `（PK ${pk[0]} - ${pk[1]}）` : ''}`;
  const card = info.names ? {stage: info.stage, names: info.names, emblem: info.emblem, oppColor: info.oppColor, ko: info.ko, goals: `${a} - ${b}`, pkText: a === b && pk && pk[0] !== pk[1] ? `PK ${pk[0]} - ${pk[1]}` : ''} : null;
  if (type === 'win') return {card, type, special: info.final, crowd:!!(info.final&&info.national), title: info.final ? '優勝！' : '勝利！', sub: info.final ? info.reward : info.ko && info.next ? `${info.next}へ進出` : '', score: text, color: info.color, competition: info.competition};
  if (type === 'draw') return {card, type, title: '引き分け', sub: '', score: text, color: info.color, competition: info.competition};
  const lastOne = info.ko ? '大会はここまで。' : '';
  const senior = info.seniors.length && info.retires?.(score,pk) ? `${info.seniors.slice(0, 3).join('・')}${info.seniors.length > 3 ? 'ら3年生' : ''}にとって、この大会での最後の試合になりました。` : '';
  return {card, type, title: info.ko ? '敗退' : '敗戦', sub: [lastOne, senior].filter(Boolean).join(''), score: text, color: info.color, competition: info.competition};
}

export function fixtureScore(match, team=match.home) {
  const {h,a,pk}=match.res, away=team===match.away;
  const score=away?[a,h]:[h,a];
  const penalties=pk&&(away?[pk[1],pk[0]]:pk);
  const label=`${score.join(' - ')}${penalties?`（PK ${penalties.join(' - ')}）`:''}`;
  const margin=score[0]-score[1]||(penalties?penalties[0]-penalties[1]:0);
  const outcome=margin>0?'win':margin<0?'loss':'draw';
  return {score,penalties,label,outcome};
}

export function ResultMark({outcome}) {
  const [symbol,label]={win:['○','勝ち'],draw:['△','引き分け'],loss:['●','負け']}[outcome];
  return html`<span class=${`fixture-outcome fixture-${outcome}`} role="img" aria-label=${label} title=${label}>${symbol}</span>`;
}

const CONFETTI = Array.from({length: 30}, (_, i) => ({x: (i * 37) % 100, d: ((i * 53) % 100) / 100 * 0.9, s: 0.7 + ((i * 29) % 10) / 20, c: i % 3}));
export function ResultOverlay(props) {
  return props.cue.card ? html`<${ResultCardOverlay} ...${props}/>` : html`<${PlainResultOverlay} ...${props}/>`;
}

// 高校の演出（B138。docs/design/gemini/08 の案）: 大会名と回戦・○△●と短い語・両校とスコア・PK・補足。強調は自校カラー1色。
// 出る条件・時間・タップと「演出をスキップ」で閉じる操作は従来と同じ。
function ResultCardOverlay({cue, onDone, className=''}) {
  useEffect(() => { const stop=cue.crowd?playCrowdSound():null,t = setTimeout(onDone, cue.type === 'draw' ? 2000 : RESULT_MS); return () => {clearTimeout(t);stop?.();if(cue.crowd)playChampionJingle();}; }, [cue]);
  const [theme] = usePreference('theme', 'pop'), c = cue.card;
  const colors = [cue.color, '#ffffff', 'var(--rk-ink)'];
  const mark = {win:'○',draw:'△',lose:'●'}[cue.type], word = cue.special ? '優勝' : {win:'勝ち',draw:'引き分け',lose:cue.title === '敗退' ? '敗退' : '負け'}[cue.type];
  return html`<div class=${`result-overlay result-carded result-${cue.type}${theme !== 'pop' ? ' rk-dark' : ''}${cue.special ? ' result-special' : ''}${cue.crowd?' result-national':''}${cue.type === 'lose' && c.ko ? ' rk-out' : ''} ${className}`} role="status" aria-label="試合結果の演出（タップで閉じる）" style=${`--rc:${cue.color};--rc-on:${onAccent(cue.color)}`} onClick=${onDone}>
    ${cue.type === 'win' ? html`<div class="result-confetti" aria-hidden="true">${CONFETTI.map(p => html`<i style=${`left:${p.x}%;animation-delay:${p.d}s;background:${colors[p.c]};transform:scale(${p.s})`}></i>`)}</div>` : null}
    <div class="rk-wrap"><div class="rk-card">
      <small class="rk-comp">${[cue.competition, c.stage].filter(Boolean).join(' ')}</small>
      <div class="rk-head"><span class="rk-mark" aria-hidden="true">${mark}</span><strong>${cue.title}</strong><span class="rk-pill">${word}</span></div>
      <div class="rk-board"><span class="rk-team"><${Emblem} emblem=${c.emblem} size=${32}/><b>${c.names[0]}</b></span>
        <span class="rk-score">${c.goals}${c.pkText ? html`<em>${c.pkText}</em>` : null}</span>
        <span class="rk-team rk-away"><b>${c.names[1]}</b><i style=${`background:${c.oppColor || 'transparent'}`} aria-hidden="true"></i></span></div>
      ${cue.sub ? html`<p>${cue.sub}</p>` : null}
    </div><button class="result-close" onClick=${e=>{e.stopPropagation();onDone();}}>演出をスキップ</button></div></div>`;
}

function PlainResultOverlay({cue, onDone, className='', children}) {
  useEffect(() => { const stop=cue.crowd?playCrowdSound():null,t = setTimeout(onDone, cue.type === 'draw' ? 2000 : cue.world ? 4500 : RESULT_MS); return () => {clearTimeout(t);stop?.();if(cue.crowd)playChampionJingle();}; }, [cue]);
  const colors = [cue.color, '#ffffff', '#ffdf65'];
  return html`<div class=${`result-overlay result-${cue.type}${cue.special ? ' result-special' : ''}${cue.crowd?' result-national':''} ${className}`} role="status" aria-label="試合結果の演出（タップで閉じる）" style=${`--rc:${cue.color}`} onClick=${onDone}>
    ${cue.type === 'win' ? html`<div class="result-confetti" aria-hidden="true">${CONFETTI.map(p => html`<i style=${`left:${p.x}%;animation-delay:${p.d}s;background:${colors[p.c]};transform:scale(${p.s})`}></i>`)}</div>` : null}
    <div class="result-body">${children}<small>${cue.competition}</small><strong>${cue.title}</strong><span class="result-score">${cue.score}</span>${cue.sub ? html`<p>${cue.sub}</p>` : null}
      <button class="result-close" onClick=${e=>{e.stopPropagation();onDone();}}>演出をスキップ</button></div></div>`;
}
