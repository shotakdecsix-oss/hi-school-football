import { CupBracket } from './cupBracket.js';
import { ScheduleList } from './scheduleList.js';
import { StandingsTable } from './standingsTable.js';
// 週の画面: 今週の練習（1 何を伸ばす → 2 効く練習 → 3 強さ）。上の行に節・相手・疲労・練習で使えるスキル。評価・要求の条件は「選手」タブ。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { matchRequest } from '../sim/success/request.js';
import { nextFixture } from '../sim/success/fixture.js';
import { standings } from '../sim/success/league.js';
import { cupBracket, cupFixture } from '../sim/success/cup.js';
import { CUPS, CUP_STAGES } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { ROLES, GAUGE_MAX, EVAL_MIN, LV_MAX, LV_GAUGE, LEARN_MAX, BODY_ABILITIES, TECH_ABILITIES, REST_FROM, CAMP_WEEKS } from '../sim/success/consts.js';
import { forecast, rankScenes, otherAbilities, neededAbilities, firstNeeded, trainable, allOut } from '../sim/success/practiceGuide.js';
import { traitLevel } from '../sim/success/practice.js';
import { overall } from '../sim/success/player.js';
import { matchDay } from '../sim/success/week.js';
import { ntNotices, ntSummary } from '../sim/success/nt.js';
import { NtCupHistory } from './successNtCup.js';
import { NT_TEAMS } from '../sim/success/consts.js';
import { setTraining, prepareMatch } from '../sim/success/state.js';
import { ClubMark } from './clubMark.js';
import { injured, INJURIES } from '../sim/injuries.js';
import { INTENSITIES } from '../sim/training.js';
import { AB } from '../engine/abil.js';
import { roleAbilityKeys } from '../sim/players.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Instructions } from './successMatch.js';
import { Portrait } from './portrait.js';
import { ModeNav, HeadMain } from './bars.js';
import { SuccessIcon } from './successIcons.js';
import { TeamInfo } from './successTeam.js';
import { BANK_FULL, remain, rememberPick } from './successFeel.js';
import { SuccessGrowth } from './successGrowth.js';
import { REQUEST_TEXT, FRUIT_TEXT, FORM_NAMES, STATUS_NAMES, POSITION_NAMES, ability, signed, traitCount, traitFull, traitsMaxed, traitLimitNote, gaugeText, traitName, traitList, levelText, levelEffect } from './successText.js';

export const Meter = ({ value, max = 100, label, text, icon, marks = [] }) => html`<div class="sx-meter"><span>${icon ? html`<${SuccessIcon} name=${icon}/>` : null}${label}</span>
  <i role="meter" aria-label=${label} aria-valuenow=${value} aria-valuetext=${text} aria-valuemin="0" aria-valuemax=${max}><b style=${{ width: `${Math.round(100 * value / max)}%` }}></b>${marks.map((m) => html`<em style=${{ left: `${100 * m / max}%` }}></em>`)}</i><span>${text ?? value}</span></div>`;
export function Requests({ match, season, icons = false }) {
  return html`<div class="sx-request"><p><span class="eyebrow">${icons ? html`<${SuccessIcon} name="target"/>` : null}今節の要求</span><strong>${SCENES[match].name}</strong><small>${REQUEST_TEXT[match]}</small></p>
    <p><span class="eyebrow">${icons ? html`<${SuccessIcon} name="week"/>` : null}シーズンの要求</span><strong>${SCENES[season].name}</strong><small>${REQUEST_TEXT[season]}</small></p></div>`;
}
// 週の画面の要求は名前だけ。条件は押すと出る（同じ絵を練習カードの★にも使う）
export function RequestChips({ match, season }) {
  return html`<div class="sx-request sx-request-chips">${[['target', '今節', match], ['week', '年間', season]].map(([icon, label, id]) => html`<details key=${label}>
    <summary><span class="eyebrow"><${SuccessIcon} name=${icon}/>${label}<span class="sx-q" aria-hidden="true">？</span></span><strong>${SCENES[id].name}</strong></summary>
    <small>${REQUEST_TEXT[id]}</small></details>`)}</div>`;
}
// タブの左端に主人公の顔を常に出す（週の画面・キャンプ共通。表情は調子）
// 左ナビ（今週・キャンプ）。先頭に主人公の顔
export const PlanNav = ({ hero, items, current, onSelect }) => html`<${ModeNav} lead=${html`<${HeroFace} hero=${hero}/>`} current=${current} onSelect=${onSelect} items=${items.map(([id, label]) => ({ id, label, icon: html`<${SuccessIcon} name=${id}/>` }))}/>`;
export const HeroFace = ({ hero }) => html`<span class="sx-hero-face" title=${`${hero.name.join(' ')}（調子：${FORM_NAMES[hero.play.cond.form]}）`}><${Portrait} player=${hero} size=${40}/></span>`;
const TRAIT_EFFECT = { run_behind: '裏へ走り込む', cut_in: '外から中へ運ぶ', one_touch: '止めずにつなぎ・撃つ', long_shot: '遠くから撃ちやすい', long_feed: '浮き球のパスが上手い', body_block: 'シュートを防ぐ範囲↑', free_kick: '直接FK・CKの能力↑', long_throw: '遠くへ投げられる', pk_master: 'PKの精度↑', late_hero: '後半終盤の質↑', clutch: '負けている時の質↑' };
const TRAIT_IDS = Object.values(SCENES).filter((s) => s.kind === 'trait').map((s) => s.id);
const FIELD_ABILITIES = Object.keys(AB).filter((k) => !k.startsWith('GK') && ABILITY_LABELS[k]);
const CATEGORIES = { tech: ['技', FIELD_ABILITIES.filter((k) => TECH_ABILITIES.includes(k))], body: ['体', FIELD_ABILITIES.filter((k) => BODY_ABILITIES.includes(k))],
  mind: ['頭', FIELD_ABILITIES.filter((k) => !TECH_ABILITIES.includes(k) && !BODY_ABILITIES.includes(k))], skill: ['スキル', TRAIT_IDS] };
const Track = ({ value, mark, label, tone = '' }) => html`<i class=${`wk-track ${tone}`} role="img" aria-label=${label}><b style=${{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}></b>${mark === null || mark === undefined ? null : html`<em style=${{ left: `${Math.min(1, mark) * 100}%` }}></em>`}</i>`;
// 練習の右上: 動き方、またはスキルの進み（数字だけ）
function sceneState(hero, id) {
  if (SCENES[id].kind !== 'trait') return '動き方';
  if (hero.play.traits.includes(id)) {
    const lv = traitLevel(hero, id), max = LV_GAUGE[lv - 1];
    return max ? `Lv${lv} ${gaugeText(hero.lvGauge?.[id] ?? 0)}/${max}` : '最大';
  }
  return traitFull(hero) ? '枠いっぱい' : `スキル ${gaugeText(hero.gauge[id] ?? 0)}/${GAUGE_MAX}`;
}
const Step = ({ n, title, children }) => html`<header class="wk-step"><span aria-hidden="true">${n}</span><h3>${title}</h3>${children}</header>`;
// 1 何を伸ばす → 2 効く練習 → 3 強さ。選びかけは保存しない（開いたときは「伸ばすべき」の一番上）。
function Picker({ state, pick, setPick, intensity, setIntensity }) {
  const hero = state.hero, { mode, cat, pin } = pick;
  const needed = neededAbilities(state), season = state.manager.seasonRequest, request = state.phase === 'camp' ? null : matchRequest(state);
  const target = targetOf(state, pick), skill = mode === 'own' && cat === 'skill';
  const rows = skill ? [{ id: target }] : rankScenes(state, target, intensity, { pin });
  const scene = rows.some((r) => r.id === pick.scene) ? pick.scene : rows[0].id;
  const top = skill ? 0 : Math.max(1, ...rows.map((r) => r.points));
  const strength = Object.entries(INTENSITIES).map(([id, v]) => {
    const f = forecast(state, scene, id);
    return { id, name: v.name, fatigue: f.fatigue, gain: skill ? f.points.reduce((a, b) => a + b, 0) : f.points[AB[target]] };
  });
  const best = Math.max(1, ...strength.map((x) => x.gain)), now = hero.play.cond.fatigue;
  const choose = (next) => setPick({ ...pick, pin: null, scene: null, ...next });
  const name = skill ? SCENES[target].name : ABILITY_LABELS[target];
  const tags = (id) => [id === season ? '★年間' : null, id === request ? '★今節' : null].filter(Boolean).map((t) => html`<span class="wk-tag">${t}</span>`);
  return html`<div class="wk-cols">
    <section class="card wk-col wk-want"><${Step} n="1" title="何を伸ばす？"/>
      <div class="wk-seg">${[['need', '伸ばすべき'], ['own', '自分で選ぶ']].map(([id, label]) => html`<button key=${id} aria-pressed=${mode === id} onClick=${() => choose({ mode: id })}>${label}</button>`)}</div>
      ${mode === 'need' ? html`<p class="wk-hint"><span>${hero.play.mainPosition}に大事</span>${needed.some((r) => r.average !== null) ? html`<span><i class="wk-mark" aria-hidden="true"></i>仲間平均</span>` : null}</p>
        <div class="wk-list">${needed.map((r) => html`<button key=${r.key} class="wk-need" disabled=${r.disabled} aria-pressed=${target === r.key} onClick=${() => choose({ need: r.key })}>
          <b>${ABILITY_LABELS[r.key]}</b><${Track} value=${r.value / 200} mark=${r.average === null ? null : r.average / 200} label=${r.disabled ? '効く練習はありません' : `仲間の平均 ${r.average === null ? 'なし' : ability(Math.round(r.average))}`}/><span>${ability(r.value)}</span></button>`)}</div>
        <p class="wk-hint"><span>監督の要求</span></p>
        <div class="wk-asked">${[['年間', season], ['今節', request]].filter(([, id]) => id).map(([label, id]) => html`<button key=${label} aria-pressed=${pin === id} onClick=${() => setPick({ ...pick, pin: id, scene: id })}><span class="wk-tag">${label}</span><b>${SCENES[id].name}</b></button>`)}</div>` :
      html`<div class="wk-seg wk-cats">${Object.entries(CATEGORIES).map(([id, [label]]) => html`<button key=${id} aria-pressed=${cat === id} onClick=${() => choose({ cat: id, own: null })}>${label}</button>`)}</div>
        <div class=${cat === 'skill' ? 'wk-grid skills' : 'wk-grid'}>${CATEGORIES[cat][1].map((k) => cat === 'skill' ? html`<button key=${k} aria-pressed=${target === k} onClick=${() => choose({ own: k })}><b>${SCENES[k].name}</b></button>` :
          html`<button key=${k} disabled=${!trainable(k)} aria-pressed=${target === k} onClick=${() => choose({ own: k })}><b>${ABILITY_LABELS[k]}</b><span>${ability(hero.play.ab[AB[k]])}</span><${Track} value=${hero.play.ab[AB[k]] / 200} label=${trainable(k) ? ABILITY_LABELS[k] : '効く練習はありません'}/></button>`)}</div>`}
    </section>
    <section class="card wk-col wk-practice"><${Step} n="2" title="効く練習">
        <span class="wk-pill">${skill ? 'この練習' : '伸びる順'}</span>
        <details class="wk-more" key=${scene}><summary aria-label=${`${SCENES[scene].name}の説明`}>？</summary><div>
          <p><strong>${SCENES[scene].name}</strong>${TRAIT_EFFECT[scene] ? `：${TRAIT_EFFECT[scene]}` : ''}</p><p>練習の成果：${FRUIT_TEXT[scene]}</p>
          ${SCENES[scene].kind !== 'trait' ? null : hero.play.traits.includes(scene) ? html`<p>${levelText(hero, scene)}</p>` : traitFull(hero) ? html`<p>スキルの枠が一杯のため、習得はしません。</p>` : null}</div></details><//>
      <div class="wk-list">${rows.map((r) => {
        const main = skill ? otherAbilities(r.id, null, 3) : [target], others = skill ? [] : otherAbilities(r.id, target);
        return html`<button key=${r.id} class="wk-card" aria-pressed=${scene === r.id} onClick=${() => setPick({ ...pick, scene: r.id })}>
          <span class="wk-card-head"><b>${SCENES[r.id].name}</b>${tags(r.id)}<small>${sceneState(hero, r.id)}</small></span>
          ${skill ? html`<span class="wk-sub">伸びる ${main.map((k) => ABILITY_LABELS[k]).join('・')}</span>` :
            html`<span class="wk-gain"><span>${name}</span><${Track} value=${r.points / top} label=${`${name}の伸び ${Math.round(r.points / top * 100)}%`}/></span>
            ${scene === r.id ? html`<span class="wk-sub">＋ ${others.map((k) => ABILITY_LABELS[k]).join('・')}</span>` : null}`}</button>`;
      })}</div>
    </section>
    <section class="card wk-col wk-power"><${Step} n="3" title="強さ"/>
      <div class="wk-list">${strength.map((x, i) => html`<button key=${x.id} class="wk-card" aria-pressed=${intensity === x.id} onClick=${() => { setPick({ ...pick, scene }); setIntensity(x.id); }}>
        <span class="wk-card-head"><b>${x.name}</b></span>
        <span class="wk-gain"><span>${i ? '' : '伸び'}</span><${Track} value=${x.gain / best} label=${`伸び ${Math.round(x.gain / best * 100)}%`}/></span>
        <span class=${x.fatigue > REST_FROM ? 'wk-gain wk-tired' : 'wk-gain'}><span>${i ? '' : '疲労'}</span><${Track} value=${x.fatigue / 100} tone="tired" label=${`試合前の疲労 ${x.fatigue}`}/><strong>${now}→${x.fatigue}</strong></span></button>`)}</div>
    </section></div>`;
}
// いま選んでいる能力（スキルの欄ならスキル）
function targetOf(state, { mode, cat, need, own }) {
  if (mode === 'need') return need ?? firstNeeded(state);
  if (own) return own;
  if (cat === 'skill') return TRAIT_IDS[0];
  const ab = state.hero.play.ab;
  return CATEGORIES[cat][1].filter(trainable).sort((a, b) => ab[AB[a]] - ab[AB[b]])[0];
}
function chosenScene(state, pick, intensity) {
  const target = targetOf(state, pick);
  if (pick.mode === 'own' && pick.cat === 'skill') return { scene: target, ability: null };
  const rows = rankScenes(state, target, intensity, { pin: pick.pin });
  return { scene: rows.some((r) => r.id === pick.scene) ? pick.scene : rows[0].id, ability: target };
}
// 重点がスキルのキャンプは、離脱中でもゲージが入るので、行き先のスキルだけは選べる
const outSkill = (state) => state.phase === 'camp' && state.camp?.focus === 'trait' && !traitsMaxed(state.hero);
// views: 3つの列の代わりに出す画面（試合指示・キャンプの重点）。facts: 上の行に出す短い情報
export function Menu({ state, onNext, label = '練習して試合前へ →', facts = null, note = null, withInstr = false, campView = null, hidden = false }) {
  const [pick, setPick] = useState({ mode: 'need', cat: 'tech', need: null, own: null, pin: null, scene: null });
  const [intensity, setIntensity] = useState(state.plan?.intensity ?? 'normal');
  const [view, setView] = useState(null), [instr, setInstr] = useState(undefined); // instr: undefined=意識の初期値 / null=指示なし
  const hero = state.hero, cond = hero.play.cond, out = allOut(state), chosen = chosenScene(state, pick, intensity);
  // 離脱中は練習が効かないので、選ばずに進む（前の練習をそのまま使う）
  const pickSkill = out && outSkill(state), [skill, setSkill] = useState(SCENES[state.plan?.scene]?.kind === 'trait' ? state.plan.scene : TRAIT_IDS[0]);
  const plan = pickSkill ? { scene: skill, intensity } : out ? state.plan ?? { scene: chosen.scene, intensity } : { scene: chosen.scene, intensity };
  const go = () => { rememberPick(out ? null : chosen); onNext(plan, instr); };
  let preview = null, previewError = '';
  if (view === 'instr') {
    try { preview = prepareMatch(setTraining(state, plan), instr === undefined ? {} : { instr }); } catch (e) { previewError = e.message; }
  }
  const views = [withInstr ? ['instr', `試合指示${instr !== undefined ? '✓' : ''}`] : null, campView ? ['camp', '重点・型'] : null].filter(Boolean);
  const focus = hero.focus ? SCENES[hero.focus.scene] : null;
  const info = (where) => html`<div class=${`wk-info wk-info-${where}`}>
    <span class="wk-pos">${hero.play.mainPosition}</span>${facts}
    <span class="wk-fact">疲労 <strong>${cond.fatigue}</strong></span>
    ${focus ? html`<span class="wk-fact wk-two"><small>${focus.kind === 'trait' ? '試合で使えるスキル' : '試合の指示'}</small><span>${focus.name} あと${hero.focus.weeks}週</span></span>` : null}
    ${!out && injured(hero, matchDay(state)) ? html`<b class="wk-fact sx-warn">離脱 あと${cond.injury.until - state.clock.day}日</b>` : null}
    ${views.map(([id, name]) => html`<button key=${id} type="button" class="wk-toggle" aria-pressed=${view === id} onClick=${() => setView(view === id ? null : id)}>${view === id ? '練習へ' : name}</button>`)}</div>`;
  return html`<${HeadMain} hidden=${hidden}>${info('head')}${out && !view ? null : html`<button class="primary sx-advance" onClick=${go}>${label}</button>`}</${HeadMain}>
    ${info('body')}${note}
    ${view === 'camp' ? campView : view === 'instr' ? html`<section class="card wk-view">${previewError ? html`<p class="sx-error" role="alert">${previewError}</p>` :
      preview.status === 'start' || preview.status === 'bench' ? html`<p class="muted">今節の相手：${preview.opponent}。ここで決めた指示が試合前に入ります（試合前・試合中も変えられます）。起用は練習後に発表されます。</p>
        <${Instructions} prepared=${preview} onInstr=${(v) => setInstr(v)}/>` :
      html`<p class="muted">今節は出番が見込めないため、指示はありません（練習後の発表で出番があれば試合前に決められます）。</p>`}</section>` :
    out ? html`<section class="card wk-view wk-out"><h2>離脱中 あと${cond.injury.until - state.clock.day}日</h2>
      ${pickSkill ? html`<p>スキルゲージは入ります</p><div class="wk-grid wk-out-skills">${TRAIT_IDS.map((id) => html`<button key=${id} aria-pressed=${skill === id} onClick=${() => setSkill(id)}><b>${SCENES[id].name}</b><span>${sceneState(hero, id)}</span></button>`)}</div>` : null}
      <button class="primary" onClick=${go}>このまま進む</button></section>` :
    html`<${Picker} state=${state} pick=${pick} setPick=${setPick} intensity=${intensity} setIntensity=${setIntensity}/>`}`;
}
// 日本代表の記録（hero.nt があるときだけ）
function NtRecord({ hero }) {
  const nt = ntSummary(hero);
  if (!nt) return null;
  return html`<h3>日本代表</h3><p>招集 ${nt.n}回 ・ 出場 ${nt.apps}試合 ・ 得点 ${nt.goals} ・ 採点平均 ${nt.rating?.toFixed(1) ?? '−'}${nt.out ? ` ・ 怪我で辞退 ${nt.out}回` : ''}${nt.last ? ` ・ 直近 ${nt.last[0]}季第${nt.last[1] + 1}節の週（${NT_TEAMS[nt.last[2]].name}）` : ''}</p>
    <table class="sx-table"><tr><th>季</th><th>代表</th><th>相手</th><th>結果</th><th>分</th><th>得点</th><th>採点</th></tr>
      ${nt.log.slice().reverse().map((e) => html`<tr><td>${e.season}</td><td>${NT_TEAMS[e.team].name}</td><td>${e.opp}</td><td>${e.score[0]} - ${e.score[1]}</td><td>${e.min}</td><td>${e.goals}</td><td>${e.rating?.toFixed(1) ?? '−'}</td></tr>`)}</table>`;
}
function TraitLevel({ hero, id }) {
  const lv = traitLevel(hero, id), max = LV_GAUGE[lv - 1], name = traitName(id, lv);
  return html`<details class=${lv === LV_MAX ? 'sx-trait-level gold' : 'sx-trait-level'}>
    <summary><strong>${name}</strong> <span aria-hidden="true" class="sx-trait-stars">${'★'.repeat(lv)}</span> <small>Lv${lv}</small></summary>
    <p>${lv > 1 ? `試合全体の加点：${levelEffect(id, lv)}（能力は20まで）` : `Lv1の加点はありません。Lv2で ${levelEffect(id, 2)}。`}</p>
    ${id === 'long_throw' && lv > 1 ? html`<p class="muted">ロングスローの飛距離は36mです。</p>` : null}
  </details>
  ${max ? html`<${Meter} label=${`${name}の進み`} value=${hero.lvGauge?.[id] ?? 0} max=${max} text=${levelText(hero, id)}/>` : null}`;
}
export function Player({ state }) {
  const hero = state.hero, important = new Set(roleAbilityKeys(hero.play.mainPosition));
  const apps = state.matches.filter((m) => m.hero.min > 0);
  return html`<section class="card"><div class="sx-hero"><${Portrait} player=${hero}/><div><h2>${hero.name.join(' ')}</h2><p>${POSITION_NAMES[hero.play.mainPosition]} ・ 総合 <span class=${abilityValueClass(overall(hero) / 10)}>${ability(overall(hero))}</span></p></div></div>
    ${state.club ? html`<details class="sx-eval-box"><summary><${Meter} icon="talk" label="評価" value=${hero.eval} marks=${[EVAL_MIN, ROLES[state.club.role].eval]} text=${`${hero.eval} ${ROLES[state.club.role].name}`}/></summary>
      <p class="muted">監督の評価。立場「${ROLES[state.club.role].name}」の基準は ${ROLES[state.club.role].eval}、下限は ${EVAL_MIN}（目盛りの位置）。</p></details>` : null}
    <p>調子：${FORM_NAMES[hero.play.cond.form]} ・ 疲労 ${hero.play.cond.fatigue}${injured(hero, matchDay(state)) ? html` ・ <b class="sx-warn">${INJURIES[hero.play.cond.injury.kind].name}で離脱中（あと${hero.play.cond.injury.until - state.clock.day}日）</b>` : null}</p>
    ${state.phase === 'season' ? html`<${Requests} match=${matchRequest(state)} season=${state.manager.seasonRequest} icons/>` : null}
    <p class=${traitFull(hero) ? 'sx-warn' : ''}>${traitCount(hero)}${hero.play.traits.length ? '' : '：なし'}</p>
    ${hero.play.traits.map((id) => html`<${TraitLevel} key=${id} hero=${hero} id=${id}/>`)}
    ${traitFull(hero) ? null : Object.entries(hero.gauge).map(([id, n]) => html`<${Meter} key=${id} label=${SCENES[id].name} value=${n} max=${GAUGE_MAX} text=${`${gaugeText(n)}/${GAUGE_MAX}`}/>`)}
    <dl class="sx-abil">${Object.entries(AB).filter(([k]) => !k.startsWith('GK') && ABILITY_LABELS[k]).map(([k, i]) => html`<div key=${k} class=${`sx-prog${important.has(k) ? ' key' : ''}`} style=${`--p:${Math.floor(hero.bank[i] / 10000)}%`} title=${`次の0.1まで あと${remain(hero.bank[i] / BANK_FULL)}%`}><dt>${ABILITY_LABELS[k]}</dt><dd class=${abilityValueClass(hero.play.ab[i] / 10)}>${ability(hero.play.ab[i])}</dd></div>`)}</dl>
    <p class="muted">下の線は、次の0.1までの貯まりです。</p>
    <${SuccessGrowth} state=${state}/>
    <${NtRecord} hero=${hero}/><${NtCupHistory} hero=${hero}/>
    ${state.matches.length ? html`<h3>出場記録（${apps.length}試合）</h3>
    <table class="sx-table"><tr><th>節</th><th>起用</th><th>分</th><th>得点</th><th>採点</th><th>評価</th></tr>
      ${state.matches.slice().reverse().map((m) => html`<tr><td>${m.round + 1}</td><td>${STATUS_NAMES[m.hero.status]}</td><td>${Math.round(m.hero.min)}</td><td>${m.hero.stats?.goals ?? 0}</td><td>${m.report?.rating?.toFixed(1) ?? '−'}</td><td>${m.report ? `${m.report.eval.after}（${signed(m.report.eval.after - m.report.eval.before)}）` : '−'}</td></tr>`)}</table>` : null}</section>`;
}
export function Table({ state }) {
  return html`<section class="card"><h2>順位表</h2><${StandingsTable} class="sx-table" label="順位表" rows=${standings(state.league, state.seed).map(t => ({ key: t.name, class: t.name === state.club.name ? 'own-row' : '', cells: [t.rank, html`<${ClubMark} name=${t.name}/>${t.name}`, t.played, t.win, t.draw, t.loss, signed(t.gf - t.ga), t.points] }))}/></section>`;
}
// カップ戦（ルヴァン杯・天皇杯）: 自クラブの日程と結果。試合は節の週の3日目（リーグ戦は5日目）
export function Cups({ state }) {
  const name = (i) => state.league.clubs[i].name, own = state.league.clubs.findIndex((c) => c.name === state.club.name);
  return html`${Object.keys(CUPS).map((id) => {
    const b = cupBracket(state, id), rows = b.stages.flatMap((st, i) => st.ties.filter((t) => t.own).map((t) => ({ stage: i, tie: t })));
    return html`<section class="card"><h2>${b.name}</h2>
      <p class="muted">${CUP_STAGES.length}回勝つと優勝（16クラブの1発勝負。同点は${CUPS[id].rules.et ? '延長・' : ''}PK）。${CUPS[id].rotate ? '若手・出番の少ない選手を多く使います。' : ''}${b.champion ? ' 優勝！' : b.out !== null ? ` ${CUP_STAGES[b.out]}で敗退。` : ''}</p>
      <${CupBracket} own=${own} ownLabel="自クラブ" rounds=${b.stages.map(stage=>({label:stage.name,nodes:stage.ties.map(t=>({winner:t.winner,sides:[t.home,t.away].map((id,i)=>({id,name:name(id),score:t.score?`${t.score[i]}${t.pk?` (PK${t.pk[i]})`:''}`:''}))}))}))}/>
      <${ScheduleList} containerTag="table" rowTag="tr" class="sx-table" header=${html`<tr><th>段階</th><th>日程</th><th>相手</th><th>結果</th></tr>`} rows=${rows.map(({ stage, tie }) => ({key:stage, class:tie.winner === own ? 'own-row' : '', content:html`<td>${CUP_STAGES[stage]}</td><td>第${CUPS[id].weeks[stage] + 1}節の週</td><td>${name(tie.home === own ? tie.away : tie.home)}</td>
          <td>${tie.score ? `${tie.winner === own ? '勝ち' : '負け'} ${tie.home === own ? tie.score[0] : tie.score[1]} - ${tie.home === own ? tie.score[1] : tie.score[0]}${tie.pk ? `（PK ${tie.home === own ? tie.pk[0] : tie.pk[1]} - ${tie.home === own ? tie.pk[1] : tie.pk[0]}）` : ''}` : '予定'}</td>`}))}/></section>`;
  })}`;
}
// 上の行に出す節・相手と、カップ戦・代表の知らせ
function weekFacts(state) {
  const fixture = nextFixture(state), name = state.league.clubs[fixture.isHome ? fixture.away : fixture.home].name, cup = cupFixture(state), notices = ntNotices(state);
  return { facts: html`<span class="wk-fact wk-two wk-fixture"><small>第${state.round + 1}節・${fixture.isHome ? 'ホーム' : 'アウェー'}</small><span>vs <${ClubMark} name=${name}/>${name}</span></span>`,
    note: cup || notices.length ? html`<p class="wk-note">${cup ? html`<span class="sx-word"><${SuccessIcon} name="cups"/>${CUPS[cup.cup].name} ${CUP_STAGES[cup.stage]} vs ${state.league.clubs[cup.isHome ? cup.away : cup.home].name}</span> ` : null}
      ${notices.map((n) => html`<span><strong>${n.kind === 'next' ? '代表' : '日本代表'}</strong> ${n.text} </span>`)}</p>` : null };
}
export function Week({ state, onNext, onReport }) {
  const [tab, setTab] = useState('week');
  const items = [['week', '今週'], ['player', '選手'], ['table', '順位表'], ['cups', 'カップ'], ['team', 'チーム'], ...(onReport ? [['report', 'レポート']] : [])];
  const { facts, note } = weekFacts(state);
  return html`<${PlanNav} hero=${state.hero} current=${tab} items=${items} onSelect=${(id) => (id === 'report' ? onReport() : setTab(id))}/>
    <div class="sx-body sx-planning wk" hidden=${tab !== 'week'}><${Menu} key=${state.round} state=${state} onNext=${onNext} facts=${facts} note=${note} withInstr hidden=${tab !== 'week'}/></div>
    ${tab === 'team' ? html`<${TeamInfo} state=${state}/>` : tab !== 'week' ? html`<div class="sx-body">${tab === 'player' ? html`<${Player} state=${state}/>` : tab === 'cups' ? html`<${Cups} state=${state}/>` : html`<${Table} state=${state}/>`}</div>` : null}`;
}
