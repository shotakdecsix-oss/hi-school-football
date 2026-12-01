import {EVENT} from '../sim/matchSession.js';
import {matchTargetTick} from '../sim/matchClock.js';

const periodStops = {[EVENT.HALF]:true,[EVENT.ET]:true,[EVENT.PK]:true};

// 次の区間が始まってから、その区間の追加時間を除いた指定分を計算できる。
export async function calculateToMinute(view, rules, minute, advance) {
  if (minute === null) return advance({until:Infinity,stops:{}});
  while (!view.finished && view.frame.half !== 5) {
    const target = matchTargetTick(rules,view.frame,minute);
    if (target <= view.frame.t) break;
    if (target <= view.frame.pend) return advance({until:target,stops:{}});
    const next = await advance({until:Infinity,stops:periodStops});
    if (next.frame.half === view.frame.half && !next.finished) throw new Error('試合の区間を進められませんでした');
    view = next;
  }
  return view;
}
