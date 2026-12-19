import {dateLabel} from './clock.js';
import {primaryPosition,roleAbilityAverage,roleAbilityKeys,roleScore} from './players.js';
import {generateYouthAbility} from './youthAbility.js';
import {ENTRY_DROP} from './startConditions.js';
import {POWER_SHIFT} from './competitions.js';

export function playerGrowthReadout(state, player) {
  const position = primaryPosition(player), current = roleScore(player);
  const baseline = state.club.training.baseline?.[player.id];
  if (player.grade === 1 && baseline) return {from:'入部時',delta:current-roleAbilityAverage(baseline,position)};
  const first = state.archive.growth.hist?.players[player.id]?.pts[0];
  return first ? {from:`初回計測（${dateLabel(first[0]).slice(5)}）`,delta:current-first[1]} : null;
}

export function prefectureAbilityReadout(state, player) {
  const position = primaryPosition(player), grade = player.grade, score = roleScore(player);
  const schools = Object.values(state.schools).filter(s => s.id !== state.ownSchool && s.detail === 'lazy' && !s.nationalGuest && s.power > 0);
  if (!schools.length) return null;
  // 相手校と同じ能力生成で、各校から同学年・同位置の比較用の選手を1人ずつ作る。
  const below = schools.filter(s => {
    const level = s.power >= 8 - POWER_SHIFT ? 'strong' : s.power >= 6 - POWER_SHIFT ? 'standard' : 'weak';
    const {ab} = generateYouthAbility(state.meta.seed,`${s.id}:ability-reference:${position}`,position,grade,roleAbilityKeys(position),level,ENTRY_DROP,true);
    return roleAbilityAverage(ab,position) < score;
  }).length;
  return {position,grade,percent:Math.round(100*below/schools.length)};
}
