// 試合画面の3D表示（render/view3d.js を試合画面に載せる部品）。3D一式は、3Dに切り替えたときに初めて読み込む。
import { initialCamera, autoCamera } from './camDefault.js';
import {html,useState,useEffect,useMemo,useRef} from './vendor/preact-htm.js';
import { sampleFrames } from '../render/motion.js';
import { japanWcFaceParts } from '../data/japanWcFaceParts.js';
import { hashStr } from '../engine/core/rng.js';
import { AB } from '../engine/abil.js';
import { EVENT } from '../sim/matchSession.js';
import { matchSky } from '../sim/matchSky.js';
import { skyForMatch, viewWind } from '../sim/weather.js';
import { TIME_NAMES, WEATHER_NAMES } from '../render/sky.js';

import {usePreference} from './preferences.js';
import {pitchNames} from './pitchNames.js';
import {ExtremeAura,EXTREME_PREF} from './extremeAura.js';
import {sinceResume} from './diag.js';
import {MatchControls} from './matchControls.js';
const RESUME_GUARD_MS = 1000; // 実機の復帰時にキャンバスがタップを受ける問題の暫定対策
const IDLE_FPS = 15;
const IDLE_AFTER_MS = 600;
const RESOLUTION_SCALES = [1, 0.85, 0.7];

// 動画を描いている間だけ負荷を見る。1秒以上の遅れで1段下げ、余裕が4秒続けば戻す。
function resolutionBudget() {
  let level = 0, since = 0, draws = 0, cost = 0, good = 0;
  return (now, ms, interval, active) => {
    if (!active || (since && now - since > 2000)) {
      since = now;
      draws = cost = good = 0;
      return;
    }
    since ||= now;
    draws++;
    cost += ms;
    const elapsed = now - since;
    if (elapsed < 1000) return;
    const cadence = elapsed / Math.max(1, draws - 1), work = cost / draws;
    let next = level;
    if (cadence > interval * 1.2 || work > interval * 0.8) {
      next = Math.min(level + 1, RESOLUTION_SCALES.length - 1);
      good = 0;
    } else if (cadence <= interval * 1.1 && work < interval * 0.5) {
      if (++good === 4) { next = Math.max(0, level - 1); good = 0; }
    } else good = 0;
    const scale = next === level ? null : RESOLUTION_SCALES[next];
    level = next;
    since = now;
    draws = 1;
    cost = ms;
    return scale;
  };
}

function lineups(input, players, persons, events) {
  const teams = input?.teams.map(team => team.players.slice()) ?? players;
  if (!teams) return [];
  const lineup = tick => ({
    tick,
    names: pitchNames(teams),
    looks: teams.flatMap((team, side) => team.map(p => {
      if (!p) return null;
      const person = persons?.[p.id];
      // 練習相手の op 番号は試合間で再利用されるため、表示名も本人の識別に使う。
      const identity = !p.id || (side === 1 && /^op\d+$/.test(p.id)) ? `${side}:${p.id ?? p.no}:${p.name}` : p.id;
      const seed = person?.face?.seed ?? hashStr(identity);
      const abOf = k => typeof p.ab === 'number' ? p.ab : p.ab?.[k]; // 体の当たりの見た目の強弱（STR・BAL。無ければ 3D 側で 10）
      return { seed, h: person?.play?.body?.h ?? 160 + seed % 27, w: person?.play?.body?.w ?? 0, no: p.no,
        str: abOf(AB.STR), bal: abOf(AB.BAL), faceParts: japanWcFaceParts(person?.id) };
    })),
  });
  const list = [lineup(0)];
  if (input) for (const [tick, type, side, slot, bench, ok] of events ?? []) {
    if ((type !== EVENT.SUB && type !== EVENT.SWAP) || ok !== 1) continue;
    if (type === EVENT.SWAP) { const x = teams[side][slot]; teams[side][slot] = teams[side][bench]; teams[side][bench] = x; } // 入れ替え（E2）。bench は持ち場 b
    else { const player = input.teams[side]?.bench[bench]; if (!player) continue; teams[side][slot] = player; }
    if (list.at(-1).tick === tick) list.pop();
    list.push(lineup(tick));
  }
  return list;
}

// frame = 試合画面が受け取った最新のコマ。trail = その手前までの途中のコマ（早送りでもなめらかに見せる）。
// 届いたコマを、次の返事が来るまでの時間（実測の平均）をかけて順に再生する。
export function Pitch3D({ frame, trail, events, cues, colors, emblem, venue, matchDay, matchId, players, input, persons, onReplay, onCelebrate, onBlankTap, onUnavailable, attack, attackArrow, hero, transient = false, defaultCam, followTarget = -1, skySeason, extreme, showGoalReplay = true, slowAt = -1, onSlowDone, controls, hideHint = false, closeup = true }) {
  const box = useRef(null), api = useRef(null);
  const unavailable = useRef(onUnavailable); unavailable.current = onUnavailable;
  const feed = useRef({ seq: [frame, frame], at: 0, gap: 0.1, last: frame });
  const [cam, setCam] = usePreference(defaultCam?'success.cam':'match.cam','tv',{persist:!transient,legacy:defaultCam?undefined:'fb3d:cam',valid:v=>['auto','tv','high','low','goal','diag','full','coach','player','chase'].includes(v)}), [q, setQ] = usePreference('match.q',1,{persist:!transient,legacy:'fb3d:q',parse:Number,valid:v=>Number.isInteger(v)&&v>=0&&v<=2});
  const [fps, setFps] = usePreference('match.fps',30,{persist:!transient,valid:v=>v===30||v===60});
  const fpsRef = useRef(fps);
  fpsRef.current = fps;
  const camRef = useRef(initialCamera(cam, defaultCam, followTarget)), userChose = useRef(false), cb = useRef(onReplay), [rp, setRp] = useState(false), [goal, setGoal] = useState(false);
  cb.current = onReplay; // 親の関数は描画のたびに替わるので、最新のものを ref から呼ぶ
  const celCb = useRef(onCelebrate); celCb.current = onCelebrate;
  useEffect(() => { api.current?.setEvents(events); }, [events, frame]); // エンジンのイベント記録を動き・自動カメラへ
  useEffect(() => { if (cues && cues.length) api.current?.addCues(cues); }, [cues]); // 選手の吹き出し（エンジンの演出キュー）
  const [nm, setNm] = usePreference('match.names','near',{persist:!transient,legacy:'fb3d:names',valid:v=>['near','all','own','none'].includes(v)}), [bl, setBl] = usePreference('match.bub','all',{persist:!transient,legacy:'fb3d:bub',valid:v=>['all','few','none'].includes(v)}), [sw, setSw] = usePreference('match.sweat','on',{persist:!transient,legacy:'fb3d:sweat',valid:v=>['on','off'].includes(v)});
  // extreme: 発動中の値（'active'|'special'|null）。渡さない画面（サクセス）では演出も設定も出さない
  const [zoomShot, setZoomShot] = usePreference('match.closeup','on',{persist:!transient,valid:v=>v==='on'||v==='off'}); // 寄りの演出（シュート・ゴールのリプレイ）
  const [xfx, setXfx] = usePreference(EXTREME_PREF,'on',{persist:!transient,valid:v=>v==='on'||v==='off'});
  const extremeOn = Boolean(extreme) && xfx === 'on' && !rp;
  // ワーカーからコマが届くたびには作り直さず、出場選手や交代が替わったときだけ更新する。
  const roster = useRef({ key: '', list: [] });
  const rosterKey = JSON.stringify([players?.map(team => team.map(p => [p?.id, p?.name, p?.no])),
    events?.filter(e => (e[1] === EVENT.SUB || e[1] === EVENT.SWAP) && e[5] === 1)]);
  if (roster.current.key !== rosterKey || roster.current.persons !== persons || (!roster.current.hasInput && input)) {
    roster.current = { key: rosterKey, persons, hasInput: Boolean(input), list: lineups(input, players, persons, events) };
  }
  const kits = useRef(colors);
  kits.current = colors;
  const weather = input?.weather, windX = input?.wind?.[0] ?? 0, windY = input?.wind?.[1] ?? 0; // 試合の入力と同じ天候・風を見せる
  const sky = useMemo(() => skyForMatch(matchSky(matchDay, venue ?? 'turf', matchId), weather, skySeason), [matchDay, venue, matchId, weather, skySeason]);
  const skyRef = useRef(sky);
  skyRef.current = sky;
  const [opts, setOpts] = useState(null), [err, setErr] = useState(''), [sel, setSel] = useState(-1), [hint, setHint] = useState(true);
  const targets = useRef({player: -1, chase: -1});
  const selectTarget = i => {
    targets.current[camRef.current] = i;
    setSel(i);
    api.current?.setSelected(i);
  };
  const changeCamera = id => {
    camRef.current = id;
    setCam(id);
    const target = targets.current[id] ?? -1;
    setSel(target);
    api.current?.setCamera(id);
    api.current?.setSelected(target);
  };
  useEffect(() => { api.current?.setLineups(roster.current.list); }, [roster.current, opts]);
  useEffect(() => { api.current?.setNameMode(nm); }, [nm, opts]);
  useEffect(() => { api.current?.setBubbleLevel(bl); }, [bl, opts]); // 吹き出しの量
  useEffect(() => { api.current?.setSweat(sw); }, [sw, opts]); // 汗（体力の消耗）
  useEffect(() => { api.current?.setExtreme(extremeOn); }, [extremeOn, opts]);
  useEffect(() => { api.current?.setCloseup(closeup ? zoomShot : 'off'); }, [closeup, zoomShot, opts]);
  useEffect(() => { api.current?.setAttack(attack); }, [attack, opts]); // 自校の攻める向き
  // 既定のカメラ（サクセス: 自選手追従）。観客が自分で選んだら以後は触らない。追従先が出場していない間は従来の既定
  useEffect(() => {
    if (!defaultCam || userChose.current || !opts) return;
    const a = autoCamera(defaultCam, followTarget);
    if (camRef.current !== a.cam) changeCamera(a.cam);
    if (a.target >= 0) selectTarget(a.target);
  }, [followTarget, opts]);
  useEffect(() => { api.current?.setHero(hero ?? -1); }, [hero, opts]); // 目印を付ける選手（指定が無ければ出さない）
  useEffect(() => { if (venue) api.current?.setVenue(venue); }, [venue, opts]); // 会場（設備・大会で決まる。無ければ既定の芝）
  useEffect(() => { api.current?.setSky(sky); }, [sky, opts]);
  useEffect(() => { api.current?.setWind(...viewWind([windX, windY])); }, [windX, windY, opts]);
  useEffect(() => { if (colors) api.current?.setKits(colors); }, [colors, opts]); // ユニフォームの色（学校ごと）
  useEffect(() => { api.current?.setEmblem(emblem ?? null); }, [emblem?.shape, emblem?.sign, emblem?.field, emblem?.mark, opts]); // 自校の胸の校章
  useEffect(() => {
    const r = feed.current, now = performance.now();
    if (frame === r.last) return;
    if (r.at) r.gap = Math.min(0.6, Math.max(0.03, (now - r.at) / 1000)) * 0.5 + r.gap * 0.5;
    r.seq = [r.last, ...(trail || []), frame]; r.last = frame; r.at = now;
    api.current?.addFrames(r.seq); // 描画が遅く、次のRAFより先に別の返事が届いても保持する
  }, [frame]);
  // 何もないところのタップ（選手を選ばない・ダブルタップでもない・動かしていない1本指の短いタップ）を親へ知らせる
  const pickAt = useRef(0), blank = useRef(onBlankTap);
  blank.current = onBlankTap;
  useEffect(() => {
    const el = box.current; if (!el) return;
    let down = null, lastUp = 0, timer = 0;
    const d = e => { down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; };
    const u = e => {
      if (!down) return; const g = down; down = null;
      if (Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) >= 8 || e.timeStamp - g.t >= 600) return;
      if (e.timeStamp - lastUp < 450) { clearTimeout(timer); lastUp = 0; return; } // ダブルタップ（カメラを戻す）
      lastUp = e.timeStamp; const at = performance.now();
      clearTimeout(timer);
      timer = setTimeout(() => { if (pickAt.current < at) blank.current?.(); }, 340); // 3D 側の選手の選択（260ms後）が無かったときだけ
    };
    const reset = () => { down = null; lastUp = 0; clearTimeout(timer); }; // 戻ったとき、止まっていたタイマーが遅れて発火して「操作を隠す」を切り替えないように
    const guard = e => { if (sinceResume() < RESUME_GUARD_MS) { e.stopPropagation(); down = null; } }; // 暫定: 復帰直後の約1秒は、キャンバスへのタップを（選手の選択・目線も）受けない。ボタンは別の要素なので影響しない
    el.addEventListener('pointerdown', guard, true);
    window.addEventListener('focus', reset);
    el.addEventListener('pointerdown', d); el.addEventListener('pointerup', u);
    document.addEventListener('visibilitychange', reset); window.addEventListener('pagehide', reset); window.addEventListener('pageshow', reset);
    return () => { clearTimeout(timer); el.removeEventListener('pointerdown', guard, true); window.removeEventListener('focus', reset); el.removeEventListener('pointerdown', d); el.removeEventListener('pointerup', u); document.removeEventListener('visibilitychange', reset); window.removeEventListener('pagehide', reset); window.removeEventListener('pageshow', reset); };
  }, []);
  useEffect(() => { const t = setTimeout(() => setHint(false), 7000); return () => clearTimeout(t); }, []);
  useEffect(() => { // 画質を変えると canvas ごと作り直す（アンチエイリアスは作るときにしか決められない）
    let dead = false, raf = 0, view = null;
    const cv = document.createElement('canvas');
    cv.className = 'pitch3d-canvas';
    box.current.append(cv);
    (async () => {
      try {
        const [{ createView3D }, { CAMERAS, QUALITY }] = await Promise.all([import('../render/view3d.js'), import('../render/theme3d.js')]);
        if (dead) return;
        // Three.js が使う WebGL 2 を確認し、使えなければ呼び出し元で 2D に切り替える。
        if (!cv.getContext('webgl2', { antialias: QUALITY[q].aa })) throw Error('WebGL 2 を利用できません');
        view = createView3D(cv, { quality: q, camera: camRef.current, kits: kits.current, sky: skyRef.current, lineups: roster.current.list, tick: feed.current.last.t, pickCameraTargetOnly: true, onCelebrate: on => celCb.current?.(on), onPlayerTap: () => { pickAt.current = performance.now(); }, onPick: i => { userChose.current = true; selectTarget(i); }, onGoal: () => setGoal(true), onReplay: on => { setRp(on); cb.current?.(on); }, onLost: () => { cb.current?.(false); if (unavailable.current) unavailable.current(); else setErr('3Dの描画が中断されました。2Dに切り替えてください'); }, onRestored: () => setErr('') });
        view.setSelected(targets.current[camRef.current] ?? -1);
        api.current = view; window.view3d = view; // 確認用
        setOpts({ cams: CAMERAS.map(c => [c.id, c.name]), quals: QUALITY.map(x => x.name) });
        let last = performance.now(), nextDraw = last, buffered = null, previousInterval = 0;
        const adjustResolution = resolutionBudget();
        let pendingScale = null;
        const loop = now => {
          raf = requestAnimationFrame(loop);
          const r = feed.current;
          if (buffered !== r.seq) { view.addFrames(r.seq); buffered = r.seq; }
          const active = (r.at > 0 && now - r.at < IDLE_AFTER_MS) || view.isReplay();
          const interval = 1000 / (active ? fpsRef.current : IDLE_FPS);
          if (interval !== previousInterval) {
            previousInterval = interval;
            nextDraw = last + interval;
            adjustResolution(now, 0, interval, false);
          }
          if (now + 1 < nextDraw) return;
          nextDraw = Math.max(nextDraw + interval, now + interval / 2);
          // サイズ変更で消える描画バッファは、次の描画の直前に切り替える。
          if (pendingScale !== null) { view.setResolutionScale(pendingScale); pendingScale = null; }
          const { a, b, u } = sampleFrames(r.seq, r.at ? (now - r.at) / 1000 / r.gap : 1);
          // 動作も表示中の試合時刻から進める。通信待ち・停止中は足踏みしない。
          const begin = performance.now();
          view.update(a, b, u, (now - last) / 1000);
          pendingScale = adjustResolution(now, performance.now() - begin, interval, active) ?? null;
          const deg = view.attackAngle(); // 画面上の矢印は、カメラの向きに合わせて回す
          if (deg !== null && attackArrow?.current) attackArrow.current.style.transform = `rotate(${deg.toFixed(0)}deg)`;
          last = now;
        };
        raf = requestAnimationFrame(loop);
      } catch (e) { if (!dead) { if (unavailable.current) unavailable.current(); else setErr(`3Dを開始できません（${e.message}）。2Dに切り替えてください`); } }
    })();
    return () => { dead = true; cancelAnimationFrame(raf); view?.dispose(); celCb.current?.(false); api.current = null; cv.remove(); };
  }, [q]);
  const who = i => { const p = players?.[Math.floor(i / 11)]?.[i % 11]; return p ? `${i < 11 ? '自校' : '相手'} ${p.no} ${p.name}` : `${i}`; };
  const camera=opts?html`
      <select aria-label="カメラ" value=${cam} onChange=${e => { userChose.current = true; changeCamera(e.currentTarget.value); }}>${opts.cams.map(([id, name]) => html`<option value=${id}>${name}</option>`)}</select>
      ${cam === 'player' && !rp ? html`<select aria-label="目線の選手" value=${sel} onChange=${e => { userChose.current = true; selectTarget(+e.currentTarget.value); }}>
        <option value="-1">ボール保持者</option>
        ${players?.flatMap((team, side) => team.map((p, slot) => p ? html`<option value=${side * 11 + slot}>${who(side * 11 + slot)}</option>` : null))}
      </select>` : null}
      ${cam === 'chase' && sel >= 0 && !rp ? html`<button aria-label="追従を解除" onClick=${() => { userChose.current = true; selectTarget(-1); }}>追従: ${who(sel)} ✕</button>` : null}
      ${rp ? null : slowAt >= 0 ? html`<button title="退場の場面をスローで1回再生" onClick=${() => { api.current?.startReplay(slowAt); onSlowDone?.(); }}>⏪ 退場の場面</button>` : showGoalReplay && goal ? html`<button onClick=${() => api.current?.startReplay()}>⏪ ゴールをもう一度</button>` : null}`:null;
  const settings=opts?html`
      <label>選手名<select aria-label="選手名" value=${nm} onChange=${e => { const v = e.currentTarget.value; setNm(v); }}><option value="near">ボール周辺</option><option value="all">全員</option><option value="own">自校のみ</option><option value="none">なし</option></select></label>
      <label>吹き出し<select aria-label="吹き出し" value=${bl} onChange=${e => { const v = e.currentTarget.value; setBl(v); }}><option value="all">すべて</option><option value="few">少なめ（見せ場だけ）</option><option value="none">なし</option></select></label>
      <label>汗（消耗）<select aria-label="汗" value=${sw} onChange=${e => { const v = e.currentTarget.value; setSw(v); }}><option value="on">あり</option><option value="off">なし</option></select></label>
      ${sky?.minute !== undefined ? html`<small>開始 ${Math.floor(sky.minute / 60)}:${String(sky.minute % 60).padStart(2, '0')} · ${sky.season}・${TIME_NAMES[sky.time]}・${WEATHER_NAMES[sky.weather]}</small>` : null}
      ${closeup ? html`<label>寄りの演出<select aria-label="寄りの演出" value=${zoomShot} onChange=${e => setZoomShot(e.currentTarget.value)}><option value="on">あり</option><option value="off">なし</option></select></label>` : null}
      ${extreme !== undefined ? html`<label>エクストリーム演出<select aria-label="エクストリーム演出" value=${xfx} onChange=${e => setXfx(e.currentTarget.value)}><option value="on">あり</option><option value="off">なし</option></select></label>` : null}
      <label>画質<select aria-label="画質" value=${q} onChange=${e => { const v = +e.currentTarget.value; setQ(v); }}>${opts.quals.map((n, i) => html`<option value=${i}>${n}</option>`)}</select></label>
      <label>描画上限<select aria-label="描画上限" value=${fps} onChange=${e => setFps(+e.currentTarget.value)}><option value="30">30 fps</option><option value="60">60 fps</option></select></label>
`:null;
  return html`<div class="pitch3d" ref=${box}></div>
    ${rp ? html`<button class="replay-skip" onClick=${e => { e.stopPropagation(); api.current?.stopReplay(); }}>リプレイ中 ▶| スキップ</button>` : null}
    ${extreme !== undefined && !err ? html`<${ExtremeAura} on=${extremeOn} quality=${q}/>` : null}
    <${MatchControls} controls=${controls} camera=${camera} settings=${settings}/>
    ${hint && !err && !hideHint ? html`<div class="pitch3d-hint">指で回転・2本でズーム・ダブルタップで戻す${cam === 'player' && !rp ? '・選手タップで目線' : ''}</div>` : null}
    ${err ? html`<div class="pitch3d-error" role="alert">${err}</div>` : null}`;
}
