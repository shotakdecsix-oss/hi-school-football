// 高校の試合前の「VS紹介」の中身（見本: docs/design/gemini/VS_試合前の紹介_v1.html）。表示は vsView.js。
import {schoolDisplayName} from '../sim/coach.js';
import {opponentId,roundLabel,previewOpponent} from '../sim/competitions.js';
import {rivalEmblemOf,emblemOf} from '../data/emblem.js';
import {competitionTitle} from './competitionTitle.js';
import {importantMatchCue} from './importantMatch.js';
import {faceOf} from './cutIn.js';
import {slotPositions} from '../sim/friendly.js';
export {VsIntro,VS_MS} from './vsView.js';

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

export function vsInfo(state, fixture, session) {
  const comp = state.comps[fixture.comp], opp = opponentId(state, fixture), own = state.ownSchool;
  const stage = comp.code === 'friendly' || !fixture.round ? '' : comp.kind === 'cup' ? roundLabel(comp, fixture.round) : `第${fixture.round}節`;
  // 紹介する選手: 自校は先発のフィールド選手で能力の平均が一番高い人。相手は「相手」タブの注目選手のうちフィールドの先頭。
  const mine = session.input.teams[0].players.slice(1).sort((a, b) => mean(b.ab) - mean(a.ab))[0];
  const theirs = previewOpponent(state, fixture).notable.find(p => p.pos !== 'GK');
  const own11 = session.input.teams[0], minePos = slotPositions(own11.formation, own11.shape)[own11.players.indexOf(mine)];
  const side = (school, emblem, player, kit, tag) => ({name: schoolDisplayName(state, school), emblem, kit,
    player: player ? {...faceOf(state.persons, player), no: player.no, tag, label: faceOf(state.persons, player).name.join(' ')} : null});
  return {
    title: [comp.code === 'friendly' ? '練習試合' : competitionTitle(comp.name), stage].filter(Boolean).join(' '),
    reward: importantMatchCue(state, fixture)?.reward || '',
    sides: [side(own, emblemOf(state.schools[own], own), mine, session.colors[0], [minePos, 'チームの柱'].filter(Boolean).join('・')),
      side(opp, rivalEmblemOf(state.schools[opp], opp), theirs, session.colors[1], theirs ? `${theirs.pos}・要注意` : '')]
  };
}
