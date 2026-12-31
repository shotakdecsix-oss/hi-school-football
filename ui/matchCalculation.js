import {EVENT} from '../sim/matchSession.js';
import {matchTargetTick} from '../sim/matchClock.js';

const periodStops = {[EVENT.HALF]:true,[EVENT.ET]:true,[EVENT.PK]:true};
// 自動交代（体力しきい値）の見直しの間隔。ゲーム内30秒ごと（1200tick=1分）。区切りは試合の時刻の倍数なので、同じ記録・同じ設定なら同じ所で見直す。
export const AUTO_CHECK_TICKS = 600;

// check(view) があると、進める区間を AUTO_CHECK_TICKS ごとに区切り、区切りごとに check を呼ぶ（交代予約をして新しい view を返す）。
// 予約はエンジンが次の中断（ボールが出た・ゴール後など）で実行する。check が無ければ従来と同じ1回の advance。
async function advanceChecked(view, until, stops, advance, check) {
  if (!check) return advance({until,stops});
  for (;;) {
    view = await check(view);
    if (view.finished || view.frame.half === 5) return view.finished ? view : advance({until,stops});
    const next = Math.min(until, (Math.floor(view.frame.t / AUTO_CHECK_TICKS) + 1) * AUTO_CHECK_TICKS);
    const half = view.frame.half;
    view = await advance({until:next,stops});
    if (view.finished || view.choice || view.defense || view.frame.t >= until || view.stopped && stops[view.stopped] || view.frame.half !== half && Object.keys(stops).length) return view;
  }
}

// 次の区間が始まってから、その区間の追加時間を除いた指定分を計算できる。
export async function calculateToMinute(view, rules, minute, advance, check = null) {
  if (minute === null) return advanceChecked(view, Infinity, {}, advance, check);
  while (!view.finished && view.frame.half !== 5) {
    const target = matchTargetTick(rules,view.frame,minute);
    if (target <= view.frame.t) break;
    if (target <= view.frame.pend) return advanceChecked(view, target, {}, advance, check);
    const next = await advanceChecked(view, Infinity, periodStops, advance, check);
    if(next.choice||next.defense)return next; // 決定的場面（攻撃・サクセスの守備）は同じ区間で止まる。画面で選んでから続ける
    if (next.frame.half === view.frame.half && !next.finished) throw new Error('試合の区間を進められませんでした');
    view = next;
  }
  return view;
}
