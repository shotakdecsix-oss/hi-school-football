// 試合後サマリの「決定機」の基準（xG のしきい値）を決める測定（B51）。
// 使い方: node tools/chances.js 試合数 最初の種 出力.json     → 標準どうしで走らせ、シュートごとの [xG, 結果, 種類] を試合ごとに書く
//        node tools/chances.js --table 出力1.json 出力2.json…  → しきい値ごとの1試合あたりの決定機（両チーム合計）と内訳の表
// 結果: g=得点, s=GKに防がれた, m=枠外, o=その他（ブロック・こぼれなど）。オウンゴールは数えない。
// 「決定機」= xG がしきい値以上のシュート。しきい値に届かなくても得点したシュートは数える（sim/matchReview.js と同じ）。
import { readFileSync, writeFileSync } from 'node:fs';
import { createMatch, run } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV } from '../engine/consts.js';

const LEVELS = [0.1, 0.11, 0.12, 0.13, 0.14, 0.15, 0.16, 0.17, 0.2, 0.3];

if (process.argv[2] === '--table') {
  const games = process.argv.slice(3).flatMap((f) => JSON.parse(readFileSync(f)));
  const N = games.length, all = games.flat();
  const avg = (n) => (n / N).toFixed(2);
  console.log(`試合数 ${N} ・ シュート ${avg(all.length)}/試合 ・ 得点 ${avg(all.filter((s) => s[1] === 'g').length)}/試合 ・ xG 合計 ${avg(all.reduce((a, s) => a + s[0], 0))}/試合`);
  const q = [...all].map((s) => s[0]).sort((a, b) => a - b);
  console.log('xG 分位点: ' + [0.25, 0.5, 0.75, 0.9, 0.95, 0.99].map((p) => `${p * 100}%=${q[Math.floor(q.length * p)].toFixed(2)}`).join(' '));
  console.log('| 基準 | 決定機/試合(両チーム) | うち得点 | 防がれた(GK) | 枠外 | その他 | 試合ごとの最少〜最多 | 0本の試合 | 得点が決定機でない(得点の追加分) |');
  for (const lv of LEVELS) {
    const per = games.map((g) => g.filter((s) => s[0] >= lv || s[1] === 'g'));
    const flat = per.flat(), cnt = (r) => flat.filter((s) => s[1] === r).length;
    const counts = per.map((a) => a.length).sort((a, b) => a - b);
    const extra = games.flat().filter((s) => s[1] === 'g' && s[0] < lv).length;
    console.log(`| ${lv} | ${avg(flat.length)} | ${avg(cnt('g'))} | ${avg(cnt('s'))} | ${avg(cnt('m'))} | ${avg(cnt('o'))} | ${counts[0]}〜${counts[N - 1]}（中央${counts[N >> 1]}） | ${counts.filter((c) => c === 0).length} | ${avg(extra)} |`);
  }
} else {
  const n = +process.argv[2], s0 = +process.argv[3], out = process.argv[4], games = [];
  for (let q = 0; q < n; q++) {
    // 標準どうし: 同じ陣形・能力10・指示なし・既定の規定（標準の測定と同じ。tools/batch.js 系）
    const m = createMatch(sampleInput(s0 + q, { home: '4-4-2', away: '4-4-2' })); run(m);
    const log = m.log, shots = [];
    log.forEach((e, i) => {
      if (e[1] !== EV.SHOT) return;
      let res = 'o';
      for (let j = i + 1; j < log.length && log[j][0] - e[0] < 200; j++) {
        const t = log[j][1];
        if (t === EV.GOAL) { if (!log[j][5] && log[j][2] === e[2] && log[j][3] === e[3]) res = 'g'; break; }
        if (t === EV.SAVE) { res = 's'; break; }
        if (t === EV.MISS) { res = 'm'; break; }
        if (t === EV.SHOT || t === EV.RESTART || t === EV.OUT) break;
      }
      shots.push([e[4], res, e[7] ?? 0]);
    });
    games.push(shots);
  }
  writeFileSync(out, JSON.stringify(games));
}
