import {playMatchSound} from './sound.js';
import {useMatchCrowd} from './matchCrowd.js';
import { displayKits2d } from './kitContrast.js';
import './bars.js';
import {calculateToMinute} from './matchCalculation.js';
import {useMatchCalculation} from './matchCalcControl.js';
import {MatchHud} from './matchHud.js';
import {MatchControls,MatchStoryBand,useMatchStory} from './matchControls.js';
import {VsIntro} from './vsView.js';
// 試合前（起用・要求・個人指示・見方）と、試合（観戦・ハイライト・スキップ）。
import { abilityValueClass } from './abilityLabels.js';
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { commentary } from '../sim/matchSession.js';
import { heroSpell } from '../sim/success/match.js';
import { EVENT, HZ } from '../sim/matchSession.js';
import { slotPositions } from '../sim/friendly.js';
import { overall, HERO_ID } from '../sim/success/player.js';
import { standings } from '../sim/success/league.js';
import { SCENES } from '../sim/success/scenes.js';
import { matchClockLabel, matchClockLong, matchTimeLabel } from '../sim/matchClock.js';
import { goalNotices } from './goalOverlay.js';
import { CUP_STAGES, CHOICE } from '../sim/success/consts.js';
import { useMatchEffects, useKickoffFx, MatchEffects } from './matchEffects.js';
import { NamedScore, useMatchMax, useGoalQueue, GoalOverlay, AttackBadge, PitchButtons, pitch2d, Commentary, StatsMenuButton } from './matchView.js';
import { attackSign, attackSvg } from '../render/attackdir.js';
import { schoolKit, matchKits } from '../data/kits.js';
import { pitchSvg, VIEWBOX } from '../render/view2d.js';
import { Pitch3D } from './match3d.js';
import { WeatherForecast } from './weatherForecast.js';
import { successSeason } from '../sim/success/weather.js';
import { LiveStats, MatchStatsDialog } from './matchStats.js';
import { HeroLive } from './successLive.js';
import { usePreference } from './preferences.js';
import { RequestChips, Meter } from './successWeek.js';
import { SuccessIcon } from './successIcons.js';
import { describeWeather } from '../sim/weather.js';
import { highlights, heroBubble, timedFruits, starView, heroState } from './successHighlight.js';
import { STATUS_NAMES, STYLE_TEXT, ability } from './successText.js';
import { ChoicePanel, choiceResultText } from './successChoice.js';
import { HoldCam } from './drawShot.js';
import { replayPlan, shownRating } from '../sim/success/replay.js';
import { SceneIcon, RatingHud, BeatCard, MatchChoice, useChoiceSetting, followBox } from './successReplay.js';

const SEGMENTS = [['stay', '位置どり', ['後ろに残る', '指示なし', '前に残る'], '位置', ['後ろ', 'なし', '前']], ['shoot', '仕掛け', ['つなぐ', '指示なし', '撃つ'], '仕掛け', ['つなぐ', 'なし', '撃つ']], ['free', '動き', ['持ち場を守る', '指示なし', '自由に動く'], '動き', ['守る', 'なし', '自由']]];
const avg = (lineup) => lineup.starters.reduce((t, p) => t + overall(p), 0) / lineup.starters.length;
const styleWord = (style) => STYLE_TEXT[style].split('（')[0];
// 起用（B113）: 見出しは チーム名・陣形・型・先発の平均（ゲージ）。名簿は押すと開く
function Lineup({ title, lineup, style, open = false, scale }) {
  const positions = slotPositions(lineup.formation), mean = avg(lineup);
  const row = (p, pos) => html`<li class=${p.id === HERO_ID ? 'own-row' : ''}><b>${pos}</b><span>${p.id === HERO_ID ? '★' : ''}${p.name.join(' ')}</span><small class=${abilityValueClass(overall(p) / 10)}>${ability(overall(p))}</small></li>`;
  return html`<details class="sx-team" open=${open}><summary><span class="sx-team-name"><${SuccessIcon} name="team"/><b>${title}</b></span><small>${lineup.formation}・${styleWord(style)}</small>
      <i class="sx-team-bar" role="meter" aria-label=${`${title} 先発の平均`} aria-valuenow=${mean.toFixed(1)}><b style=${{ width: `${Math.max(4, Math.min(100, (mean - scale[0]) / (scale[1] - scale[0]) * 100))}%` }}></b></i><strong class=${abilityValueClass(mean / 10)}>${ability(mean)}</strong></summary>
    <ol class="sx-lineup">${lineup.starters.map((p, i) => row(p, positions[i]))}</ol>
    <p class="muted">ベンチ</p><ol class="sx-lineup">${lineup.bench.map((p) => row(p, p.play.mainPosition))}</ol></details>`;
}
// short: 試合前の画面（B113）。指示の名前を短い語にし、正式な名前は読み上げ用に残す
export function Instructions({ prepared, onInstr, short = false }) {
  const value = prepared.instr ?? {}, opp = prepared.lineups[1], positions = slotPositions(opp.formation);
  const set = (key, v) => { const next = { ...value }; if (v === undefined) delete next[key]; else next[key] = v; onInstr(Object.keys(next).length ? next : null); };
  return html`<div class=${`sx-instr${short ? ' sx-instr-short' : ''}`}><h3>${short ? html`<${SuccessIcon} name="instr"/>` : null}個人指示${short ? html`<details class="sx-q-help"><summary aria-label="個人指示の説明"><span class="sx-q" aria-hidden="true">？</span></summary><p>位置どり（後ろに残る・前に残る）・仕掛け（つなぐ・撃つ）・動き（持ち場を守る・自由に動く）・マンマーク。「なし」は指示なし。試合中も「指示」タブから変えられます。</p></details>` : null}</h3>
    ${SEGMENTS.map(([key, name, labels, sname, slabels]) => html`<div class="sx-seg" role="group" aria-label=${name}><span>${short ? sname : name}</span>${[-1, 0, 1].map((v, i) => html`<button aria-pressed=${(value[key] ?? 0) === v} aria-label=${short ? labels[i] : null} onClick=${() => set(key, v || undefined)}>${short ? slabels[i] : labels[i]}</button>`)}</div>`)}
    <label>${short ? 'マーク' : 'マンマーク'}<select aria-label="マンマーク" value=${value.mark ?? ''} onChange=${(e) => set('mark', e.currentTarget.value === '' ? undefined : +e.currentTarget.value)}><option value="">${short ? 'なし' : '指示なし'}</option>
      ${opp.starters.map((p, i) => (i ? html`<option value=${i}>${positions[i]} ${p.name.join(' ')}（${ability(overall(p))}）</option>` : null))}</select></label>
    ${short ? null : html`<p class="muted">試合中も「指示」タブから変えられます。</p>`}</div>`;
}
// 試合前（B113）: 見える文字は250字まで。説明は「？」、疲労はゲージ、天気・意識・設定は絵と短い語。起用は平均のゲージで比べ、名簿は押すと開く
function PreHelp({ children }) {
  return html`<details class="sx-q-help sx-pre-q"><summary aria-label="この試合の説明"><span class="sx-q" aria-hidden="true">？</span></summary><div>${children}</div></details>`;
}
function PreWeather({ weather }) {
  if (weather?.weather === undefined) return null;
  const d = describeWeather(weather);
  return html`<span class="sx-chip" title="天気予報"><${SuccessIcon} name=${d.rain ? 'rain' : 'sun'}/>${d.sky}<${SuccessIcon} name="wind"/>${d.wind}${d.level ? ` ${d.first}` : ''}</span>`;
}
const outcome = (r) => r.score[0] === r.score[1] ? '引分' : r.score[0] > r.score[1] ? '勝ち' : '負け';
export function PreMatch({ state, prepared, main, cup, onInstr, onPlay, onBack, onSimple }) {
  const table = standings(state.league, state.seed), opponent = table.find((t) => t.name === prepared.opponent), plays = prepared.status === 'start' || prepared.status === 'bench';
  const cond = prepared.rosters[0].find((p) => p.id === HERO_ID).play.cond, sub = !!prepared.sub, tag = sub ? 'サブ組' : '';
  const nt = prepared.ntGame !== undefined, ha = prepared.fixture?.isHome ? 'ホーム' : 'アウェー';
  const title = nt ? `${prepared.teamName} 親善 第${prepared.ntGame + 1}試合 vs ${prepared.opponent}` : prepared.cup ? `${prepared.cup.name} vs ${prepared.opponent}` : prepared.camp ? `練習試合 vs ${prepared.opponent}サブ組` : sub ? `サブ組 第${prepared.round + 1}節 vs ${prepared.opponent}サブ組` : `第${prepared.round + 1}節 vs ${prepared.opponent}${state.round ? `（${opponent.rank}位）` : ''}`;
  const status = sub || prepared.camp ? 'start' : prepared.status;
  const help = [
    prepared.cup ? `週の3日目の1発勝負です（同点は${prepared.input.rules.et ? '延長・' : ''}PK）。負けたら、この大会は終わりです。この試合のあと、同じ週のリーグ戦に進みます。` : null,
    prepared.camp ? '開幕前の練習試合です（先発・90分）。採点に応じて、監督の評価（シーズンの初期値）が +0〜+3 上がります（下がりません）。' : null,
    sub && !prepared.camp ? '出場30分未満の週は、控え組の90分戦で試合経験を積みます（先発）。サブ組の試合は、要求の達成で評価 +5・採点7.0以上で +2（下がらない。立場の初期値 +10 まで）。' : null,
    nt ? '90分・同点は引き分けの親善試合です。クラブの試合には出ません（この週のクラブの試合は簡易の結果）。出場・得点・採点は代表の記録に入り、監督の評価は増えるだけです。' : null,
    !plays ? `今節は出番がありません。${prepared.simple ? '結果だけ確認します（簡易の結果）。' : '結果だけ確認します。'}` : null,
    '「見る」は観戦、「プレーする」は止まった場面で線を引いてプレーします。「ハイライト」は自分の場面だけ、「フル」は試合全体です。',
  ].filter(Boolean);
  const own = prepared.lineups[0], opp = prepared.lineups[1], lo = Math.min(avg(own), avg(opp)) - 10, hi = Math.max(avg(own), avg(opp)) + 10;
  return html`<div class="sx-body sx-two"><section class="card sx-pre">
      <h2>${title.split(' vs ').map((t, i) => i ? html` <span class="sx-word">vs ${t}</span>` : t)}</h2>
      <div class="sx-pre-top">
        ${prepared.cup || nt ? null : html`<span class="sx-chip"><${SuccessIcon} name="flag"/>${prepared.camp || sub ? 'ホーム' : ha}</span>`}
        ${prepared.cup ? html`<span class="sx-chip"><${SuccessIcon} name="cups"/>1発勝負・${ha}</span>` : null}
        ${prepared.simple && prepared.cup ? null : html`<span class=${`sx-chip sx-status-chip sx-${status}`}><${SuccessIcon} name="player"/><strong>${STATUS_NAMES[status]}</strong></span>`}
        ${prepared.simple ? null : html`<${PreWeather} weather=${prepared.input}/>`}
        <${PreHelp}>${help.map((t) => html`<p>${t}</p>`)}<//></div>
      ${sub && main ? html`<p class="sx-pre-line"><${SuccessIcon} name="report"/>トップ <strong>${outcome(main.result)} ${main.result.score[0]}-${main.result.score[1]}</strong> ・ ${STATUS_NAMES[main.prepared.status]} ${Math.round(main.result.hero.min)}分${main.result.simple ? '（簡易）' : ''}</p>` : null}
      ${cup ? html`<p class="sx-pre-line"><${SuccessIcon} name="cups"/>${cup.prepared.cup.name} <strong>${outcome(cup.result)} ${cup.result.score[0]}-${cup.result.score[1]}${cup.result.pk ? `（PK ${cup.result.pk[0]}-${cup.result.pk[1]}）` : ''}</strong> ・ ${Math.round(cup.result.hero.min)}分</p>` : null}
      <div class="sx-pre-cond"><${Meter} icon="pulse" label="疲労" value=${cond.fatigue} text=${`${cond.fatigue}`}/><span class="sx-chip"><${SuccessIcon} name="mind"/>${prepared.focus ? SCENES[prepared.focus.scene].name : '意識なし'}</span></div>
      <${RequestChips} match=${prepared.request.match} season=${prepared.request.season}/>
      ${plays ? html`<${MatchChoice} onPlay=${onPlay}>${onBack ? html`<button onClick=${onBack}><${SuccessIcon} name="train"/>練習へ</button>` : null}${onSimple ? html`<button onClick=${onSimple}>代表は簡易の結果で</button>` : null}</${MatchChoice}>` :
        html`<div class="sx-next">${onBack ? html`<button onClick=${onBack}><${SuccessIcon} name="train"/>練習へ</button>` : null}<button class="primary" onClick=${() => onPlay('skip')}><${SuccessIcon} name="skip"/>結果を見る</button>${onSimple ? html`<button onClick=${onSimple}>代表は簡易の結果で</button>` : null}</div>`}</section>
    <section class="card sx-pre-teams"><${Lineup} title=${prepared.teamName ?? `自クラブ${sub ? '（サブ組）' : ''}`} lineup=${own} style=${prepared.styles?.[0] ?? state.manager.style} scale=${[lo, hi]}/>
      <${Lineup} title=${`${prepared.opponent}${tag}`} lineup=${opp} style=${prepared.styles?.[1] ?? state.league.clubs.find((c) => c.name === prepared.opponent).style} scale=${[lo, hi]}/>
      <p class="sx-team-note muted">数字＝先発11人の平均。押すと名簿</p>
      ${plays ? html`<${Instructions} prepared=${prepared} onInstr=${onInstr} short=${true}/>` : null}</section></div>`;
}

class Client {
  constructor() {
    this.worker = new Worker(new URL('./successWorker.js', import.meta.url), { type: 'module' });
    this.serial = 0; this.pending = new Map();
    this.ready = new Promise((resolve) => { this.start = resolve; });
    this.worker.onmessage = ({ data }) => { if (data.ready) { this.start(); return; } const p = this.pending.get(data.id); if (!p) return; this.pending.delete(data.id); if (data.error) p.reject(new Error(data.error)); else p.resolve(data.value); };
    this.worker.onerror = () => { this.start(); this.failed = true; for (const p of this.pending.values()) p.reject(new Error('試合の計算を開始できません。ページを更新して再試行してください')); this.pending.clear(); };
  }
  async send(type, args = {}) {
    await this.ready;
    if (this.failed) throw new Error('試合の計算を開始できません。ページを更新して再試行してください');
    return new Promise((resolve, reject) => { const id = ++this.serial; this.pending.set(id, { resolve, reject }); this.worker.postMessage({ id, type, ...args }); });
  }
  close() { this.worker.terminate(); }
}
const SPEEDS = [1, 2, 5, 10, 30, 60];
// 観戦（live）の間は結果が無いので、主人公の吹き出しは届いた吹き出し（エンジンの [t, 種類, チーム, 持ち場, コード, 補助]）から作る
const liveCues = (v, t) => { const slot = heroState(v.input, v.events, t).slot; return { hero: { cues: v.cues.filter((c) => c[2] === 0 && c[3] === slot).map((c) => [c[0], c[1], c[4], c[5]]) } }; };
const HERO_LABEL = { on: '★ 出場中', bench: '★ ベンチ', off: '★ 出場終了' };
// 「もう一度」は key を変えて画面ごと作り直す（proMatch.js と同じ）
export function MatchView(props) {
  const [attempt, setAttempt] = useState(0);
  return html`<${Match} key=${attempt} ...${props} intro=${attempt ? null : props.intro} onRetry=${() => setAttempt((n) => n + 1)}/>`;
}
function Match({ prepared, mode: first, intro, onFinish, onBack, onRetry, crowd }) {
  const [vs, setVs] = useState(() => intro ?? null); // 試合前のVS紹介（出るのは開いたときの1回。出ている間は試合を進めない）
  const vsView = vs ? html`<${VsIntro} info=${vs} onDone=${() => setVs(null)}/>` : null;
  const [choiceOn, setChoiceSetting] = useChoiceSetting(), [play, setPlay] = useState(choiceOn), useLive = first !== 'skip', start = first;
  const position = prepared.rosters[0].find((p) => p.id === HERO_ID).play.mainPosition;
  const [mode, setMode] = useState(start), [result, setResult] = useState(null), [view, setView] = useState(null), [error, setError] = useState('');
  const {story,storyEnabled,setStoryEnabled}=useMatchStory(view);
  const [running, setRunning] = useState(start === 'highlight'), [speed, setSpeed] = useState(start === 'highlight' ? 2 : 10), [bubble, setBubble] = useState(null), [fruit, setFruit] = useState(0), [label, setLabel] = useState('');
  useMatchCrowd(view, running, vs && (prepared.camp || prepared.sub ? 'club' : 'official'), crowd); // 場内の音（試合中は BGM を止める）
  const [preferred3d, setMode3d] = usePreference('success.3d', true, { valid: (v) => typeof v === 'boolean' });
  const [fallback,setFallback]=useState(false),mode3d=preferred3d&&!fallback;
  const { max, side, setSide, bare, blankTap, toggleMax } = useMatchMax();
  const [goals, setGoals] = useGoalQueue(), effects = useMatchEffects(), fxCtx = useRef(null), seen = useRef(0), [menu, setMenu] = useState(false);
  const [atk, setAtk] = usePreference('match.attack', 'on', { valid: (v) => v === 'on' || v === 'off' }), atkArrow = useRef(null);
  const client = useRef(null), previewClient = useRef(null), previewSeq = useRef(0), chosenPending = useRef(null), choicePause = useRef(false), choicePauseTimer = useRef(null), alive = useRef(true), scenes = useRef([]), scene = useRef(0), sent = useRef(false), retry = useRef(0);
  const [segmentRevision, refreshSegment] = useState(0);
  const [panel, setPanel] = useState('実況'), [statsOpen, setStatsOpen] = useState(false);
  const [liveInstr, setLiveInstr] = useState(prepared.instr ?? null);
  // 観戦・ハイライトの試合は、決定的場面で止めて選ばせる（B29）。live の間は結果が無く、試合の終わりに確定する。スキップすると、以後はおまかせ
  // ハイライトは、止まる場面ごとの区間を先読みして見せ場を作る（seg: 区間の読み込み中は進めない。segFruits: 最後の区間の練習の成果の時刻）
  const plan = useRef(null), rp = useRef({ idx: 0, state: 'enter', e: 0, last: 0 }), [rate, setRate] = useState(6), [delta, setDelta] = useState(0), [beat, setBeat] = useState(null), [sceneNo, setSceneNo] = useState(null), [zoom, setZoom] = useState(false);
  const [live, setLive] = useState(useLive), [segBusy, setSegBusy] = useState(false), segFruits = useRef([]), [hold, setHold] = useState(null), [busy, setBusy] = useState(false), [holdError, setHoldError] = useState('');
  const calc=useMatchCalculation({view,busy:busy||mode==='replay'||!!hold,onOpen:()=>setRunning(false),onCalculate:async until=>{
    setBusy(true);try{const v=await calculateToMinute(view,view.input.rules,until,opts=>client.current.send('advance',{...opts,trail:0}));if(alive.current){seen.current=v.events.length;effects.clear(v.events.length);setView(v);if(mode==='highlight')setMode('watch');if(v.choice||v.defense){setHoldError('');setHold(v.choice??v.defense);}}}catch(e){if(alive.current)setError(e.message);}finally{if(alive.current)setBusy(false);}
  }});
  const finish = (r) => { if (!sent.current) { sent.current = true; onFinish(r); } };
  useEffect(() => {
    alive.current = true; client.current = new Client(); previewClient.current = new Client();
    (async () => {
      try {
        setHold(null); setResult(null); setLive(useLive); setMode(start); segFruits.current = []; plan.current = null; rp.current = { idx: 0, state: 'enter', e: 0, last: 0 };
        if (useLive) {
          const v = await client.current.send('live', { prepared, play });
          if (first === 'highlight') await loadSegment(0, null);
          if (alive.current) setView(v);
          return;
        }
        if (first === 'skip') { const r = await client.current.send('prepare', { prepared }); if (alive.current) finish(r); return; }
        // 場面の再生・全体の観戦（選択なし）: 最後まで計算して結果と場面の台本を作り、同じ入力をもう一度進めて見せる
        const m = await client.current.send('replay', { prepared });
        if (!alive.current) return;
        plan.current = replayPlan(prepared, m.result, m, position);
        if (!plan.current && start === 'replay') { setMode('watch'); setSpeed(10); } // 出番が無かった試合は全体を観戦
        const v = await client.current.send('open');
        if (alive.current) { setResult(m.result); setView(v); setRate(plan.current?.base ?? 6); }
      } catch (e) { if (alive.current) setError(e.message); }
    })();
    return () => { alive.current = false; client.current.close(); previewClient.current.close(); clearTimeout(choicePauseTimer.current); };
  }, []);
  // ハイライト: いま（from）から次の決定的場面（無ければ試合終了）までの見せ場を先読みする。chosen: from で選んだ場面の時刻
  async function loadSegment(from, chosen) {
    previewSeq.current++; chosenPending.current = null;
    setSegBusy(true);
    try {
      const r = await client.current.send('segment', { from, chosen, scene: prepared.focus?.scene ?? null });
      if (!alive.current) return;
      scenes.current = r.scenes; scene.current = 0; segFruits.current = r.fruits;
    } finally { if (alive.current) setSegBusy(false); }
  }
  // 試合中の個人指示の変更。替えたあとの試合の結果に差し替える（成果・ハイライトも）。例外は呼び出し側（指示パネル）が表示する
  const changeInstr = async (instr) => {
    const slot = heroState(view.input, view.events, view.frame.t).slot;
    const r = await client.current.send('instr', { slot, instr });
    if (!alive.current) return;
    if (r.result) { scenes.current = highlights(prepared, r.result); scene.current = 0; plan.current = replayPlan(prepared, r.result, r, position); setResult(r.result); }
    seen.current = r.view.events.length;
    setView(r.view); setLiveInstr(instr);
  };
  // 3Dのゴールのリプレイ中は試合を止める（高校モードと同じ）
  const runningRef = useRef(running), replayWas = useRef(false); runningRef.current = running;
  const onReplay = (on) => { if (on) { replayWas.current = runningRef.current; setRunning(false); } else if (replayWas.current) { replayWas.current = false; setRunning(true); } };
  // 他のアプリへ移っている間は止める
  useEffect(() => { if (error) setRunning(false); }, [error]); // エラー画面の裏で進行を繰り返さない
  useEffect(() => { const pause = () => { if (document.hidden) setRunning(false); }; document.addEventListener('visibilitychange', pause); return () => document.removeEventListener('visibilitychange', pause); }, []);
  useEffect(() => {
    if (!running || vs || !view || view.finished || hold || segBusy || !result && !live) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const t = view.frame.t;
        if (choicePause.current || (choicePending.current[0] != null && t >= choicePending.current[0] + CHOICE.window * HZ)) return;
        let until = t + speed, jump = false, rsc = null;
        if (mode === 'replay' && plan.current) {
          // 場面の再生: 場面の頭へ飛び、触る1秒前から寄ってスローで見せる（速さは場面の台本 at(経過秒)。止めている間は進まない）
          const R = rp.current, now = performance.now(), dt = Math.min(0.15, (now - (R.last || now)) / 1000);
          R.last = now; rsc = plan.current.scenes[R.idx] ?? null;
          if (!rsc) { until = Number.MAX_SAFE_INTEGER; jump = true; setLabel(''); setSceneNo(null); }
          else if (R.state === 'enter') { until = rsc.from; jump = true; R.state = 'play'; R.e = 0; setSceneNo({ n: R.idx + 1, of: plan.current.scenes.length }); setRate(rsc.rateBefore); setDelta(0); setBeat(null); }
          else { R.e += dt; until = Math.max(t + 1, rsc.at(R.e)); if (R.e >= rsc.dur) { R.idx++; R.state = 'enter'; } }
        } else if (mode === 'highlight') {
          if (chosenPending.current && t >= chosenPending.current.end) return;
          while (scene.current < scenes.current.length && scenes.current[scene.current].to <= t) scene.current++;
          const s = scenes.current[scene.current];
          if (!s) { until = Number.MAX_SAFE_INTEGER; jump = true; setLabel(''); }
          else if (t < s.from) { until = s.from; jump = true; setLabel(s.label); }
          else { until = Math.min(until, s.to); setLabel(s.label); }
        }
        // 途中出場の時刻は飛び越さない（入った時に知らせる）
        const enter = result ? heroSpell(result.replay.input, result.replay.events)?.from : undefined;
        if (enter > t && enter < until) until = enter;
        const v = mode === 'watch'
          ? await client.current.send('watch', { speed, until, trail: mode3d ? 16 : 0 })
          : await client.current.send('advance', { until, trail: !jump && mode3d ? 16 : 0 });
        if (cancelled || !alive.current) return;
        const end = v.frame.t;
        if (jump) v.cues = []; // 飛ばした間の吹き出しは出さない
        else {
          playMatchSound(v.events.slice(seen.current),v.cues,v.kicks,speed,v.posts);
          const scored = goalNotices(v.input, v.events, seen.current, end).filter((g) => mode === 'replay' || g.kind === 'pk'); // 得点・失点は試合の演出で出す（場面の再生だけ従来の表示）
          if (scored.length) setGoals((q) => [...q, ...scored]);
          if (mode !== 'replay') {
            const b = heroBubble(result ?? liveCues(v, end), t, end);
            if (b) setBubble({ ...b, key: end });
            if ((result ? timedFruits(prepared.focus?.scene, result) : segFruits.current).some((f) => f > t && f <= end)) setFruit((n) => n + 1);
          }
        }
        if (rsc) {
          if (!jump) for (const b of rsc.beats) if (b.t > t && b.t <= end) { setBeat({ ...b, key: b.t }); setRate(b.after); setDelta(b.delta); }
          setZoom(!jump && rsc.slow(end));
        } else if (mode === 'replay') setZoom(false);
        if (!jump && mode !== 'replay' && fxCtx.current) effects.consume(v, { from: seen.current, speed, ...fxCtx.current });
        seen.current = v.events.length;
        const stop = v.choice ?? v.defense;
        if (stop) { setHoldError(''); setHold(stop); if (mode === 'highlight') setLabel(stop.defense ? '守備の場面' : '決定的場面'); }
        setView(v);
      } catch (e) { if (alive.current) setError(e.message); }
    }, 50);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [running, view, speed, mode, result, hold, live, segBusy, vs, segmentRevision]);
  // 試合が終わったら、採点を最後の値（場面の分＋総合）にそろえる
  useEffect(() => { if (view?.finished && plan.current) { setRate(plan.current.total); setDelta(plan.current.rest); setBeat(null); setZoom(false); } }, [view?.finished]);
  useEffect(() => { if (!beat) return; const t = setTimeout(() => setBeat(null), 3200); return () => clearTimeout(t); }, [beat?.key]);
  // 観戦の試合が終わったら、結果（成果・採点・要求）を確定する
  useEffect(() => {
    if (!live || !view?.finished || result) return;
    client.current.send('result').then((r) => { if (alive.current) setResult(r); }).catch((e) => { if (alive.current) setError(e.message); });
  }, [live, view?.finished, result]);
  const defWatch = useRef(null), [outcome, setOutcome] = useState(''); // 守備で選んだあと、奪えたかを出す
  // 線を引いたあと、結果が出るまで引いた時の視点（3D）を保つ。結果が出ない時も 10 秒で戻す
  const [keepCam, setKeepCam] = useState(null);
  useEffect(() => { if (!keepCam) return; const id = setTimeout(() => setKeepCam(null), 10000); return () => clearTimeout(id); }, [keepCam]);
  useEffect(() => { if (!outcome) return; const id = setTimeout(() => setOutcome(''), 3500); return () => clearTimeout(id); }, [outcome]);
  useEffect(() => {
    const w = defWatch.current; if (!w || !view) return;
    const own = view.frame.own, t = view.frame.t;
    if (t <= w.t) return;
    const conceded = view.events.some((e) => e[1] === EVENT.GOAL && e[2] === 1 && e[0] > w.t);
    if (conceded) setOutcome('失点…（守備は成否のみ）'); else if (own >= 0 && own < 11) setOutcome('味方がボールを奪った！（守備は成否のみ）'); else if (t >= w.t + 100) setOutcome('奪えなかった（守備は成否のみ）'); else return;
    defWatch.current = null; setKeepCam(null);
  }, [view]);
  const choicePending = useRef([]), choiceLoading = useRef(false);
  useEffect(() => {
    const next = choicePending.current[0];
    if (!next || !view || choiceLoading.current || (!view.finished && view.frame.t < next + CHOICE.window * HZ)) return;
    choiceLoading.current = true;
    previewClient.current.send('choiceOutcome', { t: next, input: view.input, day: prepared.day }).then((r) => {
      if (alive.current && r) { const sign = r.delta > 0 ? '+' : ''; setKeepCam(null); setOutcome(`${choiceResultText(r)}　攻撃の選択採点 ${sign}${r.delta.toFixed(2)}`); choicePause.current = true; clearTimeout(choicePauseTimer.current); choicePauseTimer.current = setTimeout(() => { choicePause.current = false; if (alive.current) refreshSegment((n) => n + 1); }, 2000); }
    }).catch((e) => { if (alive.current) setError(e.message); }).finally(() => { choicePending.current.shift(); choiceLoading.current = false; if (alive.current) refreshSegment((n) => n + 1); });
  }, [view]);
  const pick = async (choice, selectedLabel, camera) => {
    setBusy(true); setHoldError('');
    try {
      const t = hold.t;
      let change = null;
      if (hold.defense) { if (choice !== 'auto') change = await client.current.send('order', { act: choice.order, opts: choice.opts }); }
      else change = await client.current.send('choose', { choice });
      if (mode === 'highlight') {
        // 先読みは別の Worker に任せ、選んだ直後から8秒を再生する。
        const seq = ++previewSeq.current, input = { ...view.input, changes: [...view.input.changes, ...(change ? [change] : [])] };
        const snapshot = { ...prepared, input };
        scenes.current = [{ from: t, to: t + CHOICE.window * HZ, label: '選んだプレー' }]; scene.current = 0;
        chosenPending.current = { seq, end: t + CHOICE.window * HZ };
        previewClient.current.send('segmentIndependent', { prepared: snapshot, from: t, chosen: t, scene: prepared.focus?.scene ?? null, play }).then((r) => {
          if (!alive.current || seq !== previewSeq.current) return;
          scenes.current = r.scenes; scene.current = 0; segFruits.current = r.fruits; chosenPending.current = null; refreshSegment((n) => n + 1);
        }).catch((e) => { if (alive.current && seq === previewSeq.current) { chosenPending.current = null; setError(e.message); } });
      }
      if (hold.defense && choice !== 'auto') defWatch.current = { t };
      if (!hold.defense && choice !== 'auto') choicePending.current.push(t);
      if (alive.current) { if (selectedLabel) setOutcome(selectedLabel); setKeepCam(mode3d && camera ? camera : null); setHold(null); setRunning(true); }
    }
    catch (e) { if (alive.current) setHoldError(e.message); }
    finally { if (alive.current) setBusy(false); }
  };
  // 「見る／プレーする」の切り替え。ハイライト中は、止まる場面が変わるので見せ場を読み直す
  const togglePlay = async () => {
    setBusy(true);
    try {
      await client.current.send('play', { on: !play });
      if (mode === 'highlight' && !view.finished) await loadSegment(view.frame.t, null);
      if (alive.current) { setPlay(!play); setChoiceSetting(!play); }
    } catch (e) { if (alive.current) setError(e.message); }
    finally { if (alive.current) setBusy(false); }
  };
  // 途中でスキップ: 以後はおまかせ（止めない）で最後まで進めて結果へ
  const toRest = async () => {
    setBusy(true);
    try {
      const r = await client.current.send('rest');
      if (!alive.current) return;
      setLive(false); setHold(null); setKeepCam(null); finish(r);
    } catch (e) { if (alive.current) setError(e.message); }
    finally { if (alive.current) setBusy(false); }
  };
  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 2200); return () => clearTimeout(t); }, [bubble?.key]);
  const [banner, setBanner] = useState(false);
  useEffect(() => { if (!fruit) return; setBanner(true); const t = setTimeout(() => setBanner(false), 2800); return () => clearTimeout(t); }, [fruit]);

  const f = view?.frame, shown = view ? starView(view) : null;
  const hero = view ? heroState(view.input, view.events, f.t) : null;
  const heroAt = hero?.state === 'on' ? shown.players[0].findIndex((p) => p?.id === HERO_ID) : -1;
  // 途中出場は、入ったことを一度知らせる
  const entered = hero?.from > 0 ? hero.from : 0, [entry, setEntry] = useState('');
  useEffect(() => {
    if (entered) setEntry(matchTimeLabel(view.input.rules, view.events, entered));
  }, [entered]);
  // 得点の全画面表示と重なる間は待ってから出す
  useEffect(() => { if (!entry || goals.length) return; const t = setTimeout(() => setEntry(''), 3500); return () => clearTimeout(t); }, [entry, goals.length]);
  if (error) return html`<div class="sx-body"><p class="sx-error" role="alert">${error}</p><button onClick=${onRetry}>もう一度</button><button onClick=${onBack}>試合前に戻る</button></div>`;
  useKickoffFx(effects, { running, view, names: fxCtx.current?.names, off: !fxCtx.current || mode === 'replay' });
  if (!view || !result && !live) return html`${vsView}<div class="sx-body sx-wait"><p role="status">試合を計算しています…</p><button onClick=${onBack}>試合前に戻る</button></div>`;
  const kits = matchKits(prepared.kits ?? [schoolKit(null, 'success-own'), schoolKit(null, prepared.opponent)], prepared.fixture.isHome ? 0 : 1);
  const colors = mode3d ? kits : displayKits2d(kits);
  const persons = Object.fromEntries(prepared.rosters[0].map((p) => [p.id, p]));
  const names = prepared.sub ? ['自クラブ サブ組', `${prepared.opponent} サブ組`] : [prepared.teamName ?? '自クラブ', prepared.opponent], rules = view.input.rules, done = view.finished;
  const title = prepared.ntGame !== undefined ? `${prepared.teamName} 親善試合` : prepared.cup ? prepared.cup.name : prepared.camp ? 'キャンプ最終週の練習試合' : prepared.sub ? `サブ組の試合 第${prepared.round + 1}節` : `第${prepared.round + 1}節 ${prepared.fixture.isHome ? 'ホーム' : 'アウェー'}`;
  const clock = done ? '試合終了' : matchClockLong(rules, view.events, f.t, f);
  fxCtx.current = { persons, names, end: { official: !prepared.camp && !prepared.sub, champion: prepared.ntCup ? prepared.ntCup.stage === '決勝' : prepared.cup?.stage === CUP_STAGES.length - 1 } };
  const atkEx = attackSign(f.half), color = colors?.[0]?.shirt;
  const controls={ex:atkEx,attack:atk,onAttack:()=>setAtk(atk==='on'?'off':'on'),arrowRef:atkArrow,mode3d,color,max,onMode:()=>fallback?setFallback(false):setMode3d(!mode3d),onMax:()=>toggleMax(!max),storyEnabled,setStoryEnabled,closeMenu:()=>setMenu(false)};
  let two = '', box = VIEWBOX;
  if (!mode3d) {
    const x = f.xy[2 * heroAt], y = f.xy[2 * heroAt + 1];
    if (mode === 'replay' && heroAt >= 0 && !done) box = followBox(x, y, zoom); // 主人公を追う。触る瞬間は寄る
    two = pitchSvg() + (atk === 'on' && !bare ? attackSvg(atkEx, color || '#e8453c') : '')
      + (heroAt >= 0 ? `<circle class="sx-mark2d" cx="${x}" cy="${y}" r="3.2"/>` : '')
      + pitch2d(f, colors, (k, slot) => { const p = shown.players[k][slot]; return p?.id === HERO_ID ? '★' : p?.no ?? ''; });
  }
  const badge = html`<span class=${`sx-hero-state sx-hero-${hero.state}`}>${HERO_LABEL[hero.state]}</span>`;
  const playButton = html`<button class="primary" onClick=${() => setRunning(!running)}>${running ? '⏸ 止める' : f.t===0?'▶ 試合開始':'▶ 再開'}</button>`;
  const speedSelect = html`<select aria-label="再生速度" value=${speed} onClick=${(e) => e.stopPropagation()} onChange=${(e) => { setSpeed(+e.currentTarget.value); setMenu(false); }}>${SPEEDS.map((n) => html`<option value=${n}>×${n}</option>`)}</select>`;
  // 観戦↔ハイライト。観戦からハイライトへは、いまから次の区間の見せ場を先読みする（止まっている場面があれば、選んだあとに読む）
  const switchMode = async () => {
    if (!live) { // 場面の再生 ↔ 全体の観戦（選択なし）
      if (mode === 'replay') { setMode('watch'); setSpeed(10); setSceneNo(null); setBeat(null); setZoom(false); }
      else if (plan.current) { const t = view.frame.t, i = plan.current.scenes.findIndex((s) => s.to > t); rp.current = { idx: i < 0 ? plan.current.scenes.length : i, state: 'enter', e: 0, last: 0 }; setMode('replay'); }
      return;
    }
    if (mode === 'watch' && live && !hold && !view.finished) { setBusy(true); try { await loadSegment(view.frame.t, null); } catch (e) { if (alive.current) setError(e.message); } finally { if (alive.current) setBusy(false); } }
    setMode(mode === 'watch' ? 'highlight' : 'watch'); setSpeed(mode === 'watch' ? 2 : 10); setLabel(''); scene.current = 0;
  };
  const modeButton = html`<button disabled=${busy || !live && mode !== 'replay' && !plan.current} onClick=${switchMode}>${live ? (mode === 'watch' ? 'ハイライトに切替' : '観戦に切替') : mode === 'replay' ? '全体を観戦' : '場面の再生'}</button>`;
  const playToggle = html`<button disabled=${busy || !!hold} aria-pressed=${play} onClick=${togglePlay}>${play ? '見るに切替' : 'プレーするに切替'}</button>`;
  const skipButton = html`<button disabled=${busy} onClick=${() => (live ? toRest() : finish(result))}>⏭ スキップして結果へ</button>`;
  const reportButton = html`<button class="primary" disabled=${!result} onClick=${() => finish(result)}>${result ? '試合後レポートへ' : '集計中…'}</button>`;
  const openLog = () => { setRunning(false); setPanel('実況'); setSide(true); };
  const statsButton = done && view.stats ? html`<button onClick=${() => setStatsOpen(true)}>試合後データ</button>` : null;
  return html`${vsView}<div class=${`match-screen sx-match${hold && !done ? ' sx-holding' : ''}${max ? ' pitch-max' : ''}${max && side ? ' side-open' : ''}${panel === 'スタッツ' ? ' stats-open' : ''}${max && bare ? ' bare' : ''}`}>
    <${GoalOverlay} goal=${goals[0]} persons=${persons} colors=${colors} onSkip=${()=>setGoals(q=>q.slice(1))}/>
    <${MatchEffects} effects=${effects} names=${names} colors=${colors} speed=${speed} load=${() => client.current.send('stats')}/>
    <header class="match-score"><span class="match-title" title=${title}>${title}</span><${NamedScore} names=${names} score=${f.score} colors=${colors}/><span class="match-clock">${clock}</span>${badge}${mode === 'replay' ? null : speedSelect}</header>
    ${fallback?html`<p class="pitch-fallback-notice" role="status">3D が使えないため 2D で表示しています</p>`:null}
    <section class=${`match-pitch${zoom && mode === 'replay' ? ' sx-zoom' : ''}`}>${mode3d ? html`<${Pitch3D} hideHint=${!!hold} controls=${controls} onUnavailable=${()=>setFallback(true)} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${colors} players=${shown.players} input=${shown.input} persons=${persons} onReplay=${onReplay} onBlankTap=${blankTap} attack=${bare ? 'off' : atk} attackArrow=${atkArrow} hero=${heroAt} skySeason=${successSeason(prepared.season, prepared.day)} defaultCam="chase" followTarget=${heroAt} closeup=${false}/>` :
        html`<svg onClick=${blankTap} viewBox=${box} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: two }}/></svg><${MatchControls} controls=${controls}/>`}
      <${MatchStoryBand} story=${story}/>
      ${max&&!bare&&view?html`<${MatchHud} view=${view} names=${names} colors=${colors} clock=${done?'終了':matchClockLabel(rules,view.events,f.t,f)} load=${()=>client.current.send('stats')} onStats=${()=>{setPanel('スタッツ');setSide(true);}}/>`:null}
      ${outcome ? html`<div role="status" style="position:absolute;z-index:18;left:50%;top:12%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;background:rgba(20,24,28,.88);color:#fff;font-weight:700;white-space:nowrap">${outcome}</div>` : null}
      ${max && !hold ? html`<div class="pitch-max-bar bar-foot"><${NamedScore} names=${names} score=${f.score} colors=${colors}/><small>${done ? '終了' : matchClockLabel(rules, view.events, f.t, f)}</small>${badge}${done ? reportButton : html`${playButton}<button class="bar-more" aria-label="操作メニュー" aria-expanded=${menu} onClick=${() => setMenu((m) => !m)}>☰</button>
        <div class=${`bar-menu${menu ? ' open' : ''}`} role="menu" onClick=${() => setMenu(false)}><div class="bar-menu-slot"></div>${mode === 'replay' ? null : html`<label>速度 ${speedSelect}</label>`}${modeButton}${playToggle}<button onClick=${openLog}>実況</button><${StatsMenuButton} panel=${panel} setPanel=${setPanel} setSide=${setSide}/>${mode==='replay'?null:html`<button disabled=${calc.disabled} onClick=${calc.open}>指定分まで計算</button>`}${skipButton}</div>`}</div>` : null}
      ${mode === 'highlight' && label && !done ? html`<p class="sx-scene">${label}</p>` : null}
      ${mode === 'replay' && sceneNo && !done ? html`<p class="sx-scene">場面 ${sceneNo.n}/${sceneNo.of}</p>` : null}
      ${mode === 'replay' && beat && !done && !goals.length ? html`<${BeatCard} key=${beat.key} beat=${beat}/>` : null}
      ${mode === 'replay' && plan.current ? html`<${RatingHud} value=${done ? shownRating(rate) : rate} delta=${done ? 0 : delta} final=${done}/>` : null}
      ${entry && !goals.length ? html`<div class="sx-entry" role="status">★ 途中出場！<small>${entry}</small></div>` : null}
      ${banner ? html`<div class="sx-fruit" role="status">練習の成果！<small>${SCENES[prepared.focus.scene].name}</small></div>` : null}
      ${bubble && !done ? html`<p class=${`sx-bubble sx-bubble-${bubble.style}`} role="status">★ ${bubble.text}</p>` : null}
      ${hold && !done ? html`<${ChoicePanel} key=${hold.t} hold=${hold} half=${f.half} frame=${f} players=${shown.players[0]} busy=${busy} error=${holdError} onPick=${pick} is3d=${mode3d}/>` : null}
      ${keepCam && !hold && !done && !goals.length ? html`<${HoldCam} cam=${keepCam}/>` : null}
      ${done ? html`<div class="sx-fulltime"><h2>試合終了 ${f.score.join(' - ')}</h2>${result?.judge.fruits.length ? html`<p>練習の成果 ${result.judge.fruits.length}回！</p>` : null}${plan.current ? html`<p class="sx-final-rate"><${SceneIcon} kind="total" size=${18}/> 採点 <b>${result?.judge.rating?.toFixed(1)}</b>${Math.abs(plan.current.rest) > 0.04 ? html` <small>（総合 ${plan.current.rest > 0 ? '▲+' : '▼'}${plan.current.rest.toFixed(1)}）</small>` : null}</p>` : null}${statsButton}${reportButton}</div>` : null}</section>
    <aside class="match-side">${max && side ? html`<button class="side-close" onClick=${() => setSide(false)}>✕ 閉じて観戦に戻る</button>` : null}
      <div class="match-tabs">${['実況', 'スタッツ', '指示'].filter((p) => mode !== 'replay' || p !== '指示').map((p) => html`<button aria-pressed=${panel === p} onClick=${() => setPanel(p)}>${p}</button>`)}</div>
      <div class="match-panel">${panel === 'スタッツ' ? html`<${LiveStats} load=${() => client.current.send('stats')} tick=${f.t} finished=${done} input=${shown.input} names=${names} persons=${persons}/>` : panel === '指示' ? html`<${HeroLive} load=${() => client.current.send('stats')} tick=${f.t} finished=${done} prepared=${prepared} instr=${liveInstr} heroState=${hero.state} onInstr=${changeInstr}/>` :
        html`<p>${badge}</p><${Commentary} rules=${rules} events=${view.events} lines=${commentary(view.input, view.events)}/>`}</div></aside>
    <footer class="match-bottom"><div role="status" class="muted">${done ? '試合終了' : hold ? '決定的場面：選んでください' : running ? (mode === 'replay' ? '場面の再生中' : '観戦中') : '停止しました'}</div>
      ${done ? html`${statsButton}${reportButton}` : html`${playToggle}${modeButton}${skipButton}${mode==='replay'?null:html`<button disabled=${calc.disabled} onClick=${calc.open}>指定分まで計算</button>`}${playButton}`}</footer>
    ${calc.dialog}
    ${statsOpen ? html`<${MatchStatsDialog} stats=${view.stats} input=${shown.input} names=${names} persons=${persons} sides=${['', '']} onClose=${() => setStatsOpen(false)}/>` : null}</div>`;
}
