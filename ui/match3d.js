// 試合画面の3D表示（render/view3d.js を試合画面に載せる部品）。3D一式は、3Dに切り替えたときに初めて読み込む。
import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';

const KEY = 'fb3d';
export function load3d(k, d) { try { return localStorage.getItem(`${KEY}:${k}`) ?? d; } catch (_) { return d; } }
export function save3d(k, v) { try { localStorage.setItem(`${KEY}:${k}`, String(v)); } catch (_) { /* 保存できなくても動く */ } }

// frame = 試合画面が受け取った最新のコマ。前のコマとの間を、届いた間隔に合わせて滑らかにつなぐ。
export function Pitch3D({ frame, players }) {
  const box = useRef(null), feed = useRef({ prev: frame, cur: frame, at: 0, gap: 0.1 }), api = useRef(null);
  const [cam, setCam] = useState(() => load3d('cam', 'tv')), [q, setQ] = useState(() => +load3d('q', '0') || 0);
  const camRef = useRef(cam);
  const [opts, setOpts] = useState(null), [err, setErr] = useState(''), [sel, setSel] = useState(-1), [hint, setHint] = useState(true);
  useEffect(() => {
    const r = feed.current, now = performance.now();
    if (frame === r.cur) return;
    if (r.at) r.gap = Math.min(0.6, Math.max(0.03, (now - r.at) / 1000)) * 0.5 + r.gap * 0.5;
    r.prev = r.cur; r.cur = frame; r.at = now;
  }, [frame]);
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
        view = createView3D(cv, { quality: q, camera: camRef.current, onPick: setSel, onLost: () => setErr('3Dの描画が中断されました。2Dに切り替えてください') });
        api.current = view;
        setOpts({ cams: CAMERAS.map(c => [c.id, c.name]), quals: QUALITY.map(x => x.name) });
        let last = performance.now();
        const loop = now => {
          const r = feed.current, u = r.cur === r.prev ? 1 : Math.min(1, (now - r.at) / 1000 / r.gap);
          view.update(r.prev, r.cur, u, (now - last) / 1000, 1);
          last = now; raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (e) { if (!dead) setErr(`3Dを開始できません（${e.message}）。2Dに切り替えてください`); }
    })();
    return () => { dead = true; cancelAnimationFrame(raf); view?.dispose(); api.current = null; cv.remove(); };
  }, [q]);
  const who = i => { const p = players?.[Math.floor(i / 11)]?.[i % 11]; return p ? `${i < 11 ? '自校' : '相手'} ${p.no} ${p.name}` : `${i}`; };
  return html`<div class="pitch3d" ref=${box}></div>
    <div class="pitch3d-tools">${opts ? html`
      <select aria-label="カメラ" value=${cam} onChange=${e => { const v = e.currentTarget.value; camRef.current = v; setCam(v); save3d('cam', v); api.current?.setCamera(v); }}>${opts.cams.map(([id, name]) => html`<option value=${id}>${name}</option>`)}</select>
      <select aria-label="画質" value=${q} onChange=${e => { const v = +e.currentTarget.value; setQ(v); save3d('q', v); }}>${opts.quals.map((n, i) => html`<option value=${i}>画質${n}</option>`)}</select>
      ${sel >= 0 ? html`<button onClick=${() => { api.current?.setSelected(-1); setSel(-1); }}>目線: ${who(sel)} ✕</button>` : null}` : null}</div>
    ${hint && !err ? html`<div class="pitch3d-hint">指で回転・2本でズーム・ダブルタップで戻す・選手タップで目線</div>` : null}
    ${err ? html`<div class="pitch3d-error" role="alert">${err}</div>` : null}`;
}
