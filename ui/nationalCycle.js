// 日本代表監督モードの周期の画面（B23 D-5）: 進行表・次の試合（遊ぶ／簡易）・予選表と大会・成績。文字より絵とゲージ。
import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { ModeNav, HeadRow } from './bars.js';
import { ScreenHelp } from './coachHelp.js';
import { Q } from './dashboard.js';
import { NATIONS } from '../data/nations.js';
import { NT, NT_CUP_RESULT } from '../sim/national/consts.js';
import { YEARS, timelineOf, isLegacy, runOf, currentStep, nextGame, qualTable, cupView, simGame, simStep, simCycle, ownStrength, canCall, callMade } from '../sim/national/cycle.js';
import { KIND_NAME, foeRatio } from './nationalPlay.js';
import { StrengthRatio } from './strengthRatio.js';
import { NT_KIT } from '../sim/success/consts.js';
import { nationKit } from '../data/teamKits.js';
import { matchKits } from '../data/kits.js';
import { NationalCrest, NationalStadium } from './nationalArt.js';
import { NationFlag } from './nationFlag.js';
import { ResultMark } from './resultOverlay.js';
import {SoundSettings} from './matchControls.js';

const ICON = { friendly: 'ball', qual: 'table', ac: 'medal', wc: 'crown' };
const nameOf = Object.fromEntries(NATIONS.map((n) => [n.id, n.name]));
const outcome = (g) => g.score[0] > g.score[1] || (g.score[0] === g.score[1] && g.pk && g.pk[0] > g.pk[1]) ? 'w' : g.score[0] === g.score[1] && !g.pk ? 'd' : 'l';
const scoreText = (g) => `${g.score[0]}-${g.score[1]}${g.pk ? `(${g.pk[0]}-${g.pk[1]})` : ''}`;
const matchScore = (game) => game.score.join('–') + (game.pk ? `（PK ${game.pk.join('–')}）` : '');
export const resultName = (v) => (v == null ? '—' : v < 0 ? '出場なし' : NT_CUP_RESULT[v]);

const Chip = ({ g }) => html`<span class=${`nat-chip ${outcome(g)}`}>${scoreText(g)}</span>`;

function Overlay({ title, onClose, children }) {
  return html`<div class="pro-overlay"><section class="card nat-over"><header><h2>${title}</h2><button onClick=${onClose}>閉じる</button></header><div class="nat-over-body">${children}</div></section></div>`;
}
const rankText = (h) => (h.q2 && !h.q2.ok ? `2次${h.q2.rank}位×` : `${h.qual.rank}位${h.qual.ok ? '' : '×'}`);

function CupList({ state }) {
  const b = cupView(state);
  if (!b) return null;
  return html`<ol class="nat-games">${b.games.map((g) => html`<li key=${g.k}><small>${g.stage === 'G' || typeof g.stage !== 'number' ? 'G' : g.stage}</small><span>${nameOf[g.opp] ?? g.opp}</span><${Chip} g=${g}/></li>`)}
    ${b.next ? html`<li class="next"><small>${b.next.ko ? 'KO' : 'G'}</small><span>${nameOf[b.next.opp] ?? b.next.opp}</span><${LineIcon} name="next"/></li>` : null}</ol>`;
}
function History({ state }) {
  if (!state.history.length) return html`<p class="nat-why">まだ終えた周期がありません。</p>`;
  return html`<div class="nat-history-heading"><${NationFlag} id="jpn" name="日本"/><strong>代表戦績</strong></div>
    <table class="nat-table nat-history"><thead><tr><th>周期</th><th title="親善試合" aria-label="親善試合"><${LineIcon} name="ball"/></th><th title="W杯予選" aria-label="W杯予選"><${LineIcon} name="table"/></th><th title="アジアカップ" aria-label="アジアカップ"><${LineIcon} name="medal"/></th><th title="W杯" aria-label="W杯"><${LineIcon} name="crown"/></th></tr></thead>
    <tbody>${state.history.map((h) => html`<tr key=${h.cycle}><td>${h.cycle}</td><td>${h.fr.join('-')}</td><td>${rankText(h)}</td><td>${resultName(h.ac)}</td><td class=${h.wc===6?'nat-world-winner':''}>${resultName(h.wc)}</td></tr>`)}</tbody></table>`;
}


function HomeDialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return html`<dialog ref=${ref} class="nat-over nat-home-dialog" aria-label=${title} onClose=${onClose}>
    <header><h2>${title}</h2><button onClick=${() => ref.current.close()}>閉じる</button></header>
    <div class="nat-over-body">${children}</div>
  </dialog>`;
}

export const stepName = (info) => info.kind === 'qual' && info.stage > 1 ? 'W杯' + info.stage + '次予選' : KIND_NAME[info.kind];
const cupStatus = (ok) => ok === null ? '出場未定' : ok ? '出場' : '不出場';
const HOME_HELP = [
  '1試合ずつ進みます。「招集へ」で名簿を確定し、「試合準備へ」でスタメンと指示を確認できます。',
  '親善試合・予選の各開催枠や大会の初戦までは招集をやり直せます。同じ開催枠の残り試合では名簿を引き継ぎます。',
  '相手の強さの帯は、同じ年代の日本代表を中央の目盛りにした目安です。',
  '「簡易で進める」では観戦を省き、選んだ範囲の結果を確定します。',
];

function QuickPlay({ event, onClose, onGame, onStep, onCycle }) {
  const [range, setRange] = useState(null);
  const stepLabel = '今回の' + event + 'の残り';
  const choices = [
    { label: '次の1試合', icon: 'skip', run: onGame },
    { label: stepLabel, icon: 'speed', run: onStep },
    { label: '4年間の終了まで', icon: 'stairs', run: onCycle },
  ];
  const execute = (run) => { onClose(); run(); };
  return html`<${HomeDialog} title="簡易で進める" onClose=${onClose}>
    <p>観戦せず結果を確定します。観戦と同じ戦術・計算です（1試合に数秒。4年分は数分）。未招集のときは前回の名簿を使用。条件に合わない場合はおまかせになります。</p>
    ${range ? html`<p role="status">「${range.label}」を簡易で進めますか？</p>
      <div class="nat-btns"><button onClick=${() => setRange(null)}>戻る</button><button class="primary" onClick=${() => execute(range.run)}>確定して進む</button></div>`
      : html`<div class="nat-btns">${choices.map((choice, index) => html`<button key=${choice.icon} onClick=${() => index === 0 ? execute(choice.run) : setRange(choice)}><${LineIcon} name=${choice.icon}/> ${choice.label}</button>`)}</div>`}
  <//>`;
}

export function NationalNav({ page, busy, matchReady, onHome, onPlayers, onTactics, onPlay, onSchedule }) {
  const go = { home: onHome, players: onPlayers, tactics: onTactics, play: onPlay, schedule: onSchedule };
  const item = (id, label, icon, disabled) => ({ id, label, disabled, icon: html`<${LineIcon} name=${icon}/>` });
  return html`<${ModeNav} class="nat-home-nav" current=${page} onSelect=${(id) => go[id]?.()} items=${[
    item('home', 'ホーム', 'home'), item('players', '選手', 'player', busy), item('tactics', '戦術', 'instr', busy || !matchReady),
    item('play', '試合', 'ball', busy || !matchReady), item('schedule', '大会', 'cups')]}/>`;
}

export function CycleScreen({ state, recent, profile, notice, busy, onPlay, onCall, onTactics, onPlayers, onSchedule, onGame, onStep, onCycle, onNext, onSaves, onTitle }) {
  const [over, setOver] = useState(null);
  const close = () => setOver(null);
  const info = currentStep(state), ng = nextGame(state), run = runOf(state);
  const end = state.phase === 'cycleEnd', called = callMade(state), canChangeCall = canCall(state);
  const last = state.history[state.history.length - 1];
  const cupKind = info?.kind === 'ac' || info?.kind === 'wc';
  const shown = cupKind ? run.cup : run.cur;
  const event = info ? stepName(info) : '';
  const number = ng ? ng.k + 1 : null;
  const order = number === null ? '相手未定' : cupKind ? '第' + number + '戦' : number + '/' + NT.games;
  const action = called ? '試合準備へ' : '招集へ';
  const plan = info ? timelineOf(state).slice(info.i, info.i + 4) : [];
  const legacy = isLegacy(state);
  const q2 = plan.some((step) => step.kind === 'ac' || step.kind === 'wc') && !legacy ? qualTable(state, 2).ok : null;
  const attendance = (step) => step.kind === 'ac' ? cupStatus(legacy || q2) : step.kind === 'wc'
    ? cupStatus(q2 === false ? false : qualTable(state, legacy ? 0 : 3).ok) : '';
  return html`<div class="nat-home">
    <${NationalNav} page="home" busy=${busy} matchReady=${!!ng} onPlayers=${onPlayers} onTactics=${onTactics} onPlay=${onPlay} onSchedule=${onSchedule}/>
    <${HeadRow} class="nat-home-bar" right=${html`<small class="bar-state nat-home-notice" role="status">${notice}</small>
      <${ScreenHelp} topic="代表ホーム" lines=${HOME_HELP}/>
      <button class="settings-button" aria-label="設定" title="設定" onClick=${() => setOver('settings')}>⚙</button>`}
      main=${html`<button class="primary nat-home-primary" disabled=${busy || (!end && !ng)} onClick=${end ? onNext : onPlay}>${end ? '次の4年間へ' : action} <${LineIcon} name="next"/></button>`}>
      <${NationalCrest} size=${32}/>
      <div class="nat-home-year"><small>日本代表</small><strong>監督${end ? state.cycle.no * YEARS : info?.season}年目</strong></div>
      <span class="nat-home-event">${end ? '4年間終了' : event + (number === null ? '' : ' 第' + number + '戦')}</span>
    </${HeadRow}>
    <div class="nat-home-content">
      <section class="nat-home-todo" aria-label="今やること">
        <strong><${LineIcon} name="next"/> 今やること</strong>
        ${end ? html`<span>次の4年間へ</span>` : html`
          <button disabled=${busy || !ng || !canChangeCall} onClick=${onCall}><${LineIcon} name=${called ? 'check' : 'team'}/> ${called ? '招集済み' : '未招集'}</button>
          <button disabled=${busy || !ng} onClick=${onTactics}><${LineIcon} name="instr"/> 戦術を確認</button>`}
      </section>
      <section class="nat-home-card" aria-label=${end ? '4年間の成績' : '次の試合'}>
        ${end ? html`<header><h2><${LineIcon} name="medal"/> 4年間の成績</h2>
          <button onClick=${() => setOver('history')}><${LineIcon} name="report"/> 成績</button></header>
          <p class="nat-sum"><span><${LineIcon} name="ball"/> 親善 ${last?.fr.join('-')}</span><span><${LineIcon} name="table"/> 予選 ${last ? rankText(last) : '—'}</span>
            <span><${LineIcon} name="medal"/> アジア杯 ${resultName(last?.ac)}</span><span><${LineIcon} name="crown"/> W杯 ${resultName(last?.wc)}</span></p>`
          : html`<header><h2><${LineIcon} name="cups"/> 次の試合</h2><small>${event} ${order}</small></header>
            <div class="nat-hero-art">
              <${NationalStadium}/>
              <p class="nat-home-foe"><span><${NationFlag} id="jpn" name="日本"/> 日本</span><b class="nat-vs">VS</b>
                <span>${ng ? html`<${NationFlag} id=${ng.opp} name=${ng.name}/> ${ng.name}` : '未定'}</span></p>
            </div>
            ${ng ? (() => { const b = foeRatio(state, ng), r = Math.round(b.ratio); // 色は試合の 2D と同じ決め方にする（日本がホーム）
              const [us, them] = matchKits([NT_KIT, nationKit(ng.opp) ?? { main: ng.color[0], alt: ng.color[1] }], 0);
              return html`<div class="nat-home-strength"><small>戦力比較</small>
                <${StrengthRatio} ratio=${b.ratio} label=${`戦力比較 日本${r}、${ng.name}${100 - r}`} leftText=${'日本 ' + r + '%'} rightText=${(100 - r) + '% ' + ng.name} leftColor=${us.shirt} rightColor=${them.shirt}/></div>`; })() : null}
            <div class="nat-home-actions">
              <button class="nat-home-link" disabled=${busy || !ng} onClick=${onPlay}>${action} <${LineIcon} name="next"/></button>
              <button disabled=${busy || !ng} onClick=${() => setOver('quick')}><${LineIcon} name="skip"/> 簡易で進める</button>
              ${shown.length ? html`<div class="nat-home-scores" aria-label="開催枠の結果">${shown.map((game, i) => html`<${Chip} key=${i} g=${game}/>`)}</div>` : null}
            </div>
            <${Q} title="次の試合"><p>戦力比較は日本の今の先発（ベース戦術があればその11人）と相手の力の割合です。バーが長い方が強い（左が日本）。</p>
              <p>試合番号は現在の開催枠または大会での順番です。</p><//>`}
      </section>
      ${recent ? html`<section class="nat-home-card nat-home-result" aria-label="直近の結果">
        <h2><${LineIcon} name="report"/> 直近の結果</h2>
        <strong>日本 ${matchScore(recent)} ${recent.opponent}</strong>
        <small>${recent.competition}</small>
        <button onClick=${() => setOver('result')}>結果を見る</button>
      </section>` : null}
      ${plan.length ? html`<section class="nat-home-card nat-home-plan" aria-label="開催枠と次の予定">
        <header><h2><${LineIcon} name="week"/> 開催枠と次の予定</h2>
          <div class="nat-home-actions">
            ${cupKind ? html`<button onClick=${() => setOver('cup')}>大会の試合</button>` : null}
            <button onClick=${() => setOver('history')}><${LineIcon} name="report"/> 成績</button>
          </div>
        </header>
        <ol>${plan.map((step, i) => {
          const status = attendance(step);
          return html`<li key=${info.i + i} aria-current=${i === 0 ? 'step' : null}>
          <small>${i === 0 ? '開催中' : step.year + '年目'}</small>
          <b><${LineIcon} name=${ICON[step.kind]}/> ${stepName(step)}</b>
          ${status ? html`<small>${status}</small>` : null}
        </li>`;
        })}</ol>
      </section>` : null}
    </div>
    ${over === 'quick' ? html`<${QuickPlay} event=${event} onClose=${close} onGame=${onGame} onStep=${onStep} onCycle=${onCycle}/>` :
      over === 'result' ? html`<${HomeDialog} title="直近の結果" onClose=${close}>
        <p>${recent.competition} · ${recent.method}</p>
        <p class="nat-result-score"><${NationFlag} id="jpn" name="日本"/> 日本 ${matchScore(recent)} <${NationFlag} id=${NATIONS.find(n=>n.name===recent.opponent)?.id} name=${recent.opponent}/> ${recent.opponent}</p>
        <p><${ResultMark} outcome=${{w:'win',d:'draw',l:'loss'}[outcome(recent)]}/> ${{ w: '勝利', d: '引き分け', l: '敗戦' }[outcome(recent)]}</p><//>` :
      over === 'settings' ? html`<${HomeDialog} title="設定" onClose=${close}><p>${profile}</p>
        <${SoundSettings}/>
        <div class="nat-btns"><button disabled=${busy} onClick=${() => { close(); onSaves(); }}><${LineIcon} name="save"/> セーブ</button>
          <button disabled=${busy} onClick=${onTitle}><${LineIcon} name="flag"/> タイトル</button></div><//>` :
      over ? html`<${Overlay} title=${over === 'cup' ? KIND_NAME[info.kind] : '代表戦績'} onClose=${close}>
        ${over === 'cup' ? html`<${CupList} state=${state}/>` : html`<${History} state=${state}/>`}<//>` : null}
  </div>`;
}
export { simGame, simStep, simCycle, ownStrength };
