// 試合前の「VS紹介」の表示（高校・サクセス・Jリーグで共通）。表示だけで、試合の入力・保存には含めない。
// info = { title, reward, sides: [{ name, kit（着るユニ）, player: faceOf の人＋no・label / null, emblem（高校の校章）か mark（クラブの色の印 {color, round}） }] }
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {Emblem} from './emblem.js';
import {onAccent} from './onAccent.js';
import {VsBody,VsVenue} from './vsArt.js';

export const VS_MS = 2400; // 代表の対戦紹介と同じ長さ

// 画面のどこを押しても飛ばせる。押さなければ VS_MS で閉じる。中身は 844×390 の舞台を画面に合わせて拡大縮小する。
export function VsIntro({info, onDone}) {
  const done = useRef(onDone), root = useRef(null), fit = useRef(null), [scale, setScale] = useState(1);
  done.current = onDone;
  useEffect(() => {
    root.current?.focus();
    const size = () => { const b = fit.current; if (b) setScale(Math.min(b.clientWidth / 844, b.clientHeight / 390)); };
    size(); addEventListener('resize', size);
    const t = setTimeout(() => done.current(), VS_MS);
    return () => { clearTimeout(t); removeEventListener('resize', size); };
  }, []);
  const colors = [0, 1].map(i => info.sides[i].kit.shirt);
  return html`<div class="vs-intro" ref=${root} tabindex="-1" role="dialog" aria-label="試合前の対戦紹介" style=${{'--vs-c0': colors[0], '--vs-c1': colors[1]}} onClick=${() => done.current()} onKeyDown=${e => { if (e.key === 'Escape') done.current(); }}>
    <${VsVenue} colors=${colors}/>
    <div class="vs-fit" ref=${fit}><div class="vs-stage" style=${{transform: `translate(-50%,-50%) scale(${scale})`}}>
      <div class="vs-slash"></div>
      <div class="vs-top"><p class="vs-title">${info.title}</p>${info.reward ? html`<b class="vs-reward">勝てば ${info.reward}</b>` : null}</div>
      ${info.sides.map((s, i) => html`<div class=${`vs-school vs-side-${i}`}>
        ${s.mark ? html`<i class=${`vs-mark-club${s.mark.round ? ' is-round' : ''}`} style=${{background: s.mark.color}} aria-hidden="true"></i>` : html`<${Emblem} emblem=${s.emblem} size=${40}/>`}
        <b class=${`vs-name${s.name.length >= 14 ? ' is-longer' : s.name.length >= 10 ? ' is-long' : ''}`}>${s.name}</b>
      </div>
      ${s.player ? html`<div class=${`vs-actor vs-side-${i}`}><${VsBody} player=${s.player} kit=${s.kit} side=${i} id=${`vs-shirt${i}`}/></div>
        <div class=${`vs-card vs-side-${i}`}><span class="vs-num" style=${{color: onAccent(colors[i])}}>${s.player.no ?? ''}</span>
          <span class="vs-meta">${s.player.tag ? html`<small class="vs-tag">${s.player.tag}</small>` : null}<span class="vs-player">${s.player.label}</span></span></div>` : null}`)}
      <strong class="vs-mark"><span>VS</span></strong>
      <button type="button" class="vs-go" onClick=${e => { e.stopPropagation(); done.current(); }}>試合へ ▶</button>
    </div></div>
  </div>`;
}
