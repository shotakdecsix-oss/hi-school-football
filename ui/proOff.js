// 季の総括とオフ（B109 P2）: ① 総括 → ② 引退と契約 → ③ 加入 → 新しい季。選んでいる間は保存しない（確定で一度に進む）。
import { html, useState, useMemo } from './vendor/preact-htm.js';
import { yearPreview, startNextSeason, planSquad } from '../sim/pro/season.js';
import { marketOf } from '../sim/pro/market.js';
import { yen, MISS_BY, WARN_AT } from '../sim/pro/finance.js';
import { listProGraduates } from '../sim/pro/roster.js';
import { divisionName, SQUAD_SIZE, CONTRACT_YEARS } from '../sim/pro/consts.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { Source } from './proSetup.js';
import { Help, Gauge, Dot, Budget } from './proParts.js';
import { Portrait } from './portrait.js';
import { LineIcon } from './lineIcon.js';
import { POSITION_NAMES } from './successText.js';
import { HeadRow, TabRow } from './bars.js';

function Summary({ off, state, onNext }) {
  const s = off.summary, move = Math.sign(s.to - s.level);
  const moved = (from, to) => off.moves.filter((m) => m.from === from && m.to === to);
  const Names = ({ list }) => list.map((m) => html`<span class=${m.name === state.club.name ? 'pro-chip own' : 'pro-chip'}><${Dot} name=${m.name}/>${m.name}</span>`);
  const f = off.finance, top = Math.max(f.income.total, f.spent, 1);
  const bar = (label, value, kind) => html`<div class=${`pro-bar ${kind}`}><span>${label}</span><i><i style=${{ width: `${(value / top) * 100}%` }}/></i><b>${yen(value)}</b></div>`;
  return html`<${HeadRow} main=${html`<button class="primary pro-go" onClick=${onNext}>オフへ ▶</button>`}><strong>${state.club.name}</strong><span>${s.season}季目の総括</span></${HeadRow}>
    <div class="sx-body sx-two"><section class="card pro-next">
      <h2>${s.rank === 1 ? html`<${LineIcon} name="cups"/> ` : null}${divisionName(s.level)} ${s.rank}位</h2>
      ${move ? html`<p class=${`pro-mark m${move}`}>${move > 0 ? '⬆ 昇格' : '⬇ 降格'} → ${divisionName(s.to)}</p>` : null}
      <div class="pro-wdl" aria-label=${`${s.win}勝${s.draw}分${s.loss}敗`}>${[['win', 1, '勝'], ['draw', 0, '分'], ['loss', -1, '敗']].map(([k, m, word]) => (s[k] ? html`<span class=${`pro-mark m${m}`} style=${{ flex: s[k] }}>${s[k]}${word}</span>` : null))}</div>
      <p>得点 ${s.gf}・失点 ${s.ga}${s.scorer ? html`<br/>得点王 ${s.scorer[0]} ${s.scorer[1]}` : null}</p>
      ${s.cups?.length ? html`<p class="pro-cups"><${LineIcon} name="cups"/> ${s.cups.map((c) => html`<span class="pro-chip">${c.name} <b>${c.status === '優勝' ? '🏆優勝' : c.status === '敗退' ? `${c.reached}敗退` : c.status}</b></span>`)}</p>` : null}
      <p><${LineIcon} name="target"/> ${f.target}位以内 <span class=${`pro-mark m${f.rank <= f.target ? 1 : f.missed ? -1 : 0}`}>${f.rank <= f.target ? '達成' : f.missed ? '大きく未達' : '未達'}</span>
        ${f.warn ? html` <b class="pro-mark m-1">⚠ 警告</b>` : null}</p>
      ${state.history?.length ? html`<p class="pro-history">${[...state.history, s].slice(-8).map((h) => html`<span title=${`${h.season}季目`}>J${4 - h.level}<b>${h.rank}</b></span>`)}</p>` : null}</section>
    <section class="card"><h3><${LineIcon} name="wallet"/> 収支 <${Help}>収入は分配金・入場料・スポンサーとカップ戦の賞金（勝った段階ごと）。順位と人気で増減し、部は翌季のものです。余りの半分を翌季へ持ち越します（上限は翌季の部の基準収入の1割）。使った額が予算を超えた分は翌季の予算から引きます。降格すると、年俸は部の相場の比で動きます（降格は約3分の1、昇格は約3倍）。目標より${MISS_BY}位以上下が${WARN_AT}季続くと警告（解任なし）。<//></h3>
      ${bar('分配', f.income.share, 'in')}${bar('入場', f.income.gate, 'in')}${bar('協賛', f.income.sponsor, 'in')}${f.income.cup ? bar('賞金', f.income.cup, 'in') : null}${bar('支出', f.spent, 'out')}
      <p>人気 ${f.popFrom} → <b>${f.pop}</b> ${f.pop > f.popFrom ? '⬆' : f.pop < f.popFrom ? '⬇' : ''}</p>
      ${off.cut ? html`<p>⬇ 降格で年俸 −${yen(off.cut)}</p>` : null}${off.rise ? html`<p>⬆ 昇格で年俸 ＋${yen(off.rise)}</p>` : null}
      <p>翌季へ持ち越し ${yen(f.carry)}</p>
      <p class="pro-nextbudget">来季の予算 <b>${yen(f.budget)}</b>${f.over ? html` <small>⚠ 超過 −${yen(f.over)}</small>` : null}</p>
      ${[[3, 2], [2, 1]].map(([up, low]) => html`<h3>J${4 - up} ⇄ J${4 - low}</h3>
      <p class="pro-moves">⬆ <${Names} list=${moved(low, up)}/></p><p class="pro-moves">⬇ <${Names} list=${moved(up, low)}/></p>`)}
      <h3><${LineIcon} name="cups"/> 優勝</h3><p class="pro-moves">${[3, 2, 1].map((l) => html`<span class="pro-chip">J${4 - l} <${Dot} name=${off.champions[l]}/>${off.champions[l]}</span>`)}</p></section></div>`;
}
const Row = ({ p, children }) => html`<div class="pro-off-row"><${Portrait} player=${p} size=${28}/><span>${p.name.join(' ')} <small>${p.play.mainPosition} ${ageOn(p.born, 0)}</small></span><${Gauge} ovr=${overall(p)}/>${children}</div>`;
function Contracts({ off, plan, release, onRelease, onBack, onNext }) {
  const expired = off.players.filter((p) => off.expired.includes(p.id));
  const toggle = (id) => onRelease(release.includes(id) ? release.filter((x) => x !== id) : [...release, id]);
  const committed = off.players.filter((p) => !release.includes(p.id)).reduce((n, p) => n + p.salary, 0);
  return html`<${HeadRow} back=${html`<button onClick=${onBack}>戻る</button>`} main=${html`<button class="primary" onClick=${onNext}>次へ ▶</button>`}>
      <strong>引退と契約</strong><span>空き ${off.retired.length + release.length}</span></${HeadRow}>
    <div class="sx-body"><section class="card sx-alumni">
    <${Budget} used=${committed} budget=${plan.budget}/>
    ${off.retired.length ? html`<h3>👋 引退 ${off.retired.length}</h3><div class="sx-alumni-list">${off.retired.map((p) => html`<${Row} key=${p.id} p=${p}/>`)}</div>` : null}
    <h3><${LineIcon} name="report"/> 契約満了 ${expired.length} <${Help}>更新（+${CONTRACT_YEARS}季・年俸は能力と年齢で変わる）か放出を選びます。金額は更新後の年俸です。予算を超えても更新できますが、超えた分は次の季の予算から引かれます。全員1歳増え、能力は伸びたり落ちたりした後の値です。<//></h3>
    <div class="sx-alumni-list">${expired.map((p) => html`<${Row} key=${p.id} p=${p}><b class="pro-yen">${yen(p.salary)}</b>
      <button class="pro-keep" aria-pressed=${release.includes(p.id)} onClick=${() => toggle(p.id)}>${release.includes(p.id) ? '放出' : '更新'}</button><//>`)}</div></section></div>`;
}
const JOIN_TABS = [['grads', '🎓 卒業生'], ['free', '自由契約'], ['transfer', '他クラブ']];
const GROUPS = { GK: ['GK'], DF: ['CB', 'LB', 'RB'], MF: ['DM', 'CM', 'AM'], FW: ['LW', 'RW', 'FW'] };
function Join({ state, off, market, choice, plan, onChoice, onBack, onStart }) {
  const [entry, setEntry] = useState(null), [picking, setPicking] = useState(false), [tab, setTab] = useState('free'), [group, setGroup] = useState('');
  const { sign, buy } = choice, count = sign.length + buy.length;
  const rows = useMemo(() => (entry ? listProGraduates(entry.state, state) : []), [entry]);
  const key = (school, id) => `${school.meta.seed}:${id}`;
  const chosen = new Set(sign.map((x) => key(x.school, x.id)));
  // 足したあとの残りが0以上のときだけ選べる（外すのはいつでも）
  const fits = (next) => count < plan.open && planSquad(state, off, { ...choice, ...next }, market).left >= 0;
  const toggleGrad = (id) => { const k = key(entry.state, id);
    if (chosen.has(k)) onChoice({ sign: sign.filter((x) => key(x.school, x.id) !== k) });
    else onChoice({ sign: [...sign, { school: entry.state, id }] }); };
  const toggleBuy = (id) => onChoice({ buy: buy.includes(id) ? buy.filter((x) => x !== id) : [...buy, id] });
  if (picking) return html`<${Source} title="🎓 高校のセーブ" onBack=${() => setPicking(false)} onOpen=${(e) => { setEntry(e); setPicking(false); }}/>`;
  const offers = market.filter((o) => (tab === 'free') === !o.from && (!group || GROUPS[group].includes(o.player.play.mainPosition)))
    .sort((a, b) => overall(b.player) - overall(a.player));
  const over = count > 0 && plan.left < 0;
  return html`<${HeadRow} back=${html`<button onClick=${onBack}>戻る</button>`} right=${html`<small class="bar-state">${over ? '⚠ 予算超え' : `＋ 新人 ${plan.rookies}`}</small>`}
      main=${html`<button class="primary" disabled=${over} onClick=${onStart}>▶ 新しい季へ</button>`}>
      <strong><${LineIcon} name="transfer"/> 加入 ${count}/${plan.open}</strong><${Help}>タップで獲得。上の金額が年俸、＋は移籍金です。予算を超える獲得はできません。卒業生はプロ入り時の年齢と能力で、同じ人は1回だけ（高校のデータは変わりません）。残りの空きは架空の新人で${SQUAD_SIZE}人にします（新人の年俸も予算に入ります）。市場の選手はすべて架空です。<//></${HeadRow}>
    <div class="sx-body"><section class="card sx-alumni">
    <${Budget} used=${plan.salaries + plan.fees} budget=${plan.budget}/>
    ${plan.open === 0 ? html`<p class="inline-notice">空きがない。前の画面で放出</p>` : null}
    <${TabRow} label="加入の種類" current=${tab} onSelect=${setTab} items=${JOIN_TABS.map(([id, label]) => ({ id, label }))}>
      ${tab === 'grads' ? html`<button onClick=${() => setPicking(true)}>探す</button>`
        : html`<select aria-label="位置" value=${group} onChange=${(e) => setGroup(e.currentTarget.value)}><option value="">全位置</option>${Object.keys(GROUPS).map((g) => html`<option value=${g}>${g}</option>`)}</select>`}</${TabRow}>
    ${tab === 'grads' ? (entry ? (rows.length ? html`<div class="sx-alumni-list">${rows.map((r) => { const on = chosen.has(key(entry.state, r.id));
        return html`<button key=${r.id} class="sx-alumnus" aria-pressed=${on} disabled=${!on && !fits({ sign: [...sign, { school: entry.state, id: r.id }] })} onClick=${() => toggleGrad(r.id)}>
        <${Portrait} player=${{ name: r.name, face: r.face, play: { cond: { form: 0 } } }} size=${40}/>
        <span><b>${r.name.join(' ')}</b> <small>${r.position} ${r.age}歳</small><${Gauge} ovr=${r.ovr}/></span></button>`; })}</div>`
        : html`<p class="inline-notice">獲得できる卒業生がいません</p>`) : null)
      : html`<div class="sx-alumni-list">${offers.map(({ player: p, salary, fee, from }) => { const on = buy.includes(p.id);
        return html`<button key=${p.id} class="sx-alumnus" aria-pressed=${on} disabled=${!on && !fits({ buy: [...buy, p.id] })} onClick=${() => toggleBuy(p.id)}>
        <${Portrait} player=${p} size=${40}/>
        <span><b>${p.name.join(' ')}</b> <small title=${POSITION_NAMES[p.play.mainPosition]}>${p.play.mainPosition} ${ageOn(p.born, 0)}</small><${Gauge} ovr=${overall(p)}/>
          <small>${from ? html`<${Dot} name=${from}/>` : null}${yen(salary)}${fee ? ` ＋${yen(fee)}` : ''}</small></span></button>`; })}</div>`}</section></div>`;
}
export function Offseason({ state, onStart }) {
  const off = useMemo(() => yearPreview(state), [state]);
  const market = useMemo(() => marketOf(state, off), [off]);
  const [step, setStep] = useState('summary'), [choice, setChoice] = useState({ release: [], sign: [], buy: [] });
  const plan = useMemo(() => planSquad(state, off, choice, market), [off, choice]);
  const update = (patch) => setChoice((c) => ({ ...c, ...patch }));
  if (step === 'summary') return html`<${Summary} off=${off} state=${state} onNext=${() => setStep('contracts')}/>`;
  // 放出を変えたら、獲得の選択はやり直す（空きと予算が変わる）
  if (step === 'contracts') return html`<${Contracts} off=${off} plan=${plan} release=${choice.release} onRelease=${(release) => setChoice({ release, sign: [], buy: [] })}
    onBack=${() => setStep('summary')} onNext=${() => setStep('join')}/>`;
  return html`<${Join} state=${state} off=${off} market=${market} choice=${choice} plan=${plan} onChoice=${update} onBack=${() => setStep('contracts')}
    onStart=${() => onStart(() => startNextSeason(state, choice))}/>`;
}
