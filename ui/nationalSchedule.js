// B23: 代表の保存内容から、大会・日程の表示を組み立てる。
import { html, useLayoutEffect, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { ScreenHelp } from './coachHelp.js';
import { LineIcon } from './lineIcon.js';
import { ResultMark } from './resultOverlay.js';
import { NationalNav, stepName } from './nationalCycle.js';
import { KIND_NAME } from './nationalPlay.js';
import { NATIONS } from '../data/nations.js';
import { ntOpponents } from '../sim/national/call.js';
import { NT, NT_CUP_RESULT } from '../sim/national/consts.js';
import { callMade, currentStep, cupView, groupOf, isLegacy, nextGame, qualStage, qualTable, runOf, seasonOf, timelineOf } from '../sim/national/cycle.js';
import { NationFlag } from './nationFlag.js';
import { NationalCrest } from './nationalArt.js';
import { TabRow, HeadRow, GearMenu } from './bars.js';

const NAMES = Object.fromEntries(NATIONS.map((n) => [n.id, n.name]));
const TABS = [['予定', 'week'], ['結果', 'report'], ['大会表', 'cups']];
const HELP = [
  '予定は監督就任からの年順です。「開催中」の行に次の相手と、その開催枠または大会での試合順を表示します。',
  '未定は相手がまだ表示できない状態です。出場未定は予選の結果待ち、不出場は敗退確定です。2次予選で敗退すると3次の開催枠は親善試合になります。',
  '結果には、今の開催枠の親善試合、今の周期の予選、開催中の本大会を表示します。終了した親善試合の枠・本大会・過去の周期は、保存済みの通算成績を表示します。スコアは日本が左です。',
  '大会表では予選の順位と、開催中の本大会の日本の組・決勝トーナメントを確認できます。',
];

const qualName = (stage) => stepName({ kind: 'qual', stage });
const scoreLabel = (game) => game.score.join('–') + (game.pk ? '（PK ' + game.pk.join('–') + '）' : '');
const resultLabel = (result) => result < 0 ? '不出場' : NT_CUP_RESULT[result];
const entryLabel = (accepted) => accepted === null ? '出場未定' : accepted ? '出場' : '不出場';

function SchedulePlan({ state, plan, info, next, entry, busy, onPlay }) {
  const active = useRef(null);
  useLayoutEffect(() => {
    const row = active.current, container = row?.closest('.nat-schedule-body');
    if (container) container.scrollTop = row.offsetTop;
  }, []);
  return html`<div class="fixture-pages nat-calendar">${plan.map(({ year, steps }) => html`
    <section key=${year} ref=${year === (info?.year ?? plan.at(-1).year) ? active : null}>
      <h2>監督${seasonOf(state, year)}年目</h2>
      <div class="nat-calendar-rows">${steps.map((step) => {
        const current = step.index === info?.i;
        const past = step.index < state.cycle.step;
        const cup = step.kind === 'ac' || step.kind === 'wc';
        const status = current ? '開催中' : cup ? past && entry[step.kind] === true ? '終了' : entryLabel(entry[step.kind])
          : past ? '終了' : '未定';
        return html`<article key=${step.index} class="compact-fixture soft-card" aria-current=${current ? 'step' : null}>
          <span class="match-badge">${cup ? html`<${LineIcon} name="cups"/>` : '第' + (step.w + 1) + '枠'}</span>
          <strong>${stepName(step)}</strong>
          ${current ? html`<span class="nat-current-match"><b>次の試合</b> ${next ? html`<${NationFlag} id=${next.opp} name=${next.name}/> ${next.name} · 第${next.k+1}戦` : '未定'}</span>` : null}
          <span class="nat-calendar-status">${status}</span>
          ${current && next ? html`<button disabled=${busy} onClick=${onPlay}>${callMade(state) ? '試合準備へ' : '招集へ'}</button>` : null}
        </article>`;
      })}</div>
    </section>`)}</div>`;
}

// 予選は保存済みスコアの並びを開催枠と組に対応させる。過去の親善と本大会のスコアは復元できない。
function savedGames(state, steps, info, run, cup, legacy) {
  const games = [], groups = new Map(), played = new Map();
  let index = 0;
  for (const step of steps) {
    if (step.kind !== 'qual') continue;
    const stage = legacy ? 0 : step.stage;
    if (!groups.has(stage)) groups.set(stage, groupOf(state, stage));
    const group = groups.get(stage);
    for (let game = 0; game < NT.games && index < run.qual.length; game++, index++) {
      const ordinal = played.get(stage) ?? 0;
      games.push({ step, game, foe: group[ordinal % group.length].name, result: run.qual[index], round: '第' + (ordinal + 1) + '戦' });
      played.set(stage, ordinal + 1);
    }
    if (index === run.qual.length) break;
  }
  if (info?.kind === 'friendly' && run.cur.length) {
    const foes = ntOpponents({ seed: state.seed, season: info.season, window: info.window, team: 'a' });
    run.cur.forEach((result, game) => games.push({ step: steps[info.i], game, foe: foes[game]?.name, result }));
  }
  for (const game of cup?.games ?? []) {
    games.push({ step: steps[info.i], game: game.k, foe: NAMES[game.opp], result: game, round: game.stage });
  }
  return games.sort((a, b) => b.step.index - a.step.index || b.game - a.game);
}

function ScheduleResults({ state, run, games }) {
  const summaries = state.history.filter((h) => h.cycle !== state.cycle.no).slice().reverse();
  const cupKinds = ['ac', 'wc'].filter((kind) => run[kind] !== null);
  const friendly = run.fr.some(Boolean);
  return html`<div class="fixture-pages">
    ${games.map(({ step, game, foe, result, round }) => {
      const [home, away] = result.score;
      const margin = home - away || (result.pk ? result.pk[0] - result.pk[1] : 0);
      return html`<article key=${step.index + ':' + game} class="compact-fixture soft-card">
        <span class="match-badge">${seasonOf(state, step.year)}年目</span>
        <span>${stepName(step)}${round ? ' · ' + round : ''}</span>
        <strong>${foe ?? '未定'}</strong>
        <span class="fixture-score"><${ResultMark} outcome=${margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw'}/> ${scoreLabel(result)}</span>
      </article>`;
    })}
    ${friendly ? html`<article class="compact-fixture soft-card"><${LineIcon} name="ball"/><strong>今周期の親善試合</strong><span>${run.fr[0]}勝 ${run.fr[1]}分 ${run.fr[2]}敗</span></article>` : null}
    ${cupKinds.map((kind) => html`<article key=${kind} class="compact-fixture soft-card"><${LineIcon} name="cups"/><strong>${KIND_NAME[kind]}</strong><span>${resultLabel(run[kind])}</span></article>`)}
    ${summaries.map((h) => html`<article key=${h.cycle} class="compact-fixture soft-card nat-past-summary">
      <span class="match-badge">${seasonOf({ cycle: { no: h.cycle } }, 1)}〜${seasonOf({ cycle: { no: h.cycle } }, 4)}年目</span>
      <strong>親善 ${h.fr[0]}勝 ${h.fr[1]}分 ${h.fr[2]}敗</strong>
      <span>${qualName(!h.q2 ? 0 : h.q2.ok ? 3 : 2)} ${h.qual.rank}位</span>
      <span>アジア杯 ${h.ac === null ? '—' : resultLabel(h.ac)}</span><span>W杯 ${h.wc === null ? '—' : resultLabel(h.wc)}</span>
    </article>`)}
    ${!games.length && !friendly && !cupKinds.length && !summaries.length ? html`<p class="empty-state">まだ試合結果はありません</p>` : null}
  </div>`;
}

function Standings({ rows, label, pass }) {
  return html`<table class="nat-table" aria-label=${label}>
    <thead><tr><th>位</th><th>国</th><th>試</th><th>点</th><th>勝分負</th><th>差</th></tr></thead>
    <tbody>${rows.map((row, index) => {
      const diff = row.gf - row.ga;
      return html`<tr key=${row.id} class=${(row.id === 'jpn' ? 'me' : '') + (pass && index === 1 ? ' cut' : '')}>
        <td>${index + 1}</td><th scope="row"><${NationFlag} id=${row.id} name=${NAMES[row.id]}/> ${NAMES[row.id]}</th><td>${row.p}</td><td>${row.pts}</td><td>${row.w}-${row.d}-${row.l}</td><td>${diff > 0 ? '+' : ''}${diff}</td>
      </tr>${pass && index === 1 ? html`<tr class="nat-cut" key="cut"><td colspan="6">▲ ${pass}</td></tr>` : null}`;
    })}</tbody>
  </table>`;
}

function CupTable({ cup }) {
  return html`
    <h2>日本の組</h2>
    <${Standings} rows=${cup.groups[cup.jpnGroup].table} label="日本のグループ順位表"/>
    ${cup.stages.map(({ name, ties }) => html`<section class="nat-cup-round" key=${name}>
      <h2>${name}</h2>
      ${ties.map((tie) => html`<article class="compact-fixture soft-card" key=${tie.a + ':' + tie.b}>
        <strong><${NationFlag} id=${tie.a} name=${NAMES[tie.a]}/> ${NAMES[tie.a]} 対 <${NationFlag} id=${tie.b} name=${NAMES[tie.b]}/> ${NAMES[tie.b]}</strong><span>${scoreLabel(tie)}</span>
      </article>`)}
      ${cup.next?.stage === name ? html`<p class="nat-current-match">次の試合 · 日本 対 ${NAMES[cup.next.opp] ?? '未定'}</p>` : null}
    </section>`)}`;
}

function CompetitionTable({ state, legacy, entry, q2, cup, run, selected, setSelected }) {
  const choices = [...(legacy ? [0] : [2, 3]), 'ac', 'wc'];
  const name = (key) => typeof key === 'number' ? qualName(key) : KIND_NAME[key];
  const qualifier = typeof selected === 'number';
  const wait = selected === 3 && q2 !== true;
  const qual = qualifier && !wait ? qualTable(state, selected) : null;
  const currentCup = cup?.id === selected;
  const status = qual ? qual.done ? qual.ok ? '通過' : '敗退' : qual.matchday ? '進行中' : '開始前'
    : wait ? q2 === false ? '不出場' : '出場未定'
    : currentCup ? '開催中' : run[selected] !== null ? resultLabel(run[selected]) : entryLabel(entry[selected]);
  return html`
    <div class="competition-controls nat-competition-controls">
      <select aria-label="大会を選ぶ" value=${selected} onChange=${(e) => setSelected(choices.find((k) => String(k) === e.currentTarget.value))}>
        ${choices.map((key) => html`<option key=${key} value=${key}>${name(key)}</option>`)}
      </select>
      <span>${status}</span>
    </div>
    ${qual ? html`<div class="nat-qual">
      <${Standings} rows=${qual.table} label=${name(selected) + '順位表'} pass=${selected === 2 ? '3次へ' : 'W杯へ'}/>
      ${qual.round.length ? html`<section class="nat-cup-round"><h2>第${qual.matchday}戦の結果</h2>
        <ul class="nat-round">${qual.round.map((game) => html`<li key=${game.a}><span>${game.a}</span><b>${scoreLabel(game)}</b><span>${game.b}</span></li>`)}</ul></section>` : null}
      </div>` : currentCup ? html`<${CupTable} cup=${cup}/>`
      : html`<p class="empty-state">${run[selected] >= 0 && run[selected] !== null ? '大会の成績は「結果」で確認できます。' : entry[selected] === true ? '組み合わせは大会開始時に表示されます。' : '順位表はまだありません。'}</p>`}`;
}

export function NationalSchedule({ notice, onSaves, onTitle, state, busy, onHome, onPlayers, onTactics, onPlay }) {
  const info = currentStep(state), next = nextGame(state), run = runOf(state), legacy = isLegacy(state);
  const [tab, setTab] = useState('予定');
  const [selected, setSelected] = useState(() => info?.kind === 'ac' || info?.kind === 'wc' ? info.kind : qualStage(state));
  const model = useMemo(() => {
    const steps = timelineOf(state).map((step, index) => ({ ...step, index }));
    const years = [...new Set(steps.map(({ year }) => year))].map((year) => ({ year, steps: steps.filter((step) => step.year === year) }));
    const q2 = legacy ? null : qualTable(state, 2).ok;
    const accepted = (kind, eligible) => run[kind] === null ? eligible : run[kind] >= 0;
    const entry = { ac: accepted('ac', legacy || q2), wc: accepted('wc', q2 === false ? false : qualTable(state, legacy ? 0 : 3).ok) };
    const cup = cupView(state);
    return { years, q2, entry, cup, games: savedGames(state, steps, info, run, cup, legacy) };
  }, [state]);
  return html`<div class="nat-home nat-schedule">
    <${NationalNav} page="schedule" busy=${busy} matchReady=${!!next} onHome=${onHome} onPlayers=${onPlayers} onTactics=${onTactics} onPlay=${onPlay}/>
    <${HeadRow} right=${html`<small class="bar-state" role="status">${notice}</small><${ScreenHelp} topic="大会・日程" lines=${HELP}/><${GearMenu}><button type="button" onClick=${onSaves}><${LineIcon} name="save"/> セーブ</button><button type="button" onClick=${onTitle}><${LineIcon} name="flag"/> タイトル</button></${GearMenu}>`}>
      <${NationalCrest} size=${32}/><strong>大会・日程</strong><span>日本代表 · 監督${seasonOf(state, info?.year ?? model.years.at(-1).year)}年目</span></${HeadRow}>
    <section class="coach-screen schedule-screen soft-ui" aria-label="大会・日程">
      <${TabRow} label="大会・日程の表示" current=${tab} onSelect=${setTab}
        items=${TABS.map(([name, icon]) => ({ id: name, label: html`<${LineIcon} name=${icon}/> ${name}` }))}/>
      <div class="screen-body nat-schedule-body" key=${tab}>
        ${tab === '予定' ? html`<${SchedulePlan} state=${state} plan=${model.years} info=${info} next=${next} entry=${model.entry} busy=${busy} onPlay=${onPlay}/>` :
          tab === '結果' ? html`<${ScheduleResults} state=${state} run=${run} games=${model.games}/>` :
          html`<${CompetitionTable} state=${state} legacy=${legacy} entry=${model.entry} q2=${model.q2} cup=${model.cup} run=${run} selected=${selected} setSelected=${setSelected}/>`}
      </div>
    </section>
  </div>`;
}
