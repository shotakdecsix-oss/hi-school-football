// 測定の分割（GitHub Actions 用。docs/測定_GitHub_Actions.md）。環境変数が無ければ従来どおり全部を回して表示する。
//   SHARD=i/S      通し番号 idx % S === i の分だけ回す（種の集合は一括実行と同じ）
//   SHARD_OUT=file 表示せず、生の結果を書く
//   MERGE=f1,f2    回さず、生の結果を読み込んで表示だけする（一括実行と同じ計算）
//   WORKERS=n      並列数（既定 2。結果は変わらない）
import { readFileSync, writeFileSync } from 'node:fs';

const [IDX, NUM] = (process.env.SHARD || '0/1').split('/').map(Number);
export const inShard = (i) => i % NUM === IDX;
export const MERGE = process.env.MERGE ? process.env.MERGE.split(',') : null;
export const WORKERS = +process.env.WORKERS || 2;
export const parts = () => MERGE.map((f) => JSON.parse(readFileSync(f, 'utf8')));
export function emit(data) {
  if (!process.env.SHARD_OUT) return false;
  writeFileSync(process.env.SHARD_OUT, JSON.stringify(data));
  return true;
}

// ワーカーに jobs を1つずつ配り、そろったら done(結果の配列)。onRow は1件ごと。
export function pool(jobs, spawn, done, onRow) {
  if (MERGE) return done(parts().flat());
  const mine = jobs.filter((_, i) => inShard(i)), res = [];
  let next = 0, alive = WORKERS;
  const finish = () => { if (emit(res)) process.exit(0); done(res); };
  for (let k = 0; k < WORKERS; k++) {
    const w = spawn();
    const give = () => { if (next < mine.length) w.postMessage(mine[next++]); else { w.terminate(); if (--alive === 0) finish(); } };
    w.on('message', (r) => { res.push(r); if (onRow) onRow(r, res); give(); });
    give();
  }
}
