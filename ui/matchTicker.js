// 試合の進め方（待ち方）の共通部品（共通化 便1）。高校・サクセス・J・代表の試合画面が使う。
// 1回 = STEP_MS。前の1回を始めてから経った分（計算と描画）は待ちから引く（端末が遅くても見る時間が延びにくい）。
// 前の返事が来るまで次は送らない。前半終了で止まった返事（stopped が HALF）が来たら試合を止め、利用者が押すまで再開しない。
import { useEffect, useRef, useState } from './vendor/preact-htm.js';
import { EVENT, HZ } from '../sim/matchSession.js';

export const STEP_MS = 50;
export const HALF_STOPS = { [EVENT.HALF]: true };
export const stepTicks = (speed) => Math.max(1, Math.round(speed * HZ * STEP_MS / 1000)); // 速さ（×n）→ 1回に進める tick
export const sendWatch = (send, speed, args) => send('watch', { speed, ...args }); // 速さを渡して観戦を1回進める（チャンスの低速はワーカー側）
export const resumeLabel = (t, atHalf) => (t === 0 ? '試合開始' : atHalf ? '後半へ' : '再開');

// active: いま進めてよいか。step: 1回分（進めて画面に反映し、返事を返す）。paced: false なら経過分を引かない（ハイライトの見せ場探し）
// onHidden: 別アプリ・タブへ移ったとき（省略 = 止める）。canResume: 3Dのリプレイ後に続けてよいか。onHalf: 前半終了で止めたとき
export function useMatchTicker({ running, setRunning, active, step, paced = true, onHidden, canResume, onHalf }) {
  const [round, setRound] = useState(0);
  const flying = useRef(false), last = useRef(0), alive = useRef(true), halts = useRef(0), halfAt = useRef(null), replayWas = useRef(false);
  const now = useRef(null); now.current = { running, setRunning, active, step, onHidden, canResume, onHalf };
  useEffect(() => {
    if (!active || flying.current) return;
    const timer = setTimeout(async () => {
      flying.current = true; last.current = performance.now();
      try {
        const v = await now.current.step();
        if (alive.current && v?.stopped === EVENT.HALF) {
          halts.current++; halfAt.current = v.frame.t; replayWas.current = false;
          now.current.setRunning(false); now.current.onHalf?.();
        }
      } finally { flying.current = false; if (alive.current) setRound((n) => n + 1); }
    }, paced ? Math.max(0, STEP_MS - (performance.now() - last.current)) : STEP_MS);
    return () => clearTimeout(timer);
  }, [active, round, paced]);
  useEffect(() => {
    alive.current = true;
    const hidden = () => { if (!document.hidden) return; const c = now.current; if (c.onHidden) c.onHidden(); else c.setRunning(false); };
    document.addEventListener('visibilitychange', hidden);
    return () => { alive.current = false; document.removeEventListener('visibilitychange', hidden); };
  }, []);
  // 3Dのゴールのリプレイ中は試合を止める
  const onReplay = (on) => {
    const c = now.current;
    if (on) { replayWas.current = c.running; c.setRunning(false); } else if (replayWas.current) { replayWas.current = false; if (c.canResume?.() ?? true) c.setRunning(true); }
  };
  return { onReplay, halts, atHalf: (t) => halfAt.current === t, dropReplayResume: () => { replayWas.current = false; } };
}
