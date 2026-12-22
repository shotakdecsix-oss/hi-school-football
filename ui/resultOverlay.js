import {html,useEffect} from './vendor/preact-htm.js';
import {importantMatchCue} from './importantMatch.js';
import {competitionTitle} from './competitionTitle.js';
import {schoolKit} from '../data/kits.js';
import {isRetirementLoss} from '../sim/competitions.js';
import {playCrowdSound} from './crowdSound.js';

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
  return {competition: competitionTitle(comp.name), ko: !!fixture.rules?.ko, final: !!cue && cue.reward.startsWith('優勝'), national:['national','interhighNational'].includes(comp.code), reward: cue?.reward || '', seniors, retires,
    color: schoolKit(state.schools[state.ownSchool], state.ownSchool).main};
}

// score・pk は自校が先。引き分けでPKがあるときはPKで勝敗。
export function resultCue(info, score, pk) {
  if (!info || !Array.isArray(score)) return null;
  const [a, b] = score;
  let type = a > b ? 'win' : a < b ? 'lose' : 'draw';
  if (type === 'draw' && info.ko && pk && pk[0] !== pk[1]) type = pk[0] > pk[1] ? 'win' : 'lose';
  const text = `${a} - ${b}${a === b && pk && pk[0] !== pk[1] ? `（PK ${pk[0]} - ${pk[1]}）` : ''}`;
  if (type === 'win') return {type, special: info.final, crowd:!!(info.final&&info.national), title: info.final ? '優勝！' : '勝利！', sub: info.final ? info.reward : '', score: text, color: info.color, competition: info.competition};
  if (type === 'draw') return {type, title: '引き分け', sub: '', score: text, color: info.color, competition: info.competition};
  const lastOne = info.ko ? '大会はここまで。' : '';
  const senior = info.seniors.length && info.retires?.(score,pk) ? `${info.seniors.slice(0, 3).join('・')}${info.seniors.length > 3 ? 'ら3年生' : ''}にとって、この大会での最後の試合になりました。` : '';
  return {type, title: info.ko ? '敗退' : '敗戦', sub: [lastOne, senior].filter(Boolean).join(''), score: text, color: info.color, competition: info.competition};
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
export function ResultOverlay({cue, onDone, className='', children}) {
  useEffect(() => { const stop=cue.crowd?playCrowdSound():null,t = setTimeout(onDone, cue.type === 'draw' ? 2000 : cue.world ? 4500 : RESULT_MS); return () => {clearTimeout(t);stop?.();}; }, [cue]);
  const colors = [cue.color, '#ffffff', '#ffdf65'];
  return html`<div class=${`result-overlay result-${cue.type}${cue.special ? ' result-special' : ''}${cue.crowd?' result-national':''} ${className}`} role="status" aria-label="試合結果の演出（タップで閉じる）" style=${`--rc:${cue.color}`} onClick=${onDone}>
    ${cue.type === 'win' ? html`<div class="result-confetti" aria-hidden="true">${CONFETTI.map(p => html`<i style=${`left:${p.x}%;animation-delay:${p.d}s;background:${colors[p.c]};transform:scale(${p.s})`}></i>`)}</div>` : null}
    <div class="result-body">${children}<small>${cue.competition}</small><strong>${cue.title}</strong><span class="result-score">${cue.score}</span>${cue.sub ? html`<p>${cue.sub}</p>` : null}
      <button class="result-close" onClick=${e=>{e.stopPropagation();onDone();}}>演出をスキップ</button></div></div>`;
}
