import { html } from './vendor/preact-htm.js';

// 縮小しても判別できる国旗の図。細部を省いた記号は画面用。
const horizontal = {
  ger:['#151515','#d00','#ffce00'], ned:['#ae1c28','#fff','#21468b'], aut:['#ed2939','#fff','#ed2939'],
  pol:['#fff','#dc143c'], ukr:['#0057b7','#ffd700'], idn:['#ce1126','#fff'],
  tha:['#a51931','#fff','#2d2a4a','#2d2a4a','#fff','#a51931'],
  irn:['#239f40','#fff','#da0000'], egy:['#ce1126','#fff','#111'], gha:['#ce1126','#fcd116','#006b3f'],
  bol:['#d52b1e','#f9e300','#007934'], col:['#fcd116','#fcd116','#003893','#ce1126'],
  ecu:['#ffdd00','#ffdd00','#034ea2','#ed1c24'], ven:['#fce300','#003da5','#ef3340'],
  par:['#d52b1e','#fff','#0038a8'], cro:['#f00','#fff','#171796'], srb:['#c6363c','#0c4076','#fff'],
  arg:['#74acdf','#fff','#74acdf'], uru:['#fff','#0038a8','#fff','#0038a8','#fff','#0038a8','#fff','#0038a8','#fff'],
  crc:['#002b7f','#fff','#ce1126','#ce1126','#fff','#002b7f'], hon:['#00bce4','#fff','#00bce4'],
  slv:['#0f47af','#fff','#0f47af'], hai:['#00209f','#d21034'], uzb:['#1eb8ed','#ce1126','#fff','#ce1126','#1eb53a'],
  tjk:['#cc0000','#fff','#006600'], prk:['#024fa2','#fff','#ed1c27','#ed1c27','#ed1c27','#fff','#024fa2'],
};
const vertical = {
  fra:['#0055a4','#fff','#ef4135'], ita:['#009246','#fff','#ce2b37'], bel:['#111','#fdda24','#ef3340'],
  irl:['#169b62','#fff','#ff883e'], civ:['#f77f00','#fff','#009e60'], nga:['#008753','#fff','#008753'],
  mex:['#006847','#fff','#ce1126'], per:['#d91023','#fff','#d91023'], cmr:['#007a5e','#ce1126','#fcd116'],
  mli:['#14b53a','#fcd116','#ce1126'], sen:['#00853f','#fdef42','#e31b23'],
};
const stripes = (colors, upright=false) => colors.map((color,i) => html`<rect
  x=${upright?30*i/colors.length:0} y=${upright?0:20*i/colors.length}
  width=${upright?30/colors.length:30} height=${upright?20:20/colors.length} fill=${color}/>`);
function star(x,y,r,color) {
  const points=Array.from({length:10},(_,i)=>{
    const a=(i*36-90)*Math.PI/180, d=i%2?r*.42:r;
    return (x+Math.cos(a)*d)+','+(y+Math.sin(a)*d);
  }).join(' ');
  return html`<polygon points=${points} fill=${color}/>`;
}
function cross(bg,outer,inner=null) {
  return html`<rect width="30" height="20" fill=${bg}/><path d="M0 10h30M11 0v20" stroke=${outer} stroke-width="5"/>
    ${inner?html`<path d="M0 10h30M11 0v20" stroke=${inner} stroke-width="2.5"/>`:null}`;
}
function symbol(id) {
  switch(id) {
    case 'jpn': return html`<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5.8" fill="#bc002d"/>`;
    case 'kor': return html`<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5" fill="#cd2e3a"/>
      <path d="M10 10a5 5 0 0 0 10 0c-1-3-4-3-5 0s-4 3-5 0" fill="#0047a0"/>
      ${[[5,5,-35],[25,5,35],[5,15,35],[25,15,-35]].map(([x,y,a])=>html`<path
        transform=${'translate('+x+' '+y+') rotate('+a+')'} d="M-3 -2h6M-3 0h6M-3 2h6" stroke="#151515" stroke-width="1"/>`)}`;
    case 'bra': return html`<rect width="30" height="20" fill="#009c3b"/><path d="m15 2 13 8-13 8L2 10Z" fill="#ffdf00"/>
      <circle cx="15" cy="10" r="5" fill="#002776"/><path d="M10.5 9q5-2 9 3" fill="none" stroke="#fff" stroke-width="1.2"/>`;
    case 'esp': return stripes(['#aa151b','#f1bf00','#f1bf00','#aa151b']);
    case 'por': return html`<rect width="30" height="20" fill="#da291c"/><rect width="12" height="20" fill="#046a38"/>
      <circle cx="12" cy="10" r="3.6" fill="#ffcc29"/><path d="M10 7h4v4l-2 2-2-2Z" fill="#da291c"/>`;
    case 'eng': return cross('#fff','#c8102e');
    case 'den': return cross('#c60c30','#fff');
    case 'swe': return cross('#006aa7','#fecc00');
    case 'nor': return cross('#ba0c2f','#fff','#00205b');
    case 'sco': return html`<rect width="30" height="20" fill="#0065bd"/><path d="m0 0 30 20m0-20L0 20" stroke="#fff" stroke-width="4"/>`;
    case 'sui': return html`<rect width="30" height="20" fill="#d52b1e"/><path d="M12 4h6v12h-6zM9 7h12v6H9z" fill="#fff"/>`;
    case 'usa': return html`${stripes(Array.from({length:13},(_,i)=>i%2?'#fff':'#b22234'))}
      <rect width="15" height="11" fill="#3c3b6e"/>${[2,5.5,9].map(y=>[2,5,8,11,14].map(x=>star(x,y,1,'#fff')))}`;
    case 'can': return html`<rect width="30" height="20" fill="#fff"/><path d="M0 0h7v20H0zm23 0h7v20h-7z" fill="#d80621"/>
      <path d="m15 3 2 5 3-2-1 5 3 1-6 3v3h-2v-3l-6-3 3-1-1-5 3 2Z" fill="#d80621"/>`;
    case 'chn': return html`<rect width="30" height="20" fill="#de2910"/>${star(6,6,4,'#ffde00')}
      ${[[11,2],[13,5],[13,8],[11,11]].map(([x,y])=>star(x,y,1.4,'#ffde00'))}`;
    case 'vie': return html`<rect width="30" height="20" fill="#da251d"/>${star(15,10,7,'#ff0')}`;
    case 'ind': return html`${stripes(['#ff9933','#fff','#138808'])}<circle cx="15" cy="10" r="2.8" fill="none" stroke="#000080" stroke-width="1.2"/>`;
    case 'arg': case 'uru': return html`${stripes(horizontal[id])}<circle cx=${id==='uru'?5:15}
      cy=${id==='uru'?5:10} r="3" fill="#f6b40e" stroke="#a66a00" stroke-width=".5"/>`;
    case 'mar': return html`<rect width="30" height="20" fill="#c1272d"/><path d="m15 4 3.6 11-9.5-7h11.8l-9.5 7Z" fill="none" stroke="#006233" stroke-width="1.3"/>`;
    case 'tur': case 'tun': return html`<rect width="30" height="20" fill="#e30a17"/>
      ${id==='tun'?html`<circle cx="15" cy="10" r="6" fill="#fff"/>`:null}
      <circle cx="13" cy="10" r="5" fill=${id==='tun'?'#e30a17':'#fff'}/><circle cx="15" cy="8.8" r="4" fill=${id==='tun'?'#fff':'#e30a17'}/>
      ${star(18,10,2.5,id==='tun'?'#e30a17':'#fff')}`;
    case 'ksa': return html`<rect width="30" height="20" fill="#006c35"/><path d="m6 8 2 2 3-3 2 3 3-4 2 4 3-2 3 1M8 15h15" fill="none" stroke="#fff" stroke-width="1.5"/>`;
    case 'qat': case 'bhr': return html`<rect width="30" height="20" fill=${id==='qat'?'#8a1538':'#ce1126'}/>
      <path d="M0 0h9l4 2-4 2 4 2-4 2 4 2-4 2 4 2-4 2 4 2-4 2H0Z" fill="#fff"/>`;
    case 'uae': case 'oma': return html`${stripes(['#007a3d','#fff','#d40000'])}<rect width="8" height="20" fill="#c8102e"/>`;
    case 'kuw': return html`${stripes(['#007a3d','#fff','#ce1126'])}<path d="M0 0 7 7v6l-7 7Z" fill="#111"/>`;
    case 'jor': case 'pal': return html`${stripes(['#111','#fff','#007a3d'])}<path d="M0 0 15 10 0 20Z" fill="#ce1126"/>
      ${id==='jor'?star(5,10,2,'#fff'):null}`;
    case 'rsa': return html`<rect width="30" height="10" fill="#de3831"/><rect y="10" width="30" height="10" fill="#002395"/>
      <path d="m0 0 14 10H30M0 20l14-10" stroke="#fff" stroke-width="7" fill="none"/>
      <path d="m0 0 14 10H30M0 20l14-10" stroke="#007a4d" stroke-width="4.5" fill="none"/>
      <path d="M0 3 10 10 0 17Z" fill="#111" stroke="#ffb612" stroke-width="1.5"/>`;
    case 'sen': case 'cmr': return html`${stripes(vertical[id],true)}${star(15,10,3,id==='cmr'?'#fcd116':'#00853f')}`;
    case 'gha': return html`${stripes(horizontal[id])}${star(15,10,3,'#111')}`;
    case 'jam': return html`<rect width="30" height="20" fill="#009b3a"/><path d="M0 0 15 10 0 20Zm30 0L15 10l15 10Z" fill="#111"/>
      <path d="m0 0 30 20m0-20L0 20" stroke="#fed100" stroke-width="3.5"/>`;
    case 'chi': return html`${stripes(['#fff','#d52b1e'])}<rect width="10" height="10" fill="#0039a6"/>${star(5,5,3,'#fff')}`;
    case 'alg': return html`${stripes(['#006233','#fff'],true)}<circle cx="15" cy="10" r="5" fill="#d21034"/>
      <circle cx="17" cy="9" r="4" fill="#fff"/>${star(19,10,2.4,'#d21034')}`;
    case 'phi': return html`${stripes(['#0038a8','#ce1126'])}<path d="M0 0 15 10 0 20Z" fill="#fff"/>
      <circle cx="5" cy="10" r="2.6" fill="#fcd116"/>`;
    case 'aus': case 'nzl': case 'fij': return html`<rect width="30" height="20" fill=${id==='fij'?'#68bfe5':'#012169'}/>
      <svg width="15" height="10" viewBox="0 0 30 20"><rect width="30" height="20" fill="#012169"/>
        <path d="m0 0 30 20m0-20L0 20" stroke="#fff" stroke-width="5"/><path d="m0 0 30 20m0-20L0 20" stroke="#c8102e" stroke-width="2"/>
        <path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="7"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="4"/></svg>
      ${id==='fij'?html`<path d="M21 6h6v6l-3 3-3-3Z" fill="#fff" stroke="#b21"/>`:
        [[23,4],[27,9],[21,12],[24,17]].map(([x,y])=>star(x,y,1.8,id==='nzl'?'#e4002b':'#fff'))}`;
    case 'mex': return html`${stripes(vertical.mex,true)}<circle cx="15" cy="10" r="2.6" fill="#8a663c" stroke="#39764a" stroke-width="1"/>`;
    case 'irq': return html`${stripes(['#ce1126','#fff','#111'])}<path d="M10 10h10m-8-2v4m5-4v4" stroke="#168348" stroke-width="1.3"/>`;
    case 'syr': return html`${stripes(['#ce1126','#fff','#111'])}${star(11,10,2,'#007a3d')}${star(19,10,2,'#007a3d')}`;
    case 'lbn': return html`${stripes(['#ed1c24','#fff','#fff','#ed1c24'])}<path d="m15 5 4 5h-2l3 3h-4v2h-2v-2h-4l3-3h-2Z" fill="#00843d"/>`;
    case 'cod': return html`<rect width="30" height="20" fill="#007fff"/><path d="M-3 19 29 -2m-26 25L33 2" stroke="#f7d618" stroke-width="7"/>
      <path d="M-3 19 29 -2m-26 25L33 2" stroke="#ce1021" stroke-width="4"/>${star(5,5,3.5,'#f7d618')}`;
    case 'oma': return html`${stripes(['#fff','#d40000','#008000'])}<rect width="8" height="20" fill="#db161b"/>`;
    case 'kgz': return html`<rect width="30" height="20" fill="#e8112d"/>
      <circle cx="15" cy="10" r="5.5" fill="#ffdf00"/><circle cx="15" cy="10" r="3" fill="#e8112d"/>
      <path d="m12 8 6 4m-6 0 6-4" stroke="#ffdf00" stroke-width="1.2"/>`;
    case 'pan': return html`<rect width="30" height="20" fill="#fff"/><path d="M15 0h15v10H15Z" fill="#d21034"/>
      <path d="M0 10h15v10H0Z" fill="#005293"/>${star(7.5,5,3,'#005293')}${star(22.5,15,3,'#d21034')}`;
    default: return null;
  }
}
export const hasNationFlag = id => !!(symbol(id) || horizontal[id] || vertical[id]);
export function NationFlag({ id, name, className='nation-flag' }) {
  const picture=symbol(id) ?? (horizontal[id]?stripes(horizontal[id]):vertical[id]?stripes(vertical[id],true):null);
  return html`<svg class=${className} viewBox="0 0 30 20" role="img" aria-label=${name?name+'の国旗':'国旗'}>
    ${picture ?? html`<rect width="30" height="20" fill="#e8e5dd"/><text x="15" y="13" text-anchor="middle" font-size="8" fill="#333">${id?.toUpperCase() ?? '—'}</text>`}</svg>`;
}
