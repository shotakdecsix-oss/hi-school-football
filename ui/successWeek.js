// 週の画面: 要求・評価・調子・疲労・意識・習得ゲージと、今週の練習（場面と強度）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { matchRequest } from '../sim/success/request.js';
import { nextFixture } from '../sim/success/fixture.js';
import { standings } from '../sim/success/league.js';
import { cupBracket, cupFixture } from '../sim/success/cup.js';
import { CUPS, CUP_STAGES } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { ROLES, GAUGE_MAX, EVAL_MIN, LV_MAX, LV_GAUGE, LEARN_MAX, BODY_ABILITIES, TECH_ABILITIES } from '../sim/success/consts.js';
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
import { BANK_FULL, remain } from './successFeel.js';
import { SuccessGrowth } from './successGrowth.js';
import { REQUEST_TEXT, FRUIT_TEXT, FORM_NAMES, STATUS_NAMES, POSITION_NAMES, ability, signed, traitCount, traitFull, traitLimitNote, gaugeText, traitName, traitList, levelText, levelEffect } from './successText.js';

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
const formMark = (form) => form > 0 ? '▲' : form < 0 ? '▼' : '●';
function Status({ state }) {
  const hero = state.hero, cond = hero.play.cond, out = injured(hero, matchDay(state)), fixture = nextFixture(state), cup = cupFixture(state);
  const opponent = state.league.clubs[fixture.isHome ? fixture.away : fixture.home];
  const gauges = Object.entries(hero.gauge), role = ROLES[state.club.role];
  return html`<section class="card">
    <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="week"/></span><div>
      <span class="eyebrow">第${state.round + 1}節・${fixture.isHome ? 'ホーム' : 'アウェー'}</span><h2><${ClubMark} name=${opponent.name}/>${opponent.name}</h2>
    </div></header>
    ${ntNotices(state).map((n) => html`<p class=${n.kind === 'next' ? 'muted' : 'sx-met'}><strong>${n.kind === 'next' ? '代表' : '日本代表'}</strong> ${n.text}</p>`)}
    ${cup ? html`<p class="sx-cup-line"><${SuccessIcon} name="cups"/><span><span class="sx-word">${CUPS[cup.cup].name}</span> <span class="sx-word">${CUP_STAGES[cup.stage]}</span> <span class="sx-word">vs ${state.league.clubs[cup.isHome ? cup.away : cup.home].name}</span></span></p>` : null}
    <${RequestChips} match=${matchRequest(state)} season=${state.manager.seasonRequest}/>
    <div class="sx-player-status">
      <details class="sx-eval"><summary><${Meter} icon="talk" label="評価" value=${hero.eval} marks=${[EVAL_MIN, role.eval]} text=${`${hero.eval} ${role.name}`}/></summary>
        <p class="muted">監督の評価。立場「${role.name}」の基準は ${role.eval}、下限は ${EVAL_MIN}（目盛りの位置）。</p></details>
      <${Meter} icon="pulse" label="疲労" value=${cond.fatigue}/>
      <p><span aria-hidden="true">${formMark(cond.form)}</span> ${FORM_NAMES[cond.form]}${hero.focus ? html` <span class="sx-word">・ 意識 ${SCENES[hero.focus.scene].name} ${hero.focus.weeks}週</span>` : null}</p>
      ${out ? html`<p><b class="sx-warn">${INJURIES[cond.injury.kind].name}で離脱中（あと${cond.injury.until - state.clock.day}日）</b></p>` : null}
      <details class="sx-trait-count"><summary><${SuccessIcon} name="trait"/>スキル <span class="sx-pips" aria-hidden="true">${Array.from({ length: LEARN_MAX }, (_, i) => html`<i class=${i < hero.play.traits.length ? 'on' : ''}></i>`)}</span> ${hero.play.traits.length}/${LEARN_MAX}<span class="sx-q" aria-hidden="true">？</span></summary>
        <p>${traitList(hero)}</p>${traitFull(hero) ? html`<p class="muted">新しいスキルは覚えられません。${traitLimitNote(hero)}</p>` : null}</details>
      ${traitFull(hero) ? null : gauges.map(([id, n]) => html`<${Meter} label=${SCENES[id].name} value=${n} max=${GAUGE_MAX} text=${`${gaugeText(n)}/${GAUGE_MAX}`}/>`)}
    </div></section>`;
}
// 今週の選択: ①練習（場面と強度）②試合指示（個人指示。試合前画面と同じ部品）。保存は増やさず、決めた指示は試合前へ渡すだけ。
// タブの左端に主人公の顔を常に出す（週の画面・キャンプ共通。表情は調子）
// 左ナビ（今週・キャンプ）。先頭に主人公の顔
export const PlanNav = ({ hero, items, current, onSelect }) => html`<${ModeNav} lead=${html`<${HeroFace} hero=${hero}/>`} current=${current} onSelect=${onSelect} items=${items.map(([id, label]) => ({ id, label, icon: html`<${SuccessIcon} name=${id}/>` }))}/>`;
export const HeroFace = ({ hero }) => html`<span class="sx-hero-face" title=${`${hero.name.join(' ')}（調子：${FORM_NAMES[hero.play.cond.form]}）`}><${Portrait} player=${hero} size=${40}/></span>`;
// 練習カードの絵: 能力の種類（体・技・心）と負荷（3段）。意味は「？」と、カードを押したときの説明に出す
const abilityIcon = (k) => BODY_ABILITIES.includes(k) ? 'body' : TECH_ABILITIES.includes(k) ? 'tech' : 'mind';
const abilityKind = (k) => ({ body: '体', tech: '技', mind: '頭' })[abilityIcon(k)];
const loadStep = (load) => load <= 4 ? 1 : load <= 6 ? 2 : 3;
const LOAD_NAMES = ['軽い', 'ふつう', '重い'];
const LoadPips = ({ load }) => html`<span class="sx-load" role="img" aria-label=${`負荷 ${LOAD_NAMES[loadStep(load) - 1]}`}><${SuccessIcon} name="pulse"/><span class="sx-pips">${[1, 2, 3].map((i) => html`<i class=${i <= loadStep(load) ? 'on' : ''}></i>`)}</span></span>`;
// スキルの状態: 習得済み=Lvとゲージ（最大は金）／未習得=ゲージ／枠が一杯=錠
function TraitState({ hero, id }) {
  if (hero.play.traits.includes(id)) {
    const lv = traitLevel(hero, id), max = LV_GAUGE[lv - 1];
    return max ? html`<span class="sx-state" role="img" aria-label=${`習得済み Lv${lv}。${levelText(hero, id)}`}>Lv${lv}<i class="sx-bar-mini level" style=${{ '--p': `${(hero.lvGauge?.[id] ?? 0) / max * 100}%` }}></i></span>` :
      html`<span class="sx-state sx-state-max">最大</span>`;
  }
  if (traitFull(hero)) return html`<span class="sx-state" role="img" aria-label="スキルの枠が一杯"><${SuccessIcon} name="lock"/></span>`;
  const n = hero.gauge[id] ?? 0;
  return html`<span class="sx-state" role="img" aria-label=${`習得まで ${gaugeText(n)}/${GAUGE_MAX}`}><i class="sx-bar-mini" style=${{ '--p': `${n / GAUGE_MAX * 100}%` }}></i></span>`;
}
const LEGEND = [['target', '★今節の要求に合う'], ['week', '★年間の要求に合う'], ['trait', 'スキルの練習（積むと習得・レベル上げ）'], ['instr', '指示の練習（意識の間、個人指示の初期値）'],
  ['tech', '技：主に伸びる能力が技術'], ['body', '体：主に伸びる能力が身体'], ['mind', '頭：主に伸びる能力が判断・心'], ['pulse', '負荷（点が多いほど疲れる）'], ['lock', 'スキルの枠が一杯（新しくは覚えない）']];
// 凡例は練習カードの場所に出す（スクロールで最後まで読める。閉じるは上に残る）
const Legend = ({ onClose }) => html`<div class="sx-legend-box"><div class="sx-sticky-head"><strong>アイコンの意味</strong><button onClick=${onClose}>× 閉じる</button></div>
  <ul class="sx-legend">${LEGEND.map(([icon, text]) => html`<li key=${icon}><${SuccessIcon} name=${icon}/><span>${text}</span></li>`)}
  <li><i class="sx-bar-mini" style=${{ '--p': '60%' }}></i><span>スキルの習得・レベルの進み</span></li><li><span class="sx-check">✓</span><span>選んでいる練習</span></li></ul></div>`;
// 下に続きがあるときだけ「▼ 続き」を出すスクロール枠（押すと送る）
function ScrollArea({ children }) {
  const ref = useRef(null), [more, setMore] = useState(false);
  const check = () => { const el = ref.current; if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 8); };
  useEffect(check);
  useEffect(() => { globalThis.addEventListener?.('resize', check); return () => globalThis.removeEventListener?.('resize', check); }, []);
  return html`<div class="sx-scroll-wrap"><div class="sx-scroll" ref=${ref} onScroll=${check} onClickCapture=${() => setTimeout(check, 50)}>${children}</div>
    ${more ? html`<button class="sx-more" onClick=${() => ref.current.scrollBy({ top: ref.current.clientHeight * 0.8, behavior: 'smooth' })}>▼ 続き</button>` : null}</div>`;
}
const TRAIT_EFFECT = { run_behind: '裏へ走り込む', cut_in: '外から中へ運ぶ', one_touch: '止めずにつなぎ・撃つ', long_shot: '遠くから撃ちやすい', long_feed: '浮き球のパスが上手い', body_block: 'シュートを防ぐ範囲↑', free_kick: '直接FK・CKの能力↑', long_throw: '遠くへ投げられる', pk_master: 'PKの精度↑', late_hero: '後半終盤の質↑', clutch: '負けている時の質↑' };
export function Menu({ state, onNext, label = '練習して試合前へ →', title = '今週の練習', withInstr = false, hidden = false }) {
  const [scene, setScene] = useState(state.plan?.scene ?? null), [intensity, setIntensity] = useState(state.plan?.intensity ?? 'normal');
  const [step, setStep] = useState('train'), [instr, setInstr] = useState(undefined); // instr: undefined=意識の初期値 / null=指示なし
  const [help, setHelp] = useState(false);
  const hero = state.hero, request = state.phase === 'camp' ? null : matchRequest(state), season = state.manager.seasonRequest, full = traitFull(hero);
  // 並び: 今節の要求 → 年間の要求 → 習得済み → ほかのスキル → 指示。枠が一杯なら、要求でない新スキルは畳む
  const rank = (s) => s.id === request ? 0 : s.id === season ? 1 : hero.play.traits.includes(s.id) ? 2 : s.kind === 'trait' ? 3 : 4;
  const sorted = Object.values(SCENES).sort((a, b) => rank(a) - rank(b));
  const folded = sorted.filter((s) => full && rank(s) === 3), shown = sorted.filter((s) => !folded.includes(s));
  const card = (s) => {
    const main = Object.keys(s.weights)[0], on = scene === s.id;
    const asked = s.id === request ? ['target', '今節'] : s.id === season ? ['week', '年間'] : null;
    return html`<button key=${s.id} class=${asked ? 'asked' : ''} aria-pressed=${on} onClick=${() => setScene(s.id)}>
      <b class=${s.name.length > 6 ? 'long' : ''}>${on ? html`<span class="sx-check" aria-hidden="true">✓</span>` : html`<${SuccessIcon} name=${s.kind}/>`}<span>${s.name}</span></b>
      ${s.kind === 'trait' ? html`<small class="sx-card-effect">${TRAIT_EFFECT[s.id]}</small>` : null}
      <small class="sx-card-row">${asked ? html`<span class="sx-asked">★<${SuccessIcon} name=${asked[0]}/>${asked[1]}</span>` : null}<span class="sx-gain"><${SuccessIcon} name=${abilityIcon(main)}/>${abilityKind(main)}↑</span></small>
      <small class="sx-card-row sx-card-foot"><${LoadPips} load=${s.load}/>${s.kind === 'trait' ? html`<${TraitState} hero=${hero} id=${s.id}/>` : null}</small></button>`;
  };
  const picked = scene ? SCENES[scene] : null;
  let preview = null, previewError = '';
  if (withInstr && step === 'instr') {
    try { preview = prepareMatch(setTraining(state, { scene: scene ?? Object.keys(SCENES)[0], intensity }), instr === undefined ? {} : { instr }); } catch (e) { previewError = e.message; }
  }
  const go = html`<div class="sx-next sx-training-next">
      ${step === 'train' && picked ? html`<details class="sx-pick" key=${picked.id}><summary><strong class="sx-word">${picked.name}</strong> ${Object.keys(picked.weights).slice(0, 3).map((k) => html`<span class="sx-word">${ABILITY_LABELS[k]}↑</span> `)}<span class="sx-q" aria-hidden="true">？</span></summary>
        <p>伸びやすい能力：${Object.keys(picked.weights).map((k) => ABILITY_LABELS[k]).join('・')}　負荷：${LOAD_NAMES[loadStep(picked.load) - 1]}</p>
        <p class="muted">練習の成果：${FRUIT_TEXT[picked.id]}</p>
        ${picked.kind !== 'trait' ? null : hero.play.traits.includes(picked.id) ? html`<p>${levelText(hero, picked.id)}</p>` :
          full ? html`<p class="muted">スキルの枠が一杯のため、習得はしません。</p>` : html`<p>習得まで ${gaugeText(hero.gauge[picked.id] ?? 0)}/${GAUGE_MAX}</p>`}</details>` : null}
      <div class="sx-seg" role="group" aria-label="強度">${Object.entries(INTENSITIES).map(([id, v]) => html`<button aria-pressed=${intensity === id} onClick=${() => setIntensity(id)}>${v.name}</button>`)}</div></div>`;
  return html`<section class="card sx-menu"><header class="sx-card-head sx-menu-head"><h2>${title}</h2>
      ${withInstr ? html`<div class="sx-seg sx-steps" role="group" aria-label="今週の選択">${[['train', '練習'], ['instr', '試合指示']].map(([id, name]) => html`<button aria-pressed=${step === id} onClick=${() => { setStep(id); setHelp(false); }}><${SuccessIcon} name=${id}/>${name}${id === 'instr' && instr !== undefined ? '✓' : ''}</button>`)}</div>` : null}
      <button class="sx-help" aria-label=${help ? '説明を閉じる' : 'アイコンの意味'} aria-expanded=${help} onClick=${() => setHelp(!help)}>${help ? '×' : '?'}</button></header>
    <${HeadMain} hidden=${hidden}><button class="primary sx-advance" disabled=${!scene} onClick=${() => onNext({ scene, intensity }, instr)}>${label}</button></${HeadMain}>
    <${ScrollArea} key=${help ? 'help' : step}>
    ${help ? html`<${Legend} onClose=${() => setHelp(false)}/>` :
      step === 'train' ? html`<div class="sx-scenes sx-training-scenes">${shown.map(card)}</div>
      ${folded.length ? html`<details class="sx-folded"><summary class="sx-sticky-head"><span><${SuccessIcon} name="lock"/>新しいスキル ${folded.length}</span><span class="sx-fold-mark"></span></summary>
        <div class="sx-scenes sx-training-scenes">${folded.map(card)}</div></details>` : null}` :
      previewError ? html`<p class="sx-error" role="alert">${previewError}</p>` :
      preview && (preview.status === 'start' || preview.status === 'bench') ? html`<p class="muted">今節の相手：${preview.opponent}。ここで決めた指示が試合前に入ります（試合前・試合中も変えられます）。起用は練習後に発表されます。</p>
        <${Instructions} prepared=${preview} onInstr=${(v) => setInstr(v)}/>` :
      html`<p class="muted">今節は出番が見込めないため、指示はありません（練習後の発表で出番があれば試合前に決められます）。</p>`}
    <//>
    ${go}</section>`;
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
  return html`<section class="card"><h2>順位表</h2><table class="sx-table"><tr><th>順位</th><th>クラブ</th><th>試合</th><th>勝</th><th>分</th><th>敗</th><th>得失</th><th>勝点</th></tr>
    ${standings(state.league, state.seed).map((t) => html`<tr class=${t.name === state.club.name ? 'own-row' : ''}><td>${t.rank}</td><td><${ClubMark} name=${t.name}/>${t.name}</td><td>${t.played}</td><td>${t.win}</td><td>${t.draw}</td><td>${t.loss}</td><td>${signed(t.gf - t.ga)}</td><td>${t.points}</td></tr>`)}</table></section>`;
}
// カップ戦（ルヴァン杯・天皇杯）: 自クラブの日程と結果。試合は節の週の3日目（リーグ戦は5日目）
export function Cups({ state }) {
  const name = (i) => state.league.clubs[i].name, own = state.league.clubs.findIndex((c) => c.name === state.club.name);
  return html`${Object.keys(CUPS).map((id) => {
    const b = cupBracket(state, id), rows = b.stages.flatMap((st, i) => st.ties.filter((t) => t.own).map((t) => ({ stage: i, tie: t })));
    return html`<section class="card"><h2>${b.name}</h2>
      <p class="muted">${CUP_STAGES.length}回勝つと優勝（16クラブの1発勝負。同点は${CUPS[id].rules.et ? '延長・' : ''}PK）。${CUPS[id].rotate ? '若手・出番の少ない選手を多く使います。' : ''}${b.champion ? ' 優勝！' : b.out !== null ? ` ${CUP_STAGES[b.out]}で敗退。` : ''}</p>
      <table class="sx-table"><tr><th>段階</th><th>日程</th><th>相手</th><th>結果</th></tr>
        ${rows.map(({ stage, tie }) => html`<tr class=${tie.winner === own ? 'own-row' : ''}><td>${CUP_STAGES[stage]}</td><td>第${CUPS[id].weeks[stage] + 1}節の週</td><td>${name(tie.home === own ? tie.away : tie.home)}</td>
          <td>${tie.score ? `${tie.winner === own ? '勝ち' : '負け'} ${tie.home === own ? tie.score[0] : tie.score[1]} - ${tie.home === own ? tie.score[1] : tie.score[0]}${tie.pk ? `（PK ${tie.home === own ? tie.pk[0] : tie.pk[1]} - ${tie.home === own ? tie.pk[1] : tie.pk[0]}）` : ''}` : '予定'}</td></tr>`)}</table></section>`;
  })}`;
}
export function Week({ state, onNext, onReport }) {
  const [tab, setTab] = useState('week');
  const items = [['week', '今週'], ['player', '選手'], ['table', '順位表'], ['cups', 'カップ戦'], ['team', html`チーム<wbr/>情報`], ...(onReport ? [['report', 'レポート']] : [])];
  return html`<${PlanNav} hero=${state.hero} current=${tab} items=${items} onSelect=${(id) => (id === 'report' ? onReport() : setTab(id))}/>
    <div class="sx-body sx-two sx-planning" hidden=${tab !== 'week'}><${Status} state=${state}/><${Menu} key=${state.round} state=${state} onNext=${onNext} withInstr hidden=${tab !== 'week'}/></div>
    ${tab === 'team' ? html`<${TeamInfo} state=${state}/>` : tab !== 'week' ? html`<div class="sx-body">${tab === 'player' ? html`<${Player} state=${state}/>` : tab === 'cups' ? html`<${Cups} state=${state}/>` : html`<${Table} state=${state}/>`}</div>` : null}`;
}
