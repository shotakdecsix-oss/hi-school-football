import {PlayerCard,usePlayerPreview,PlayerPreviewDialog} from './playerCard.js';
import {FormationPreview} from './formationPreview.js';
// ホーム・名簿・先発と戦術・順位表。
import { html, useState } from './vendor/preact-htm.js';
import { ROUNDS, divisionName, divisionOf, BENCH_MAX } from '../sim/pro/consts.js';
import { nextFixture, tableOf, ownRank, autoSetup } from '../sim/pro/state.js';
import { cupFixture, cupName } from '../sim/pro/cup.js';
import { Help, Gauge, Dot, Budget } from './proParts.js';
import { moneyOf, payroll, salaryOf, yen, WARN_AT, MISS_BY } from '../sim/pro/finance.js';
import { contractUntil } from '../sim/pro/season.js';
import { LineIcon } from './lineIcon.js';
import { gradGoal, originKit, schoolsOf } from '../sim/pro/records.js';
import { tableNote } from '../data/proClubs.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { PROMOTION } from '../sim/success/consts.js';
import { slotPositions, positionFactor } from '../sim/friendly.js';
import { FORMATIONS } from '../data/formations.js';
import { TacticControls, ZoneEditor } from './tactics.js';
import { ShapeEditor, RoleStep } from './shapeEditor.js';
import { PersonalInstructions } from './personalInstr.js';
import { TacticsLibrary } from './tacticsLibrary.js';
import { Portrait } from './portrait.js';
import { POSITION_NAMES } from './successText.js';
import { PlayerDetailOverlay } from './playerDetail.js';
import { HeadMain } from './bars.js';

const Ovr = ({ p }) => html`<${Gauge} ovr=${overall(p)}/>`;
// 名簿・先発から開く詳細（代表と同じ部品）
function ProDetail({ state, id, onClose }) {
  const p = state.players.find((x) => x.id === id);
  if (!p) return null;
  const meta = [p.play.mainPosition, `${ageOn(p.born, 0)}歳`, `${p.play.body.h}cm`, p.origin ? `🎓 ${p.origin.school} ${p.origin.year}年度卒${p.origin.blank ? ' 💤' : ''}` : null].filter(Boolean).join(' ・ ');
  return html`<${PlayerDetailOverlay} key=${id} player=${p} meta=${meta} onClose=${onClose}/>`;
}
const scoreWord = (s) => (s[0] > s[1] ? '勝ち' : s[0] < s[1] ? '負け' : '引き分け');

export function Home({ state, onPlay, onTactics, onSeasonEnd }) {
  const fixture = nextFixture(state), table = tableOf(state, state.club.level), rank = ownRank(state);
  const last = state.matches.at(-1), opp = fixture && table.find((t) => t.name === fixture.opponent);
  // 順位表は自クラブの前後5行
  const at = Math.max(0, Math.min(table.length - 5, rank - 3));
  const scorers = last?.goals.filter((g) => g[1] === 0 && !g[3]) ?? [];
  const money = moneyOf(state), tie = cupFixture(state), grad = gradGoal(state); // 同じ週のカップ戦はリーグ戦の前
  return html`<div class="sx-body sx-two"><section class="card pro-next">
    <div class="pro-front"><${Budget} used=${payroll(state) + money.fees} budget=${money.budget}/>
      <span><${LineIcon} name="target"/> ${money.target}位以内${money.misses >= WARN_AT ? html` <b class="pro-mark m-1">⚠ 警告</b>` : null}</span>
      <${Help}>財布＝年俸と移籍金／今季の予算。的＝フロントの目標順位。目標より${MISS_BY}位以上下が${WARN_AT}季続くと警告が出ます（解任はありません）。金額はゲーム用の架空の値です。<//></div>
    ${tie ? html`<span class="eyebrow"><${LineIcon} name="cups"/> ${cupName(tie.cup, tie.stage)} ${tie.isHome ? '🏠' : '✈'}</span>
      <h2><${Dot} name=${tie.opponent}/>${tie.opponent}</h2>
      <${HeadMain}><button class="primary pro-go" onClick=${() => onPlay('watch', true)}>試合を観戦 →</button></${HeadMain}>
      <div class="sx-row pro-sub"><button onClick=${onTactics}>⚽ 先発</button><button onClick=${() => onPlay('skip', true)}>⏩ 結果</button></div>` :
    fixture ? html`<span class="eyebrow">第${fixture.round + 1}節 ${fixture.isHome ? '🏠' : '✈'}</span>
      <h2><${Dot} name=${fixture.opponent}/>${fixture.opponent}${state.round ? html` <small>${opp.rank}位</small>` : null}</h2>
      <${HeadMain}><button class="primary pro-go" onClick=${() => onPlay('watch')}>試合を観戦 →</button></${HeadMain}>
      <div class="sx-row pro-sub"><button onClick=${onTactics}>⚽ 先発</button><button onClick=${() => onPlay('skip')}>⏩ 結果</button></div>`
      : html`<span class="eyebrow">シーズン終了</span><h2>${rank <= (PROMOTION.find((x) => x.lower === state.club.level)?.count ?? 0) ? '🎉 昇格圏 ' : ''}${divisionName(state.club.level)} ${rank}位</h2>
        <${HeadMain}><button class="primary pro-go" onClick=${onSeasonEnd}>総括へ →</button></${HeadMain}>`}
    ${last ? html`<p class="pro-last"><span class=${`pro-mark m${Math.sign(last.score[0] - last.score[1])}`}>${scoreWord(last.score)}</span> <strong>${last.score.join(' - ')}</strong> <${Dot} name=${last.opponent}/>
      ${scorers.length ? html`<small>⚽ ${scorers.map(([m, , name]) => `${name} ${m}'`).join('・')}</small>` : null}
      ${grad ? html`<small class="pro-gradgoal" title=${grad.school}><${Dot} kit=${grad.kit}/>🎓 ${grad.name} 今季${grad.season}点目</small>` : null}</p>` : null}</section>
    <section class="card"><h3>${divisionName(state.club.level)}</h3><${Table} rows=${table.slice(at, at + 5)} club=${state.club}/></section></div>`;
}
function Table({ rows, club }) {
  return html`<table class="pro-table"><thead><tr><th>順</th><th>クラブ</th><th>試</th><th>差</th><th>点</th></tr></thead>
    <tbody>${rows.map((t) => html`<tr class=${t.name === club.name ? 'own-row' : ''}><td>${t.rank}</td><td><${Dot} name=${t.name} kit=${t.name === club.name ? club.kit : null}/>${t.name}</td><td>${t.played}</td><td>${t.gf - t.ga}</td><td><b>${t.points}</b></td></tr>`)}</tbody></table>`;
}
export function Standings({ state }) {
  const [level, setLevel] = useState(state.club.level);
  return html`<div class="sx-body"><section class="card">
    <div class="sx-row pro-tabs">${[3, 2, 1].map((l) => html`<button aria-pressed=${level === l} onClick=${() => setLevel(l)}>J${divisionOf(l)}</button>`)}<${Help}>試＝試合数、差＝得失点差、点＝勝ち点（勝ち3・分け1）。クラブの所属は${tableNote(state.table)}。<//></div>
    <${Table} rows=${tableOf(state, level)} club=${state.club}/></section></div>`;
}
export function Roster({ state }) {
  const quick=usePlayerPreview(), [detail, setDetail] = useState(null);
  const money = moneyOf(state);
  return html`<div class="sx-body"><section class="card"><${Budget} used=${payroll(state) + money.fees} budget=${money.budget}/><table class="pro-table pro-roster"><thead><tr><th>番</th><th><${Help}>🎓 卒業生（色の丸＝出身校${schoolsOf(state.players).map((x) => ` ${x.school}${x.count}人`)}）　💤 ブランク（卒業時の能力のまま）　ゲージ＝総合力（20が最高）　残＝契約の残り季<//></th><th>位置</th><th>齢</th><th>総合</th><th>年俸</th><th>残</th><th>⚽</th></tr></thead>
    <tbody>${state.players.map((p) => html`<tr ...${quick.bind(p)} onClick=${() => setDetail(p.id)} class=${p.origin ? 'own-row' : ''}><td data-label="番">${p.play.no}</td>
      <td data-label="名前"><button type="button" class="pd-name" aria-label=${`${p.name.join(' ')}の詳細`}><${PlayerCard} player=${p} number="" position="" compact=${true} conditions=${false}/></button>${p.origin ? html` <span title=${`${p.origin.school} ${p.origin.year}年度卒`}><${Dot} kit=${originKit(p)}/>🎓${p.origin.blank ? '💤' : ''}</span>` : null}</td>
      <td data-label="位置" title=${POSITION_NAMES[p.play.mainPosition]}>${p.play.mainPosition}</td><td data-label="齢">${ageOn(p.born, 0)}</td><td data-label="総合"><${Ovr} p=${p}/></td><td data-label="年俸">${yen(salaryOf(state, p))}</td><td data-label="残">${Math.max(1, contractUntil(state, p) - state.season + 1)}</td><td data-label="得点">${p.play.season.g}</td></tr>`)}</tbody></table></section><${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/>${detail ? html`<${ProDetail} state=${state} id=${detail} onClose=${() => setDetail(null)}/>` : null}</div>`;
}
// 先発と戦術: 2人を順にタップすると入れ替わる
export function Tactics({ state, onSetup }) {
  const [draft, setDraft] = useState(null), [warning, setWarning] = useState(''), [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(null), [detail, setDetail] = useState(null), [placement, setPlacement] = useState('');
  const setup = draft ?? state.setup;
  const byId = new Map(state.players.map((p) => [p.id, p])), positions = slotPositions(setup.formation, setup.shape);
  const sharedState = { persons: Object.fromEntries(state.players.map(p => [p.id, p])) };
  const sharedSetup = { ...setup, selection: [...setup.starters, ...setup.bench] };
  const editShared = next => { const { selection, ...rest } = next; edit(rest); };
  function edit(next) {
    if (saving) return;
    if (draft) setDraft(next);
    else onSetup(next);
  }
  function cancel() { setDraft(null); setWarning(''); setPicked(null); }
  async function saveDraft() {
    if (saving) return;
    setSaving(true);
    try { if (await onSetup(draft, true)) cancel(); }
    finally { setSaving(false); }
  }
  const rest = state.players.filter((p) => !setup.starters.includes(p.id) && !setup.bench.includes(p.id));
  function tap(id) {
    if (saving) return;
    if (!picked || picked === id) { setPicked(picked ? null : id); return; }
    const swap = (x) => (x === picked ? id : x === id ? picked : x);
    edit({ ...setup, starters: setup.starters.map(swap), bench: setup.bench.map(swap) });
    setPicked(null);
  }
  const row = (id, label, pos) => { const p = byId.get(id); return html`<div class="pd-row" key=${id}><button class="pro-pick" disabled=${saving} aria-pressed=${picked === id} onClick=${() => tap(id)}>
    <b>${label}</b><span>${p.play.no} ${p.name.join(' ')}</span><small title=${POSITION_NAMES[p.play.mainPosition]}>${pos && positionFactor(p, pos) < .9 ? '⚠' : ''}${p.play.mainPosition}</small><${Ovr} p=${p}/></button>
    <button type="button" class="pd-open" aria-label=${`${p.name.join(' ')}の詳細`} title="詳細" onClick=${() => setDetail(id)}><${LineIcon} name="target"/></button></div>`; };
  return html`<div class="sx-body sx-two"><section class="card">
      <h3>先発 ${picked ? html`<small>⇄ 相手を選ぶ</small>` : html`<${Help}>2人を順にタップすると入れ替わります。右の的のボタンで詳細。⚠は不慣れな位置。変更は自動で保存され、試合中の交代は自動です。<//>`}</h3>${setup.starters.map((id, i) => row(id, positions[i], positions[i]))}
      <h3>控え（${setup.bench.length}/${BENCH_MAX}）</h3>${setup.bench.map((id) => row(id, '控'))}
      <h3>メンバー外</h3>${rest.map((p) => row(p.id, '外'))}</section>
    <section class="card"><div class="sx-row pro-tabs bar-ops"><label>陣形 <select disabled=${saving} value=${setup.formation} onChange=${(e) => { setPicked(null); edit({ ...setup, formation: e.currentTarget.value, shape: undefined, zones: undefined, roles: undefined }); }}>
      ${Object.keys(FORMATIONS).map((f) => html`<option value=${f}>${f}</option>`)}</select></label>
      <button disabled=${saving} onClick=${() => { setPicked(null); edit({ ...setup, ...autoSetup(state.players, setup.formation, setup.tactics, setup.shape) }); }}>おまかせ</button><${Help}>ポゼッション：つないでボールを持つ／ゲーゲンプレス：前から追う／堅守カウンター：引いて守って速く／サイド展開：横幅を使う／縦に速い：前線へ素早く／バランス：中間<//></div>
      <div class="sx-row pro-tabs" role="group" aria-label="配置の編集">${[['shape','配置'],['roles','役割'],['zones','局面'],['personal','個人指示']].map(([id,label]) => html`<button aria-pressed=${placement === id} onClick=${() => setPlacement(placement === id ? '' : id)}>${label}</button>`)}</div>
      ${placement === 'shape' ? html`<${ShapeEditor} state=${sharedState} setup=${sharedSetup} onChange=${editShared} busy=${saving}/>` : placement === 'roles' ? html`<${RoleStep} state=${sharedState} setup=${sharedSetup} onChange=${editShared} busy=${saving}/>` : placement === 'personal' ? html`<${PersonalInstructions} state=${sharedState} setup=${sharedSetup} roster=${state.players} onChange=${editShared} disabled=${saving} base=${true}/>` : placement === 'zones' ? html`<${ZoneEditor} state=${sharedState} setup=${sharedSetup} onChange=${editShared} busy=${saving}/>` : html`<${FormationPreview} tactic=${setup}/>`}
      <${TacticsLibrary} mode="pro" setup=${setup} busy=${saving} onUse=${(next, note) => { setPicked(null); setDraft(next); setWarning(note); }}/>
      ${draft ? html`<div class="pro-library-draft"><p role="status">${warning || '下書きに反映しました'}</p>
        <button class="primary" disabled=${saving} onClick=${saveDraft}>設定を保存</button><button disabled=${saving} onClick=${cancel}>取り消す</button></div>` : null}
      <${TacticControls} value=${setup.tactics} disabled=${saving} onChange=${(tactics) => edit({ ...setup, tactics })}/></section>${detail ? html`<${ProDetail} state=${state} id=${detail} onClose=${() => setDetail(null)}/>` : null}</div>`;
}
