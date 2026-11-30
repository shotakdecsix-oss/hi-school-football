// エクストリームの先読み: 表示中の試合を触らずに、写しの試合を 12 秒（と少し）先まで進めて、
// 崩しの始まりの時点で「発動中」を出せるようにする（engine/extreme.js の認定を使う）。結果は変わらない。
//   const scout = createScout();
//   enableExtreme(match);               // 表示する試合（認定の正式な記録）
//   scout.update(match);                // コマを出すたび（早送りで見せないときは呼ばなくてよい）
//   scout.scene(match)                  // いま発動中の場面（無ければ null）
//   scout.holdUntil(match)              // 指示変更・交代を反映してよい tick（発動中なら場面のシュートのあと。それ以外は match.t）
import { createMatch, snapshot, restore, stepMatch } from './match.js';
import { enableExtreme, snapshotExtreme, restoreExtreme, XT_WINDOW } from './extreme.js';

export const XT_LEAD = XT_WINDOW + 2;

export function createScout() {
  let copy = null, src = null, nChg = -1, last = -1;
  const api = {
    resyncs: 0, // 写しを作り直した回数（確認用）
    reset() { copy = null; },
    update(m) {
      if (!m.xt) throw new Error('先に enableExtreme(match) を呼んでください');
      if (!copy || src !== m || nChg !== m.input.changes.length || m.t < last || copy.t < m.t) {
        copy = createMatch(m.input);
        restore(copy, snapshot(m));
        enableExtreme(copy, { teams: m.xt.teams, unlockT: m.xt.unlockT, cap: m.xt.cap, base: m.xt.base, tiers: m.xt.tiers });
        restoreExtreme(copy, snapshotExtreme(m));
        src = m; nChg = m.input.changes.length; api.resyncs++;
      }
      last = m.t;
      while (copy.t < m.t + XT_LEAD && stepMatch(copy));
    },
    // 発動中の場面。teams を渡すと、そのチームの分だけ
    scene(m, teams) {
      if (!copy || src !== m) return null;
      return copy.xt.events.find((e) => e.start <= m.t && m.t <= e.shot && (!teams || teams.includes(e.k))) || null;
    },
    holdUntil(m) {
      let t = m.t;
      if (copy && src === m) for (const e of copy.xt.events) if (e.start <= t && t <= e.shot) t = e.shot + 1;
      return t;
    },
  };
  return api;
}
