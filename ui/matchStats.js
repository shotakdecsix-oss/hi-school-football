import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {PlayerLabel} from './playerLabel.js';
import {expandStats,displayStats} from '../sim/matchStats.js';
import {slotPositions} from '../sim/friendly.js';
import {tacticReadout} from '../sim/tacticReadout.js';
import {matchTimeLabel} from '../sim/matchClock.js';
import {NationFlag} from './nationFlag.js';

// 試合後データ（追J）。チーム比較・選手別の表・ヒートマップ。保存された要約（record.own.stats）か、試合直後の view.stats を渡す。
// 走行距離は現実の目安と並べず、チーム・選手どうしの比較に使う（エンジンの水準は現実より多め）。

const pct = n => `${Math.round(n * 100)}%`;
const km = m => (m / 1000).toFixed(1);
const TEAM_ROWS = [
  ['保持率', (a, b, S) => [S.poss[0], S.poss[1]], pct, true],
  ['パス（成功）', s => s.passes, (n, s) => `${n}（${pct(s.passPct)}）`],
  ['前進パス', s => s.fwd],
  ['シュート', s => s.shots],
  ['枠内シュート', s => s.sot],
  ['xG（得点見込み）', s => s.xg, n => n.toFixed(2)],
  ['クロス', s => s.cross],
  ['コーナー', s => s.corners],
  ['フリーキック', s => s.fk],
  ['ファウル', s => s.fouls],
  ['オフサイド', s => s.offs],
  ['警告 / 退場', s => s.yel + s.red, (n, s) => `${s.yel} / ${s.red}`],
  ['タックル（成功）', s => s.tkl, (n, s) => `${n}（${s.tklW}）`],
  ['空中戦（勝ち）', s => s.air, (n, s) => `${n}（${s.airW}）`],
  ['走行距離の合計', s => s.dist, n => `${km(n)} km`],
  ['スプリント回数', s => s.nspr],
];

function TeamTable({stats, names, rows = TEAM_ROWS, note = true}) {
  const [A, B] = stats.teams.map(t => t.stats);
  return html`<table class="stats-team" aria-label="チーム比較"><thead><tr><th>${names[0]}</th><th></th><th>${names[1]}</th></tr></thead><tbody>
    ${rows.map(([label, get, fmt = n => String(Math.round(n)), poss]) => {
      const [a, b] = poss ? get(A, B, stats) : [get(A), get(B)], total = a + b, ratio = total > 0 ? a / total : .5;
      return html`<tr><td class="stats-val">${fmt(a, A)}</td><th scope="row"><span>${label}</span><i class="stats-bar" aria-hidden="true"><b style=${`width:${(ratio * 100).toFixed(1)}%`}></b></i></th><td class="stats-val">${fmt(b, B)}</td></tr>`;
    })}
  </tbody></table>${note?html`<p class="muted stats-note">走行距離・スプリントは、チーム・選手どうしの比較に使ってください（エンジンの水準は現実より多めです）。</p>`:null}`;
}

// ピッチ図（105m×68m）に滞在時間の濃淡。heat は 20列×13行の秒数（列0＝そのチームの自陣ゴール側。右へ攻める）。
export function HeatPitch({heat, label}) {
  if (!heat) return html`<p class="muted">この選手のヒートマップは記録がありません</p>`;
  const W = 20, H = 13, cw = 105 / W, ch = 68 / H, mx = Math.max(...heat) || 1;
  const cells = heat.map((v, i) => v > 0 ? html`<rect x=${(i % W) * cw} y=${Math.floor(i / W) * ch} width=${cw + .02} height=${ch + .02} fill="#ff7a2f" fill-opacity=${(.08 + .87 * Math.sqrt(v / mx)).toFixed(2)}/>` : null);
  return html`<figure class="stats-heat-fig"><svg viewBox="-1 -1 107 70" role="img" aria-label=${`${label}の出没ゾーン`} preserveAspectRatio="xMidYMid meet">
    <rect x="0" y="0" width="105" height="68" fill="#145530"/>${cells}
    <g fill="none" stroke="#ffffffcc" stroke-width=".35"><rect x="0" y="0" width="105" height="68"/><path d="M52.5 0V68"/><circle cx="52.5" cy="34" r="9.15"/>
      <rect x="0" y="13.85" width="16.5" height="40.3"/><rect x="88.5" y="13.85" width="16.5" height="40.3"/><rect x="0" y="24.85" width="5.5" height="18.3"/><rect x="99.5" y="24.85" width="5.5" height="18.3"/></g>
    <text x="52.5" y="66.2" text-anchor="middle" font-size="3.6" fill="#ffffffcc">攻める向き →</text></svg>
    <figcaption>${label}　<small>濃い＝長く滞在</small></figcaption></figure>`;
}

function rowsFor(stats, input, k, persons) {
  const T = input.teams[k], formation = slotPositions(T.formation, T.shape);
  return stats.teams[k].players.map(p => {
    const slot = p.ref[0] === 's' ? +p.ref.slice(1) : -1, src = [...T.players, ...T.bench].find(q => q.id === p.id);
    return {...p, src, person: persons?.[p.id] || src, pos: slot >= 0 ? formation[slot] : '控え', order: slot >= 0 ? slot : 11 + p.tin / 1e7};
  }).sort((a, b) => a.order - b.order);
}

function PlayerTable({stats, input, k, persons, selected, onSelect}) {
  const rows = rowsFor(stats, input, k, persons);
  return html`<div class="stats-scroll"><table class="stats-players" aria-label="選手別"><thead><tr>
    <th>選手</th><th>分</th><th>走行<small>km</small></th><th>スプリント<small>回</small></th><th>パス<small>成功/本</small></th><th>シュート<small>(枠内)</small></th><th>xG</th><th>得点/A</th><th>タックル<small>成功/回</small></th><th>空中<small>勝/回</small></th><th>反則</th><th>カード</th><th>セーブ</th></tr></thead><tbody>
    <tr class=${selected === 'team' ? 'selected' : ''}><th scope="row"><button aria-pressed=${selected === 'team'} onClick=${() => onSelect('team')}>チーム全体</button></th><td></td><td>${km(stats.teams[k].stats.dist)}</td><td>${stats.teams[k].stats.nspr}</td><td colspan="9" class="muted">ヒートマップはチーム全員の合計</td></tr>
    ${rows.map(r => html`<tr class=${selected === r.id ? 'selected' : ''}><th scope="row"><button aria-pressed=${selected === r.id} onClick=${() => onSelect(r.id)}><span class="stats-pos">${r.pos}</span> <${PlayerLabel} player=${r.person} name=${`${r.src?.no ?? ''} ${r.src?.name ?? r.id}`} grade=${true}/></button></th>
      <td>${Math.round(r.m ?? r.min)}</td><td>${km(r.dist)}</td><td>${r.nspr}</td><td>${r.pasOk}/${r.pas}</td><td>${r.shots}${r.sot ? `(${r.sot})` : ''}</td><td>${r.xg ? r.xg.toFixed(2) : '–'}</td><td>${r.goals}/${r.ast}</td><td>${r.tklW}/${r.tkl}</td><td>${r.airW}/${r.air}</td><td>${r.fouls}</td><td>${r.red ? '退場' : r.yel ? '警告' : '–'}</td><td>${r.pos === 'GK' ? r.saves : '–'}</td></tr>`)}
  </tbody></table></div>`;
}

// sides: 選手別のチーム切り替えで名前の前に付ける語（サクセスは空にする）
export function MatchStatsDialog({stats: compact, input, names, persons, sides = ['自校', '相手'], nationIds, score, onClose}) {
  const ref = useRef(null), stats = displayStats(expandStats(compact));
  const [tab, setTab] = useState('チーム'), [k, setK] = useState(0), [sel, setSel] = useState('team');
  useEffect(() => { ref.current.showModal(); }, []);
  const rows = rowsFor(stats, input, k, persons), chosen = sel === 'team' ? null : rows.find(r => r.id === sel);
  const heat = sel === 'team' ? stats.teams[k].heat : chosen?.heat;
  const label = sel === 'team' ? `${names[k]}（全員）` : chosen ? `${chosen.src?.no ?? ''} ${chosen.src?.name ?? ''}　${Math.round(chosen.min)}分` : '';
  return html`<dialog ref=${ref} class=${'stats-dialog'+(nationIds?' national-stats-dialog':'')} aria-label="試合後データ" onCancel=${onClose}>
    ${nationIds?html`<div class="national-stats-score">${nationIds.map((id,i)=>html`<span><${NationFlag} id=${id} name=${names[i]}/> ${names[i]}</span>`)}
      <strong>${score?.join(' - ')}</strong></div>`:null}
    <div class="dialog-heading"><h2 tabIndex="-1" autofocus>試合後データ</h2><div class="match-tabs">${['チーム', '選手'].map(t => html`<button aria-pressed=${tab === t} onClick=${() => setTab(t)}>${t === 'チーム' ? 'チーム比較' : '選手別'}</button>`)}</div><button onClick=${onClose}>閉じる</button></div>
    ${tab === 'チーム' ? html`<div class="stats-body"><${TeamTable} stats=${stats} names=${names}/></div>` : html`<div class="stats-body stats-split">
      <div class="stats-left"><div class="match-tabs stats-teamtabs">${names.map((n, i) => html`<button aria-pressed=${k === i} onClick=${() => { setK(i); setSel('team'); }}>${sides[i]} ${n}</button>`)}</div>
        <${PlayerTable} stats=${stats} input=${input} k=${k} persons=${persons} selected=${sel} onSelect=${setSel}/></div>
      <aside class="stats-heat" aria-live="polite"><${HeatPitch} heat=${heat} label=${label}/></aside></div>`}
  </dialog>`;
}

// 試合中のスタッツパネル（観戦を止めない）。チーム比較は左右のバー、選手は自校だけ（並び替え可）、選手を選ぶとヒートマップ。
// 集計は試合開始から常に動いている（MatchSession が最初に有効にする）ので、開いた時点でも「ここまでの全部」が出る。
const LIVE_LABELS = ['保持率', 'シュート', 'xG（得点見込み）', 'パス（成功）', 'ファウル', 'コーナー', 'オフサイド'];
const LIVE_ROWS = LIVE_LABELS.map(l => TEAM_ROWS.find(r => r[0] === l));
const SORTS = {pos: ['出場順', null], dist: ['走行', r => r.dist], pas: ['パス', r => r.pas], shots: ['シュート', r => r.shots], tkl: ['タックル', r => r.tkl]};
export function MatchTacticReadout({input, events, ownStats, tick, finished=true}) {
  const {line,press}=tacticReadout(input,events,ownStats,tick);
  if(!line.length&&!press)return null;
  const pressLabel=press?.changed?'途中変更あり':[
    press?.zone>0?'敵陣から':press?.zone<0?'自陣から':null,
    press?.power>0?'強め':press?.power<0?'弱め':null,
  ].filter(Boolean).join('・');
  return html`<section class="match-tactic-readout" aria-label="チーム指示と試合記録">
    <h3>チーム指示と試合記録</h3>
    ${line.map(({height,ticks})=>html`<div key=${height}><b>ライン ${height>0?'高め':'低め'}</b> · 指示中の相手オフサイド ${ticks.length}回
      ${ticks.length?html`<small>（${ticks.length>3?'直近 ':''}${ticks.slice(-3).map(t=>matchTimeLabel(input.rules,events,t)).join('、')}）</small>`:null}</div>`)}
    ${press?html`<div><b>プレス（${pressLabel}）</b> · ${press.tackles===null||press.interceptions===null?'集計なし':html`成功タックル ${press.tackles}回 ／ インターセプト ${press.interceptions}回 <small>（${finished?'試合全体':'試合開始からここまで'}）</small>`}</div>`:null}
  </section>`;
}

export function LiveStats({load, tick, finished, input, names, persons, events}) {
  const [data, setData] = useState(null), [sort, setSort] = useState('pos'), [sel, setSel] = useState(null), last = useRef(0), seq = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (data && !finished && now - last.current < 2500) return;
    last.current = now; const n = ++seq.current;
    load().then(c => { if (n === seq.current) setData(displayStats(expandStats(c))); }).catch(() => {});
  }, [tick, finished]);
  if (!data) return html`<p class="muted">集計を読み込み中…</p>`;
  let rows = rowsFor(data, input, 0, persons);
  const get = SORTS[sort][1]; if (get) rows = rows.slice().sort((a, b) => get(b) - get(a));
  const chosen = rows.find(r => r.id === sel);
  return html`<div class="live-stats">
    ${events?html`<${MatchTacticReadout} input=${input} events=${events} ownStats=${data.teams[0].stats} tick=${tick} finished=${finished}/>`:null}
    <${TeamTable} stats=${data} names=${names} rows=${LIVE_ROWS} note=${false}/>
    <p class="muted stats-note">試合開始からの集計です。${finished ? '（試合終了）' : ''}</p>
    <div class="live-sort" role="group" aria-label="選手の並び替え">${Object.entries(SORTS).map(([k, [label]]) => html`<button aria-pressed=${sort === k} onClick=${() => setSort(k)}>${label}</button>`)}</div>
    <div class="stats-scroll"><table class="stats-players live-players" aria-label="自校の選手"><thead><tr><th>選手</th><th>走行<small>km</small></th><th>パス<small>成功/本</small></th><th>シュート</th><th>タックル<small>成功/回</small></th></tr></thead><tbody>
      ${rows.map(r => html`<tr class=${sel === r.id ? 'selected' : ''}><th scope="row"><button aria-pressed=${sel === r.id} onClick=${() => setSel(sel === r.id ? null : r.id)}><span class="stats-pos">${r.pos}</span> ${r.src?.no ?? ''} ${r.src?.name ?? ''}</button></th><td>${km(r.dist)}</td><td>${r.pasOk}/${r.pas}</td><td>${r.shots}</td><td>${r.tklW}/${r.tkl}</td></tr>`)}
    </tbody></table></div>
    ${chosen ? html`<${HeatPitch} heat=${chosen.heat} label=${`${chosen.src?.no ?? ''} ${chosen.src?.name ?? ''}　${Math.round(chosen.min)}分`}/>` : html`<p class="muted">選手をタップするとヒートマップが出ます</p>`}</div>`;
}
