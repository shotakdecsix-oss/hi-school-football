// 試合ワーカーとのやり取り。開始の失敗を早く画面に出し、原因を設定の「診断情報」に残す（2026-12-03 試合開始が止まる不具合の再発防止）。
import {diagNote} from './diag.js';
// 最初のコマ（'start' の返事）を待つ上限。待ちすぎると固まって見える／短すぎると遅い端末の初回読み込みで誤って失敗にする。
// 計算そのものは Node で約0.02秒。残りはモジュールの読み込みで、初回の回線でも数秒に収まる見込みのため、5秒に余裕を足して8秒とした（実機の初回起動時間は未計測）。
export const START_MS = 8000;
export const START_FAIL = '試合を始められませんでした。アプリを開き直してください';
const makeWorker = () => new Worker(new URL('../sim/matchWorker.js', import.meta.url), { type: 'module' });
export class MatchClient {
  constructor(make = makeWorker) {
    this.serial = 0; this.pending = new Map(); this.replied = false; this.born = Date.now();
    this.worker = make();
    this.worker.onmessage = ({ data }) => {
      this.replied = true;
      const p = this.pending.get(data.id); if (!p) return;
      this.pending.delete(data.id); clearTimeout(p.timer);
      if (data.error) { diagNote(`試合ワーカーの例外（${p.type}）: ${data.error}`); p.reject(new Error(p.type === 'start' ? START_FAIL : data.error)); }
      else p.resolve(data.value);
    };
    this.worker.onerror = (e) => { diagNote(`試合ワーカーのエラー: ${e?.message || '読み込みか実行に失敗'}${e?.filename ? ` (${String(e.filename).split('/').slice(-2).join('/')}:${e.lineno || 0})` : ''}`); this.fail(this.replied ? '試合の計算を開始できません。ページを更新して再試行してください' : START_FAIL); };
    this.worker.onmessageerror = () => { diagNote('試合ワーカーの返事を受け取れませんでした（メッセージの復元に失敗）'); this.fail(this.replied ? '試合計算の返事を読み取れません。画面を開き直してください' : START_FAIL); };
  }
  fail(message) { this.dead = true; for (const p of this.pending.values()) { clearTimeout(p.timer); const e = new Error(message); e.dead = true; p.reject(e); } this.pending.clear(); }
  send(type, args = {}, timeout = type === 'start' ? START_MS : 60000) {
    return new Promise((resolve, reject) => {
      if (this.dead) { const e = new Error('試合計算が停止しています'); e.dead = true; reject(e); return; }
      const id = ++this.serial;
      const timer = setTimeout(() => {
        this.pending.delete(id); this.dead = true;
        diagNote(`試合ワーカーが${(timeout / 1000).toFixed(0)}秒応答しません（${type}・${this.replied ? 'これまでに返事あり' : '一度も返事なし'}）`);
        const e = new Error(type === 'start' ? START_FAIL : '試合計算が時間内に応答しませんでした'); e.dead = true; reject(e); this.worker.terminate();
      }, timeout);
      this.pending.set(id, { resolve, reject, timer, type });
      try { this.worker.postMessage({ id, type, ...args }); }
      catch (err) { clearTimeout(timer); this.pending.delete(id); diagNote(`試合ワーカーへ送れませんでした（${type}）: ${err.message}`); reject(new Error(type === 'start' ? START_FAIL : err.message)); }
    });
  }
  close() { this.worker.terminate(); this.fail('試合画面を閉じました'); }
}
