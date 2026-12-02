// 試合中の「指示と要求」パネル（読むだけ）。個人指示・今節の要求と、主人公の途中経過の数字（試合の統計）を見せる。
// 試合中に指示を変えるボタンは、エンジンが changes の type:'instr' に対応してから足す（docs/log/2026-12-02_Claude-success_エンジンへの依頼_試合中の個人指示と吹き出し.md）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { expandStats } from '../sim/matchStats.js';
import { slotPositions } from '../sim/friendly.js';
import { HERO_ID } from '../sim/success/player.js';
import { SCENES } from '../sim/success/scenes.js';
import { REQUEST_TEXT } from './successText.js';

const INSTR_LABEL = {
  stay: [['stay', -1, '後ろに残る'], ['stay', 1, '前に残る']],
  shoot: [['shoot', -1, 'つなぐ'], ['shoot', 1, '撃つ']],
  free: [['free', 1, '自由に動く']],
};
// 個人指示を短い言葉に（指示なしは空）
export function instrWords(instr, markName) {
  if (!instr) return [];
  const out = [];
  for (const list of Object.values(INSTR_LABEL)) for (const [k, v, label] of list) if (instr[k] === v) out.push(label);
  if (instr.mark !== undefined) out.push(`マンマーク ${markName ?? ''}`.trim());
  return out;
}
const pct = (a, b) => (b > 0 ? `${Math.round(100 * a / b)}%` : '–');
// 主人公の途中経過（試合の統計の行）。出ていなければ null
export function heroNumbers(stats) {
  const row = stats?.teams?.[0]?.players?.find((p) => p.id === HERO_ID);
  if (!row || !(row.min > 0)) return null;
  return [
    ['出場', `${Math.round(row.min)}分`], ['シュート', `${row.shots}（枠内${row.sot}）`], ['得点・アシスト', `${row.goals}・${row.ast}`],
    ['奪う・インターセプト', `${row.tklW + row.int}`], ['パス', `${row.pasOk}/${row.pas}（${pct(row.pasOk, row.pas)}）`], ['キーパス', `${row.key}`],
  ];
}
export function HeroLive({ load, tick, finished, prepared }) {
  const [data, setData] = useState(null), last = useRef(0), seq = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (data && !finished && now - last.current < 2500) return;
    last.current = now; const n = ++seq.current;
    load().then((c) => { if (n === seq.current) setData(expandStats(c)); }).catch(() => {});
  }, [tick, finished]);
  const opp = prepared.lineups[1], markName = prepared.instr?.mark !== undefined ? slotPositions(opp.formation)[prepared.instr.mark] + ' ' + opp.starters[prepared.instr.mark].name.join(' ') : '';
  const words = instrWords(prepared.instr, markName), nums = heroNumbers(data);
  return html`<div class="sx-live"><p><span class="eyebrow">個人指示</span> ${words.length ? words.join('・') : '指示なし'}</p>
    <p><span class="eyebrow">今節の要求</span> <strong>${SCENES[prepared.request.match].name}</strong><br/><small>${REQUEST_TEXT[prepared.request.match]}</small></p>
    ${nums ? html`<table class="sx-live-table" aria-label="主人公の途中経過"><tbody>${nums.map(([k, v]) => html`<tr><th scope="row">${k}</th><td>${v}</td></tr>`)}</tbody></table>`
      : html`<p class="muted">${data ? '主人公はまだ出ていません。' : '集計を読み込み中…'}</p>`}
    <p class="muted">試合中の指示の変更は、エンジンの対応後に入ります。</p></div>`;
}
