// サクセスの試合の計算。
// 場面の再生・スキップ: 最初に1試合を最後まで計算して結果（練習の成果の時刻を含む）を確定し、観戦は同じ入力をもう一度進めて見せる。
// 観戦・ハイライト（live）: 主人公の決定的場面で止めて選ばせる（B29）。進めた試合が本物の試合で、結果（成果・採点・要求）は試合の終わりに確定する。
// ハイライトは segment で、いまから次の決定的場面（無ければ終わり）までを別に先読みして見せ場を作る（同じ入力・同じ選択なので、本物の試合と同じ流れ）。
// prepared には、試合中の変更（指示・選択）を足していく（最初から計算し直したときに同じ試合になるように）。
import { createMatchRunner, runMatchMarks, choiceOutcomes } from '../sim/success/match.js';
import { choiceRating } from '../sim/success/rating.js';
import { segmentAhead } from './successHighlight.js';
import { MatchSession } from '../sim/matchSession.js';
import { lineRunFact } from './lineShape.js';

let prepared, runner, live = false;
const view = (v) => ({ frame: v.frame, trail: v.trail, events: v.events, cues: v.cues, shots: v.shots, posts: v.posts, input: v.input, players: v.players, finished: v.finished, stats: v.stats, choice: v.choice ?? null, defense: v.defense ?? null, stopped:v.stopped, coming: v.coming });
const addChange = (change) => { prepared = { ...prepared, input: { ...prepared.input, changes: [...prepared.input.changes, change] } }; };
const full = () => { const first = createMatchRunner(prepared); first.advance(); return first.result(); };
// 観戦の試合を、以後は止めずに（おまかせで）進める。止まっていれば、その場面はおまかせ
function autoRest() {
  if (!live) return;
  if (runner.held) addChange(runner.choose('auto'));
  runner.setChoiceOn(false); live = false;
}
self.onmessage = ({ data }) => {
  try {
    let value;
    if (data.type === 'prepare') {
      prepared = data.prepared; live = false;
      value = full();
    } else if (data.type === 'replay') {
      // 場面の再生・非選択の観戦: 最後まで1回計算して結果と場面の時刻を確定し、見せるときは同じ入力を 'open' でもう一度進める
      prepared = data.prepared; live = false;
      value = runMatchMarks(prepared);
    } else if (data.type === 'open') {
      runner = createMatchRunner(prepared);
      value = view(runner.advance(0));
    } else if (data.type === 'live') {
      prepared = data.prepared; live = true;
      runner = createMatchRunner(prepared, { choice: true });
      runner.setChoiceOn(data.play !== false);
      value = view(runner.advance(0));
    } else if (data.type === 'play') {
      // 観戦の途中で「見る／プレーする」を切り替える
      if (!live) throw new Error('この試合では切り替えできません');
      runner.setChoiceOn(data.on);
      value = true;
    } else if (data.type === 'advance') {
      value = view(runner.advance(data.until, data.stops||{}, data.trail));
    } else if (data.type === 'watch') {
      value = view(runner.session.watch(data.speed, 2, data.until, data.stops || {}, data.trail,
        (until, stops, trail) => runner.advance(until, stops, trail)));
    } else if (data.type === 'choose') {
      if (!live) throw new Error('この試合では選べません');
      value = runner.choose(data.choice); addChange(value);
      runner.session.preview = null; // 選択後は新しい展開を先読みする
    } else if (data.type === 'push') {
      // 「指示」ボタン（B64）: 主人公の次の判断で止める。観戦の試合（live）だけ。止まっていれば false
      if (!live) throw new Error('この試合では指示できません');
      value = runner.push();
    } else if (data.type === 'order') {
      if (!live) throw new Error('この試合では指示できません');
      value = runner.order(data.act, data.opts); addChange(value);
      runner.session.preview = null;
    } else if (data.type === 'eval') {
      // 止まっている間の候補の見込み（engine の choiceEval。状態は変えない）
      if (!live || !runner.held) throw new Error('決定的場面で止まっていません');
      value = (Array.isArray(data.cand) ? data.cand : [data.cand]).map((c) => runner.evalChoice(c)); // 常に配列で返す（候補が無ければ null）
    } else if (data.type === 'segmentIndependent') {
      value = segmentAhead(data.prepared, { from: data.from, chosen: data.chosen, scene: data.scene, choice: data.play });
    } else if (data.type === 'segment') {
      value = segmentAhead(prepared, { from: data.from, chosen: data.chosen, scene: data.scene, choice: live && runner.choiceOn });
    } else if (data.type === 'rest') {
      // 観戦の途中でスキップ: 以後はおまかせで、観戦中の試合を最後まで進めて結果を確定する
      autoRest();
      runner.advance();
      value = runner.result();
    } else if (data.type === 'result') {
      value = runner.result(); // 観戦の終わり（試合終了のあと）
    } else if (data.type === 'instr') {
      // 試合中に主人公の個人指示を替える。観戦中の試合に入れ（不正な値は例外）、同じ変更を最初の入力に足す。
      // ハイライト・スキップで始めた試合は、最後まで計算し直して結果を差し替える（成果・得点・保存する記録を、替えたあとの試合のものにするため）
      if (runner.held) throw new Error('決定的場面を選んでから指示を変えてください');
      const v = runner.session.instr(data.slot, data.instr);
      addChange(runner.session.input.changes.at(-1));
      if (live) value = { view: view(v), result: null };
      else { const m = runMatchMarks(prepared); value = { view: view(v), result: m.result, marks: m.marks, events: m.events }; }
    } else if (data.type === 'choiceOutcome') {
      const facts = new Map(), choices = choiceOutcomes(data.input ?? prepared.input, data.day ?? prepared.day, facts), index = choices.findIndex((c) => c.t === data.t);
      const line = index < 0 ? null : (data.input ?? prepared.input).changes.find((c) => c.type === 'choice' && c.k === 0 && c.t === data.t && c.line); // 引いた線は、どこまで運べたかも添える
      if (line) facts.get(data.t).line = lineRunFact(new MatchSession(data.input ?? prepared.input, { day: data.day ?? prepared.day }), line);
      value = index < 0 ? null : { out: choices[index].out, fact: facts.get(data.t), delta: choiceRating(choices.slice(0, index + 1)) - choiceRating(choices.slice(0, index)) };
    } else if (data.type === 'stats') value = runner.session.liveStats();
    else throw new Error('不明な試合操作です');
    self.postMessage({ id: data.id, value });
  } catch (e) { self.postMessage({ id: data.id, error: e.message }); }
};
// 読み込みが終わる前に送られた指示は届かないことがあるので、準備できたことを知らせる
self.postMessage({ ready: true });
