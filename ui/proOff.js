// 季の総括とオフ（B109 P2）: ① 総括 → ② 引退と契約 → ③ 加入 → 新しい季。選んでいる間は保存しない（確定で一度に進む）。
import { html, useState, useMemo } from './vendor/preact-htm.js';
import { yearPreview, startNextSeason } from '../sim/pro/season.js';
import { listProGraduates } from '../sim/pro/roster.js';
import { divisionName, SQUAD_SIZE, CONTRACT_YEARS } from '../sim/pro/consts.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { Source } from './proSetup.js';
import { Help, Gauge, Dot } from './proParts.js';
import { Portrait } from './portrait.js';
import { LineIcon } from './lineIcon.js';

function Summary({ off, state, onNext }) {
  const s = off.summary, move = Math.sign(s.to - s.level);
  const moved = (from, to) => off.moves.filter((m) => m.from === from && m.to === to);
  const Names = ({ list }) => list.map((m) => html`<span class=${m.name === state.club.name ? 'pro-chip own' : 'pro-chip'}><${Dot} name=${m.name}/>${m.name}</span>`);
  return html`<div class="sx-body sx-two"><section class="card pro-next">
      <span class="eyebrow">${s.season}季目</span>
      <h2>${s.rank === 1 ? html`<${LineIcon} name="cups"/> ` : null}${divisionName(s.level)} ${s.rank}位</h2>
      ${move ? html`<p class=${`pro-mark m${move}`}>${move > 0 ? '⬆ 昇格' : '⬇ 降格'} → ${divisionName(s.to)}</p>` : null}
      <div class="pro-wdl" aria-label=${`${s.win}勝${s.draw}分${s.loss}敗`}>${[['win', 1, '勝'], ['draw', 0, '分'], ['loss', -1, '敗']].map(([k, m, word]) => (s[k] ? html`<span class=${`pro-mark m${m}`} style=${{ flex: s[k] }}>${s[k]}${word}</span>` : null))}</div>
      <p>得点 ${s.gf}・失点 ${s.ga}${s.scorer ? html`<br/>得点王 ${s.scorer[0]} ${s.scorer[1]}` : null}</p>
      ${state.history?.length ? html`<p class="pro-history">${[...state.history, s].slice(-8).map((h) => html`<span title=${`${h.season}季目`}>J${4 - h.level}<b>${h.rank}</b></span>`)}</p>` : null}
      <button class="primary pro-go" onClick=${onNext}>オフへ ▶</button></section>
    <section class="card">${[[3, 2], [2, 1]].map(([up, low]) => html`<h3>J${4 - up} ⇄ J${4 - low}</h3>
      <p class="pro-moves">⬆ <${Names} list=${moved(low, up)}/></p><p class="pro-moves">⬇ <${Names} list=${moved(up, low)}/></p>`)}
      <h3><${LineIcon} name="cups"/> 優勝</h3><p class="pro-moves">${[3, 2, 1].map((l) => html`<span class="pro-chip">J${4 - l} <${Dot} name=${off.champions[l]}/>${off.champions[l]}</span>`)}</p></section></div>`;
}
const Row = ({ p, children }) => html`<div class="pro-off-row"><${Portrait} player=${p} size=${28}/><span>${p.name.join(' ')} <small>${p.play.mainPosition} ${ageOn(p.born, 0)}</small></span><${Gauge} ovr=${overall(p)}/>${children}</div>`;
function Contracts({ off, release, onRelease, onBack, onNext }) {
  const expired = off.players.filter((p) => off.expired.includes(p.id));
  const toggle = (id) => onRelease(release.includes(id) ? release.filter((x) => x !== id) : [...release, id]);
  return html`<div class="sx-body"><section class="card sx-alumni">
    ${off.retired.length ? html`<h3>👋 引退 ${off.retired.length}</h3><div class="sx-alumni-list">${off.retired.map((p) => html`<${Row} key=${p.id} p=${p}/>`)}</div>` : null}
    <h3><${LineIcon} name="report"/> 契約満了 ${expired.length} <${Help}>更新（+${CONTRACT_YEARS}季）か放出を選びます。全員1歳増え、能力は伸びたり落ちたりした後の値です。<//></h3>
    <div class="sx-alumni-list">${expired.map((p) => html`<${Row} key=${p.id} p=${p}>
      <button class="pro-keep" aria-pressed=${release.includes(p.id)} onClick=${() => toggle(p.id)}>${release.includes(p.id) ? '放出' : '更新'}</button><//>`)}</div>
    <div class="sx-next"><span>空き ${off.retired.length + release.length}</span><button onClick=${onBack}>戻る</button><button class="primary" onClick=${onNext}>次へ ▶</button></div></section></div>`;
}
function Join({ state, open, sign, onSign, onBack, onStart }) {
  const [entry, setEntry] = useState(null), [picking, setPicking] = useState(false);
  const rows = useMemo(() => (entry ? listProGraduates(entry.state, state) : []), [entry]);
  const key = (school, id) => `${school.meta.seed}:${id}`;
  const chosen = new Set(sign.map((x) => key(x.school, x.id)));
  const toggle = (id) => { const k = key(entry.state, id);
    onSign(chosen.has(k) ? sign.filter((x) => key(x.school, x.id) !== k) : sign.length < open ? [...sign, { school: entry.state, id }] : sign); };
  if (picking) return html`<${Source} title="🎓 高校のセーブ" onBack=${() => setPicking(false)} onOpen=${(e) => { setEntry(e); setPicking(false); }}/>`;
  return html`<div class="sx-body"><section class="card sx-alumni">
    <h2><${LineIcon} name="transfer"/> 加入 ${sign.length}/${open} <${Help}>プロ入りした卒業生（高卒・大学経由）を、プロ入りした時の年齢と能力で獲得できます。同じ人は1回だけ。高校のデータは変わりません。残りの空きは架空の新人で${SQUAD_SIZE}人にします。移籍市場は今後の更新で追加します。<//></h2>
    <button onClick=${() => setPicking(true)} disabled=${!open}>🎓 卒業生を探す</button>
    ${entry ? (rows.length ? html`<div class="sx-alumni-list">${rows.map((r) => html`<button key=${r.id} class="sx-alumnus" aria-pressed=${chosen.has(key(entry.state, r.id))} onClick=${() => toggle(r.id)}>
      <${Portrait} player=${{ name: r.name, face: r.face, play: { cond: { form: 0 } } }} size=${40}/>
      <span><b>${r.name.join(' ')}</b> <small>${r.position} ${r.age}歳</small><${Gauge} ovr=${r.ovr}/></span></button>`)}</div>`
      : html`<p class="inline-notice">獲得できる卒業生がいません</p>`) : null}
    <div class="sx-next"><span>🎓 ${sign.length} ＋ 新人 ${open - sign.length}</span><button onClick=${onBack}>戻る</button>
      <button class="primary" onClick=${onStart}>▶ 新しい季へ</button></div></section></div>`;
}
export function Offseason({ state, onStart }) {
  const off = useMemo(() => yearPreview(state), [state]);
  const [step, setStep] = useState('summary'), [release, setRelease] = useState([]), [sign, setSign] = useState([]);
  const open = off.retired.length + release.length;
  if (step === 'summary') return html`<${Summary} off=${off} state=${state} onNext=${() => setStep('contracts')}/>`;
  if (step === 'contracts') return html`<${Contracts} off=${off} release=${release} onRelease=${(r) => { setRelease(r); setSign((s) => s.slice(0, off.retired.length + r.length)); }}
    onBack=${() => setStep('summary')} onNext=${() => setStep('join')}/>`;
  return html`<${Join} state=${state} open=${open} sign=${sign} onSign=${setSign} onBack=${() => setStep('contracts')}
    onStart=${() => onStart(() => startNextSeason(state, { release, sign }))}/>`;
}
