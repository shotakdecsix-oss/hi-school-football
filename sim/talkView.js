// B22-3 画面用の表示データ（純関数。DOMを使わない）。保存形式は変えない。
// 候補・既読は毎回再計算し、既読は画面内（App の state）でだけ持つ。
import { PEEK_LINES, TALK_CHOICES, TALK_LINES, TALK_RESULTS } from '../data/talkLines.js';
import { calendar } from './clock.js';
import { homePeek, peekDisplayFacts, talkDisplayFacts } from './clubTalk.js';
import { actionUsed } from './recruiting.js';
import { TALK_TOPICS, selectTalkLine } from './talk.js';

export const TOPIC_LABELS = Object.freeze({
  returnFromInjury: '復帰の不安', afterMatch: '試合のあと', playingTime: '出場機会', workload: '疲れ',
  newFormation: '新しい陣形', positionCompetition: 'ポジション争い', beforeBigMatch: '大一番の前', settlingIn: '1年の馴染み',
});
export const choiceLabel = id => TALK_CHOICES[id] ?? id;
export const isPaidChoice = (topic, choice) => !!TALK_TOPICS[topic]?.consultation && choice !== 'watch';
const nameOf = p => p?.name?.join('') ?? '';

// 同じお知らせから毎回同じ表示値を出す（afterMatch の事実は重いので、お知らせごとに保持する）。
const factsCache = new WeakMap(), introCache = new WeakMap();
const factsOf = (state, notice) => {
  if (!factsCache.has(notice)) factsCache.set(notice, talkDisplayFacts(state, notice));
  return factsCache.get(notice);
};

// 導入の文。同じ選手・同じ話題の直近2回（届いた順）と重複しない（正本 §5.2）。
export function introLine(state, notice) {
  if (introCache.has(notice)) return introCache.get(notice);
  const { player, topic } = notice.params, facts = factsOf(state, notice);
  let result = null;
  const lines = facts && TALK_LINES[topic]?.[facts.personality];
  if (lines) {
    const earlier = state.inbox.filter(e => e.kind === 'talk' && e !== notice && e.params.player === player &&
      e.params.topic === topic && (e.day < notice.day || e.day === notice.day && e.id < notice.id))
      .sort((a, b) => b.day - a.day || (a.id < b.id ? 1 : -1)).slice(0, 2);
    const recent = earlier.map(e => introLine(state, e)?.template).filter(Boolean);
    result = selectTalkLine({ seed: state.meta.seed, day: notice.day, speaker: player, lines, recent,
      name: facts.name, grade: facts.grade, position: facts.position, formation: facts.formation, opponent: facts.opponent });
  }
  introCache.set(notice, result);
  return result;
}

export const talkNoticeOpen = (state, notice) =>
  notice?.kind === 'talk' && !notice.done && notice.params.expires > state.clock.day;

// 開いている会話（今日届いたもの・まだ応じていないもの）。表示できない文面のお知らせは出さない。
export function openTalks(state) {
  return state.inbox.filter(e => talkNoticeOpen(state, e) && state.persons[e.params.player]?.play && introLine(state, e));
}

export function talkView(state, notice) {
  const line = introLine(state, notice);
  if (!line) return null;
  const { player, topic } = notice.params, used = actionUsed(state);
  return { id: notice.id, player, topic, topicLabel: TOPIC_LABELS[topic], text: line.text,
    days: notice.params.expires - state.clock.day,
    choices: TALK_TOPICS[topic].choices.map(id => {
      const paid = isPaidChoice(topic, id);
      return { id, label: choiceLabel(id), paid, disabled: paid && used,
        note: paid ? (used ? '今日の行動は使用済み' : '行動を1回使う') : '' };
    }) };
}

// 応じたあとの結果。理由は話し手の性格 × 応じ方の1行。効いた中身は言葉で（数字は出さない）。
export function resultView(state, notice, choice, effect = {}) {
  const facts = factsOf(state, notice), line = TALK_RESULTS[facts?.personality]?.[choice] ?? '';
  const notes = [];
  if (effect.morale > 0) notes.push('やる気が少し上がった');
  if (effect.relief > 0) notes.push('不満が少し和らいだ');
  if (effect.driveDays > 0) notes.push('しばらく練習の効きが上がる');
  if (effect.link) notes.push('連携が少し深まった');
  if (effect.fam > 0) notes.push('陣形への慣れが少し進んだ');
  return { id: notice.id, player: notice.params.player, topic: notice.params.topic, choice, choiceLabel: choiceLabel(choice),
    text: line, note: notes.length ? notes.join('・') : choice === 'watch' ? '' : '今回は変化がなかった' };
}

// ホームの「部員の様子」。homePeek は練習のある日だけ候補を返す。1行でも表示値が欠ける候補は出さない。
export function peekView(state) {
  const cand = homePeek(state);
  if (!cand) return null;
  const facts = peekDisplayFacts(state, cand);
  const picked = selectTalkLine({ seed: state.meta.seed, day: cand.day, speaker: facts.speaker, peek: true,
    lines: PEEK_LINES[cand.topic], name: facts.name, grade: facts.grade, position: facts.position, formation: facts.formation });
  if (!picked) return null;
  const speaker = state.persons[facts.speaker], partner = state.persons[facts.partner];
  return { cand, key: `${cand.day}:${cand.ids.join('|')}:${cand.topic}`, canJoin: cand.canJoin,
    lines: [{ who: speaker, text: picked.text[0] }, { who: partner, text: picked.text[1] }],
    names: [nameOf(speaker), nameOf(partner)] };
}

// 選手詳細「人物」：直近6件（新しい順）。
export function talkHistory(player) {
  return (player.play?.talk?.hist ?? []).slice(-6).reverse()
    .map(([day, topic, choice]) => ({ day, topic: TOPIC_LABELS[topic] ?? topic, choice: choiceLabel(choice) }));
}

// 週報の「今週の会話」1行。既存の会話履歴（play.talk.hist）と連携の適用記録（club.talkLinks）から組む。
// 期間は (報告日-7日, 報告日]。連携の記録は28日で外れるため、古い週報では出ないことがある。
export function weeklyTalkLine(state, report) {
  const from = report.day - 7, to = report.day;
  const asked = [];
  for (const p of Object.values(state.persons)) {
    for (const [day, topic, choice] of p.play?.talk?.hist ?? []) {
      if (day > from && day <= to && choice !== 'watch') asked.push({ day, topic, who: nameOf(p) });
    }
  }
  const links = Object.entries(state.club?.talkLinks ?? {}).filter(([, day]) => day > from && day <= to)
    .map(([pair]) => pair.split('|').map(id => nameOf(state.persons[id])).filter(Boolean)).filter(n => n.length === 2);
  const parts = [];
  if (asked.length) {
    const topics = [...new Set(asked.sort((a, b) => a.day - b.day).map(a => TOPIC_LABELS[a.topic]).filter(Boolean))];
    parts.push(`部員と${asked.length}回話した（${topics.join('・')}）`);
  }
  if (links.length) parts.push(`${links.slice(0, 2).map(n => `${n[0]}と${n[1]}`).join('、')}${links.length > 2 ? 'ほか' : ''}の連携が少し深まった`);
  return parts.length ? `今週の会話: ${parts.join('。')}。` : null;
}

export const talkDayLabel = day => { const c = calendar(day); return `${c.month}/${c.date}`; };
