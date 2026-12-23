// 試合中の「指示と要求」パネル。個人指示・今節の要求と、主人公の途中経過の数字（試合の統計）を見せる。
// 個人指示は試合中も変えられる（session.instr → 入力の changes に type:'instr'。docs/log/2026-12-02_Claude-success_第8回_…）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { expandStats } from '../sim/matchStats.js';
import { slotPositions } from '../sim/friendly.js';
import { HERO_ID, overall } from '../sim/success/player.js';
import { SCENES } from '../sim/success/scenes.js';
import { REQUEST_TEXT, ability } from './successText.js';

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
    ['出場', `${Math.round(row.min)}分`], ['シュート', `${row.shots}（枠内${Math.max(row.sot, row.goals)}）`], ['得点・アシスト', `${row.goals}・${row.ast}`],
    ['奪う・インターセプト', `${row.tklW + row.int}`], ['パス', `${row.pasOk}/${row.pas}（${pct(row.pasOk, row.pas)}）`], ['キーパス', `${row.key}`],
  ];
}
const SEGMENTS = [['stay', '位置どり', ['後ろに残る', '指示なし', '前に残る']], ['shoot', '仕掛け', ['つなぐ', '指示なし', '撃つ']], ['free', '動き', ['持ち場を守る', '指示なし', '自由に動く']]];
// 編集中の指示を、エンジンへ渡す形に（指示なしの項目は入れない。何も無ければ null）
export function instrDraft(draft) {
  const o = {};
  for (const k of ['stay', 'shoot', 'free']) if (draft[k]) o[k] = draft[k];
  if (draft.mark !== undefined) o.mark = draft.mark;
  return Object.keys(o).length ? o : null;
}
// 試合中の個人指示の変更。出場中の主人公だけ。例外（不正な値など）は画面に出す
function InstrEditor({ instr, heroState, opponent, onChange }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(instr ?? {}), [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState('');
  const positions = slotPositions(opponent.formation);
  if (heroState === 'off') return html`<p class="muted" role="status">主人公は退きました。入った選手の個人指示は「指示なし」に戻っています（指示は交代した選手に引き継がれません）。</p>`;
  if (heroState !== 'on') return html`<p class="muted">主人公が出場すると、ここから指示を変えられます。</p>`;
  const set = (key, v) => { const next = { ...draft }; if (v === undefined) delete next[key]; else next[key] = v; setDraft(next); setDone(''); };
  const apply = async () => {
    setBusy(true); setError(''); setDone('');
    try { await onChange(instrDraft(draft)); setDone('指示を変えました。この続きから効きます。'); setOpen(false); }
    catch (e) { setError(e.message || '指示を変えられませんでした'); }
    finally { setBusy(false); }
  };
  if (!open) return html`<div><button onClick=${() => { setDraft(instr ?? {}); setError(''); setOpen(true); }}>試合中の個人指示を変える</button>${done ? html`<p class="muted" role="status">${done}</p>` : null}
    <p class="muted">指示を替えた選手が交代すると、入る控えは指示なしに戻ります。</p></div>`;
  return html`<div class="sx-instr"><h3>個人指示を変える</h3>
    ${SEGMENTS.map(([key, name, labels]) => html`<div class="sx-seg" role="group" aria-label=${name}><span>${name}</span>${[-1, 0, 1].map((v, i) => html`<button aria-pressed=${(draft[key] ?? 0) === v} onClick=${() => set(key, v || undefined)}>${labels[i]}</button>`)}</div>`)}
    <label>マンマーク<select value=${draft.mark ?? ''} onChange=${(e) => set('mark', e.currentTarget.value === '' ? undefined : +e.currentTarget.value)}><option value="">指示なし</option>
      ${opponent.starters.map((p, i) => (i ? html`<option value=${i}>${positions[i]} ${p.name.join(' ')}（${ability(overall(p))}）</option>` : null))}</select></label>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    <div class="sx-next"><button onClick=${() => setOpen(false)} disabled=${busy}>やめる</button><button class="primary" onClick=${apply} disabled=${busy}>${busy ? '反映中…' : 'この指示に変える'}</button></div>
    <p class="muted">指示を替えた選手が交代すると、入る控えは指示なしに戻ります。</p></div>`;
}
export function HeroLive({ load, tick, finished, prepared, instr = prepared.instr, heroState, onInstr }) {
  const [data, setData] = useState(null), last = useRef(0), seq = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (data && !finished && now - last.current < 2500) return;
    last.current = now; const n = ++seq.current;
    load().then((c) => { if (n === seq.current) setData(expandStats(c)); }).catch(() => {});
  }, [tick, finished]);
  const opp = prepared.lineups[1], markName = instr?.mark !== undefined ? slotPositions(opp.formation)[instr.mark] + ' ' + opp.starters[instr.mark].name.join(' ') : '';
  const words = instrWords(instr, markName), nums = heroNumbers(data);
  return html`<div class="sx-live"><p><span class="eyebrow">個人指示</span> ${words.length ? words.join('・') : '指示なし'}</p>
    ${onInstr && !finished ? html`<${InstrEditor} key=${JSON.stringify(instr)} instr=${instr} heroState=${heroState} opponent=${opp} onChange=${onInstr}/>` : null}
    <p><span class="eyebrow">今節の要求</span> <strong>${SCENES[prepared.request.match].name}</strong><br/><small>${REQUEST_TEXT[prepared.request.match]}</small></p>
    ${nums ? html`<table class="sx-live-table" aria-label="主人公の途中経過"><tbody>${nums.map(([k, v]) => html`<tr><th scope="row">${k}</th><td>${v}</td></tr>`)}</tbody></table>`
      : html`<p class="muted">${data ? '主人公はまだ出ていません。' : '集計を読み込み中…'}</p>`}</div>`;
}
