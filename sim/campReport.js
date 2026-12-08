// 合宿の報告の読み取り（B105）。保存済みの報告と能力から作るだけで、状態も保存も変えない。
import { calendar } from './clock.js';
import { abilitiesAt } from './playerTypes.js';
import { ownPlayers, isActivePlayer } from './players.js';
import { squadRatings } from './playerPresentation.js';

// 飛躍の伸びを週報の changes と同じ形 [id, 能力, 前, 後] にする。週報の changes は飛躍の後の値から始まるので重ならない。
export function campChanges(state, report) {
  return Object.entries(report.params.gains || {}).flatMap(([id, list]) => {
    if (!state.persons[id]) return [];
    const ab = abilitiesAt(state, report, id);
    return list.map(([k, gain]) => { const after = Math.min(200, Math.max(gain, ab[k])); return [id, k, after - gain, after]; });
  });
}
// 飛躍した選手ごとの「前 → 後」と、高校ランク・★の変化（変わらなければ null）。
// ★は部内の相対評価なので、報告が届いた日だけ出す。
export function campResult(state, report) {
  const changes = campChanges(state, report), today = report.day === state.clock.day;
  // 週報が年の集計へ畳まれた年度と、卒業した人は、当時の能力に戻せないので評価の変化を出さない。
  const folded = !!state.archive?.records?.[`reports:${calendar(report.day).season}`];
  const squad = ownPlayers(state).filter(isActivePlayer);
  const ratingsAt = (before) => squadRatings(squad.map((p) => {
    const ab = abilitiesAt(state, report, p.id);
    if (before) for (const [k, gain] of report.params.gains?.[p.id] || []) ab[k] -= gain;
    return { ...p, play: { ...p.play, ab } };
  }));
  const from = folded ? {} : ratingsAt(true), to = folded ? {} : ratingsAt(false);
  return (report.params.players || []).filter((id) => state.persons[id]).map((id) => {
    const a = from[id], b = to[id], student = state.persons[id].status === 'student';
    return { id, rows: changes.filter((c) => c[0] === id).map(([, k, x, y]) => [k, x, y]),
      rank: student && a && b && a.rank !== b.rank ? [a.rank, b.rank] : null,
      stars: today && a?.stars && b?.stars && a.stars !== b.stars ? [a.stars, b.stars] : null };
  });
}
