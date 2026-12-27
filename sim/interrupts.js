// B115: 毎日の割り込みの出し方。純関数で、保存済みのお知らせだけから決まる。
// 部員の会話と誕生日はホームの「今日の一人」に出し、ポップアップも長押し停止もしない（会話は SHO 2026-12-24。無視すれば期限で消える）。

// 'popup'＝ポップアップで出して長押し進行を止める／'home'＝ホームの1行・未読の印・ニュースに回す／null＝対象外。
export function interruptMode(item) {
  if (item?.kind === 'talk' || item?.kind === 'birthday' || item?.kind === 'bigEvent' || item?.kind === 'alumniVisit') return 'home';
  if (item?.kind === 'arc') return 'popup'; // B79-A4 続きもの: 届いた日はポップアップ＋長押し停止（スイッチ off の間は届かない）
  return null;
}
export const isPopupNotice = item => interruptMode(item) === 'popup';

// ホームに回した割り込み（今日の一人）。会話は開いているもの全部、
// 誕生日は今日の分でまだ祝っていない（確認していない）もの。未読の印の数＝会話の件数＋誕生日の人数。
export function homeInterrupts(state, openTalks) {
  const talks = openTalks(state);
  const birthdays = state.inbox.filter(e => e.kind === 'birthday' && e.day === state.clock.day && !e.done)
    .flatMap(e => e.params.players.filter(id => state.persons[id]).map(id => ({ notice: e.id, player: id })));
  return { talks, birthdays, unread: talks.length + birthdays.length };
}
