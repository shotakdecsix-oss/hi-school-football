// 週の画面: 要求・評価・調子・疲労・意識・習得ゲージと、今週の練習（場面と強度）。
import { html, useState } from './vendor/preact-htm.js';
import { matchRequest } from '../sim/success/request.js';
import { nextFixture } from '../sim/success/fixture.js';
import { standings } from '../sim/success/league.js';
import { cupBracket, cupFixture } from '../sim/success/cup.js';
import { CUPS, CUP_STAGES } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { ROLES, GAUGE_MAX, EVAL_MIN, LV_MAX, LV_GAUGE } from '../sim/success/consts.js';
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
import { SuccessIcon } from './successIcons.js';
import { TeamInfo } from './successTeam.js';
import { BANK_FULL, remain } from './successFeel.js';
import { GrowthChart } from './successGrowth.js';
import { REQUEST_TEXT, FRUIT_TEXT, FORM_NAMES, STATUS_NAMES, POSITION_NAMES, ability, signed, traitCount, traitFull, traitLimitNote, gaugeText, traitName, traitList, levelText, levelEffect } from './successText.js';

export const Meter = ({ value, max = 100, label, text }) => html`<div class="sx-meter"><span>${label}</span>
  <i role="meter" aria-label=${label} aria-valuenow=${value} aria-valuetext=${text} aria-valuemin="0" aria-valuemax=${max}><b style=${{ width: `${Math.round(100 * value / max)}%` }}></b></i><span>${text ?? value}</span></div>`;
export function Requests({ match, season, icons = false }) {
  return html`<div class="sx-request"><p><span class="eyebrow">${icons ? html`<${SuccessIcon} name="target"/>` : null}今節の要求</span><strong>${SCENES[match].name}</strong><small>${REQUEST_TEXT[match]}</small></p>
    <p><span class="eyebrow">${icons ? html`<${SuccessIcon} name="week"/>` : null}シーズンの要求</span><strong>${SCENES[season].name}</strong><small>${REQUEST_TEXT[season]}</small></p></div>`;
}
function Status({ state }) {
  const hero = state.hero, cond = hero.play.cond, out = injured(hero, matchDay(state)), fixture = nextFixture(state), cup = cupFixture(state);
  const opponent = state.league.clubs[fixture.isHome ? fixture.away : fixture.home];
  const gauges = Object.entries(hero.gauge);
  return html`<section class="card">
    <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="week"/></span><div>
      <span class="eyebrow">第${state.round + 1}節</span><h2>${fixture.isHome ? 'ホーム' : 'アウェー'} vs <${ClubMark} name=${opponent.name}/>${opponent.name}</h2>
    </div></header>
    ${ntNotices(state).map((n) => html`<p class=${n.kind === 'next' ? 'muted' : 'sx-met'}><strong>${n.kind === 'next' ? '代表' : '日本代表'}</strong> ${n.text}</p>`)}
    ${cup ? html`<p><strong>${CUPS[cup.cup].name} ${CUP_STAGES[cup.stage]}</strong>（週の3日目）vs ${state.league.clubs[cup.isHome ? cup.away : cup.home].name}</p>` : null}
    <${Requests} match=${matchRequest(state)} season=${state.manager.seasonRequest} icons/>
    <div class="sx-player-status">
      <${Meter} label="監督の評価" value=${hero.eval}/>
      <p class="muted">立場：${ROLES[state.club.role].name}（基準 ${ROLES[state.club.role].eval}・下限 ${EVAL_MIN}）</p>
      <${Meter} label="疲労" value=${cond.fatigue}/>
      <p>調子：${FORM_NAMES[cond.form]}${out ? html` ・ <b class="sx-warn">${INJURIES[cond.injury.kind].name}で離脱中（あと${cond.injury.until - state.clock.day}日）</b>` : null}</p>
      <p>意識：${hero.focus ? `${SCENES[hero.focus.scene].name}（残り${hero.focus.weeks}週）` : 'なし'}</p>
      <p>${traitCount(hero)}：${traitList(hero)}</p>
      ${traitFull(hero) ? null : gauges.map(([id, n]) => html`<${Meter} label=${SCENES[id].name} value=${n} max=${GAUGE_MAX} text=${`${gaugeText(n)}/${GAUGE_MAX}`}/>`)}
    </div></section>`;
}
// 今週の選択: ①練習（場面と強度）②試合指示（個人指示。試合前画面と同じ部品）。保存は増やさず、決めた指示は試合前へ渡すだけ。
// タブの左端に主人公の顔を常に出す（週の画面・キャンプ共通。表情は調子）
export const HeroFace = ({ hero }) => html`<span class="sx-hero-face" title=${`${hero.name.join(' ')}（調子：${FORM_NAMES[hero.play.cond.form]}）`}><${Portrait} player=${hero} size=${40}/></span>`;
function TrainingLevel({ hero, id }) {
  const max = LV_GAUGE[traitLevel(hero, id) - 1];
  return max ? html`<small class="sx-training-level">レベル上げ <span>${levelText(hero, id)}</span>
    <i aria-hidden="true" style=${{ '--level-progress': `${(hero.lvGauge?.[id] ?? 0) / max * 100}%` }}></i></small>` :
    html`<small class="sx-training-max">${levelText(hero, id)}</small>`;
}
export function Menu({ state, onNext, label = '練習して試合前へ', title = '今週の練習', withInstr = false }) {
  const [scene, setScene] = useState(state.plan?.scene ?? null), [intensity, setIntensity] = useState(state.plan?.intensity ?? 'normal');
  const [step, setStep] = useState('train'), [instr, setInstr] = useState(undefined); // instr: undefined=意識の初期値 / null=指示なし
  const hero = state.hero, request = state.phase === 'camp' ? null : matchRequest(state), full = traitFull(hero);
  const group = (kind, title) => html`<h3 class="sx-icon-title"><${SuccessIcon} name=${kind}/>${title}</h3>
    ${kind === 'trait' && full && state.phase !== 'camp' ? html`<p class="sx-warn">${traitCount(hero)}。${traitLimitNote(hero)}</p>` : null}
    <div class="sx-scenes sx-training-scenes">${Object.values(SCENES).filter((s) => s.kind === kind).map((s) => html`
    <button key=${s.id} aria-pressed=${scene === s.id} onClick=${() => setScene(s.id)}><b>${s.name}</b>
      <small>${s.id === request ? '今節の要求' : s.id === state.manager.seasonRequest ? '年間の要求' : ''}</small>
      ${hero.play.traits.includes(s.id) ? html`<${TrainingLevel} hero=${hero} id=${s.id}/>` :
        html`<small>${kind === 'trait' && full ? '上限' : hero.gauge[s.id] ? `${gaugeText(hero.gauge[s.id])}/${GAUGE_MAX}` : ''}</small>`}
    <small class="sx-gain">↑${Object.keys(s.weights).slice(0, 2).map((k) => ABILITY_LABELS[k]).join('・')}</small></button>`)}</div>`;
  let preview = null, previewError = '';
  if (withInstr && step === 'instr') {
    try { preview = prepareMatch(setTraining(state, { scene: scene ?? Object.keys(SCENES)[0], intensity }), instr === undefined ? {} : { instr }); } catch (e) { previewError = e.message; }
  }
  const go = html`<div class="sx-next sx-training-next"><div class="sx-seg" role="group" aria-label="強度">${Object.entries(INTENSITIES).map(([id, v]) => html`<button aria-pressed=${intensity === id} onClick=${() => setIntensity(id)}>${v.name}</button>`)}</div>
      <button class="primary" disabled=${!scene} onClick=${() => onNext({ scene, intensity }, instr)}>${label}</button></div>`;
  return html`<section class="card"><header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="train"/></span><h2>${title}</h2></header>
    ${withInstr ? html`<div class="sx-seg sx-steps" role="group" aria-label="今週の選択">${[['train', '① 練習'], ['instr', '② 試合指示']].map(([id, name]) => html`<button aria-pressed=${step === id} onClick=${() => setStep(id)}><${SuccessIcon} name=${id}/>${name}${id === 'instr' && instr !== undefined ? '（変更あり）' : ''}</button>`)}</div>` : null}
    ${step === 'train' ? html`${group('trait', '特性系（積み重ねると習得）')}${group('instr', '指示系（意識の間、個人指示の初期値）')}
    <div class="sx-pick">${scene ? html`<p><strong>${SCENES[scene].name}</strong>：伸びやすい能力 ${Object.entries(SCENES[scene].weights).map(([k]) => ABILITY_LABELS[k]).join('・')}</p>
      <p class="muted">練習の成果：${FRUIT_TEXT[scene]}</p>` : html`<p class="muted">場面を1つ選んでください。</p>`}</div>` :
      previewError ? html`<p class="sx-error" role="alert">${previewError}</p>` :
      preview && (preview.status === 'start' || preview.status === 'bench') ? html`<p class="muted">今節の相手：${preview.opponent}。ここで決めた指示が試合前に入ります（試合前・試合中も変えられます）。起用は練習後に発表されます。</p>
        <${Instructions} prepared=${preview} onInstr=${(v) => setInstr(v)}/>` :
      html`<p class="muted">今節は出番が見込めないため、指示はありません（練習後の発表で出番があれば試合前に決められます）。</p>`}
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
    <${GrowthChart} state=${state}/>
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
  return html`<nav class="sx-tabs sx-plan-tabs"><${HeroFace} hero=${state.hero}/>${[['week', '今週'], ['player', '選手'], ['table', '順位表'], ['cups', 'カップ戦'], ['team', 'チーム情報']].map(([id, name]) => html`<button aria-pressed=${tab === id} onClick=${() => setTab(id)}><${SuccessIcon} name=${id}/>${name}</button>`)}
      ${onReport ? html`<button onClick=${onReport}><${SuccessIcon} name="report"/>前節のレポート</button>` : null}</nav>
    <div class="sx-body sx-two sx-planning" hidden=${tab !== 'week'}><${Status} state=${state}/><${Menu} key=${state.round} state=${state} onNext=${onNext} withInstr/></div>
    ${tab === 'team' ? html`<${TeamInfo} state=${state}/>` : tab !== 'week' ? html`<div class="sx-body">${tab === 'player' ? html`<${Player} state=${state}/>` : tab === 'cups' ? html`<${Cups} state=${state}/>` : html`<${Table} state=${state}/>`}</div>` : null}`;
}
