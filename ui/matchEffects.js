import {playEffect,playMatchEnd} from './sound.js';
// 試合の演出（得点・決定機・カード・交代・前後半の区切り・終了・見せ場の帯）の共通部品。
// 高校（matches.js）・サクセス（successMatch.js）・Jリーグ/代表（proMatch.js）が同じ順序で出す。表示だけで、試合には影響しない。
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {EV} from '../engine/consts.js';
import {MatchFx,useFxQueue} from './matchFx.js';
import {fxScenes,chanceScene,periodLine} from './matchFxScenes.js';
import {CUT_MAX_SPEED,weaponCuts,extremeCut,incidentCuts,limitCuts} from './cutIn.js';
import {useCutQueue,CutIn} from './matchView.js';

export function useMatchEffects() {
  const fx = useFxQueue(), [cutQueue, setCutQueue] = useCutQueue();
  const once = useRef(new Set()), done = useRef(false), extreme = useRef({}), seen = useRef(0);
  const limit = useRef({}), queued = useRef(cutQueue);
  queued.current = cutQueue;
  const first = key => { if (once.current.has(key)) return false; once.current.add(key); return true; };
  // 進行の応答 v を受けるたびに呼ぶ。from = 前回見た出来事の数。戻り値は退場の場面の時刻（なければ null）
  function consume(v, {from = seen.current, speed, persons, names, spectator = false, grades = null, end = null}) {
    seen.current = v.events.length;
    if (!v.frame) return null;
    const showCuts = !spectator && speed <= CUT_MAX_SPEED;
    const scenes = fxScenes({input: v.input, events: v.events, from, tick: v.frame.t, persons, names, spectator, grades})
      .filter(c => c.kind === 'goal' || c.kind === 'concede' || showCuts);
    const chance = showCuts && v.coming && first(`chance:${v.coming[0]}`) ? chanceScene({input: v.input, events: v.events, coming: v.coming, persons, names}) : null;
    if (chance) scenes.unshift(chance);
    const halfAt = v.events.findIndex(e => e[1] === EV.HALF && e[0] <= v.frame.t);
    if (halfAt >= from && halfAt >= 0 && !v.finished && first('ht')) scenes.push({kind: 'ht', t: v.frame.t, score: v.frame.score.slice(), shots: v.shots.slice()});
    if (v.finished && !done.current) {
      const [a, b] = v.frame.score, pk = v.events.some(e => e[1] === EV.PK) ? v.frame.pk.slice() : null, d = a - b || (pk ? pk[0] - pk[1] : 0);
      // end = {official, champion, cheerLater}。観戦だけの試合はジングルを出さない
      playMatchEnd({...end, win: !spectator && d > 0, official: end?.official ?? true});
      scenes.push({kind: 'ft', t: v.frame.t, score: [a, b], pk, shots: v.shots.slice(), outcome: spectator ? null : d > 0 ? 'win' : d < 0 ? 'lose' : 'draw'});
    }
    if (v.finished) done.current = true;
    for (const s of scenes) if (s.kind === 'ht' || s.kind === 'ft') s.line = periodLine({input: v.input, scene: s, names, spectator});
    fx.push(scenes);
    if (!showCuts) return null;
    const cuts = limitCuts(limit.current, queued.current, weaponCuts(v.input, v.events, v.cues ?? [], persons)), xt = extremeCut(extreme.current, v, persons);
    if (xt) cuts.unshift(xt);
    const incidents = incidentCuts(v.input, v.events, from, persons); // 自校の退場・負傷交代（B96）
    cuts.push(...incidents.filter(c => c.kind === 'injury')); // 退場・交代は試合演出で出す
    if (cuts.length) setCutQueue(q => [...q, ...cuts]);
    return incidents.findLast(c => c.kind === 'red')?.t ?? null;
  }
  // 計算で飛ばすとき: 出ている演出を消す。seenAll に今の出来事の数を渡すと、飛ばした分はあとから出さない
  function clear(seenAll) { fx.clear(); setCutQueue([]); if (seenAll !== undefined) seen.current = seenAll; }
  return {fx, cutQueue, setCutQueue, consume, clear, first};
}

// キックオフ: 前半・後半の動き出しで1回（途中から戻ったときは出さない）
export function useKickoffFx(effects, {running, view, names, spectator = false, off = false}) {
  useEffect(() => {
    if (!running || !view || off || view.stopped === EV.HALF) return; // 前半終了で止めた返事では出さない（後半へ進んでから）
    const half = view.frame.half, start = half === 1 ? 0 : half === 2 ? view.events.find(e => e[1] === EV.HALF)?.[0] : undefined;
    if (start !== undefined && view.frame.t - start < 200 && effects.first(`ko:${half}`)) {
      playEffect('whistleStart');
      const s = {kind: 'kickoff', half, t: view.frame.t};
      effects.fx.push([{...s, line: periodLine({input: view.input, scene: s, names, spectator})}]);
    }
  }, [running, view?.frame.half, view?.stopped]);
}

export function MatchEffects({effects, names, colors, speed, load}) {
  return html`<${MatchFx} scene=${effects.fx.queue[0]} names=${names} colors=${colors} onSkip=${effects.fx.skip} load=${load}/>
    <${CutIn} cut=${speed <= CUT_MAX_SPEED ? effects.cutQueue[0] : null} colors=${colors} onSkip=${() => effects.setCutQueue(q => q.slice(1))}/>`;
}
