import {html,createContext,useContext} from './vendor/preact-htm.js';
import {Portrait,faceFeatures} from './portrait.js';
import {FACE_SKIN} from '../data/faceparts.js';

// 練習の説明用イラスト。試合計算・選手の状態・乱数には接続しない。
const KITS={green:['#85d7b1','#245c49'],gold:['#f4cb68','#956333'],red:['#f08073','#8d4144'],blue:['#87c8e5','#376b87']};
const SceneTeam=createContext(null);
function Athlete({x,y,kit='green',pose='idle',flip=false,delay='0s',travel='',skin='#dbaa82'}) {
  const team=useContext(SceneTeam),player=team?.players?.[Math.abs(Math.round(x+y))%team.players.length];
  const [shirt,shade]=team&&kit!=='blue'?[kit==='red'?team.kit.alt:team.kit.main,'#294039']:KITS[kit];
  const skinColor=player?FACE_SKIN[faceFeatures(player.face.seed).skin]:skin;
  return html`<g transform=${`translate(${x} ${y})`}><g class=${`scene-travel ${travel}`} style=${{'--delay':delay}}>
    <ellipse class="athlete-shadow" cy="1" rx="12" ry="3" fill="#092c24" opacity=".3"/>
    <g transform=${`scale(${flip?-1:1} 1)`}><g class=${`scene-athlete pose-${pose}`}>
      <g transform="translate(-3 -13)"><g class="athlete-leg back"><path d="M0 0 0 7-4 14" stroke=${shade}/><path d="m-4 14 6 1" stroke="#172c31"/></g></g>
      <g transform="translate(-5 -27)"><path class="athlete-arm back" d="M0 0-3 8 3 10" stroke=${skinColor}/></g>
      <path d="M-6-29 4-30 8-23 5-15-6-15-8-23Z" fill=${shirt} stroke=${shade} stroke-width=".7"/>
      ${team&&kit!=='blue'&&team.kit.mainPat?html`<path d=${team.kit.mainPat==='v'?'M-3-29h3v14h-3Z':team.kit.mainPat==='h'?'M-7-24h13v3H-7Z':'M0-29l4-1 4 7-3 8H0Z'} fill=${team.kit.mainSub||team.kit.alt}/>`:null}
      <path d="m-6-16 11 0 1 6-6 1-1-3-1 3-5-1Z" fill=${shade}/>
      <path d="M-5-26 2-27" stroke="#e7f1e0" stroke-width="1.3" opacity=".8"/>
      <g transform="translate(2 -13)"><g class="athlete-leg front"><path d="M0 0 2 7 2 14" stroke=${skinColor}/><path d="m2 10 0 4" stroke="#e4eddb"/><path d="m2 14 6 1" stroke="#172c31"/></g></g>
      <g transform="translate(4 -27)"><path class="athlete-arm front" d="M0 0 5 7 9 4" stroke=${skinColor}/></g>
      ${player&&kit!=='blue'?html`<g transform="translate(-5.5 -42) scale(.23)"><${Portrait} player=${player} size=${48}/></g>`:html`<circle cy="-35" r="5" fill=${skinColor}/><path d="M-5-35q-1-7 6-5 5 0 4 5l-4-2-6 2" fill="#24373a"/><circle cx="3" cy="-35" r=".6" fill="#25312d"/>`}
    </g></g>
  </g></g>`;
}
const Cone=({x,y})=>html`<g transform=${`translate(${x} ${y})`}><ellipse cy="2" rx="6" ry="2" fill="#133c30" opacity=".3"/><path d="M-5 1 0-10 5 1Z" fill="#f0a36a"/><path d="M-2-4h4" stroke="#ffdebb" stroke-width="2"/><path d="M-7 2H7" stroke="#b36642" stroke-width="2"/></g>`;
const Ball=({route})=>html`${route==='cross'?html`<ellipse class="scene-cross-shadow" rx="5" ry="2" fill="#0d3029" opacity=".28"/>`:null}<g class=${`scene-ball route-${route}`}>${route==='cross'?null:html`<ellipse cy="4" rx="5" ry="2" fill="#0d3029" opacity=".28"/>`}<circle r="4" fill="#fff6df" stroke="#2e4b44" stroke-width=".8"/><path d="m-1-2 2 0 1 2-2 1-2-1Z" fill="#38544c"/></g>`;
const Goal=({left=false})=>html`<g transform=${left?'translate(320 0) scale(-1 1)':''}><path d="m273 64 29-9v43l-29 11Z" fill="#e4eee5" fill-opacity=".1" stroke="#bad1bf"/><path d="m273 64-8-6 28-8 9 5 M265 58v43l8 8 M265 101l28-10 9 7" fill="none" stroke="#a6bcaa"/><path d="m280 62 0 44m8-47v44m7-46v43M273 76l29-10m-29 22 29-10m-29 22 29-10" stroke="#c3d7c8" stroke-width=".6" opacity=".6"/><path d="M273 109V64l29-9v43" fill="none" stroke="#f4f1db" stroke-width="2.4" stroke-linejoin="round"/></g>`;
const Coach=()=>html`<g transform="translate(290 39) scale(.7)"><${Athlete} x=${0} y=${0} kit="blue"/><path d="M-12-24h11v15h-11Z" fill="#e7dcc0" stroke="#56685a"/><path d="M-9-20h5m-5 3h5" stroke="#687d68"/></g>`;
function Ground({rest=false,track=false}) {
  return html`<rect width="320" height="180" rx="10" fill="#a6c4ac"/>
    <path d="M0 0h320v35H0Z" fill="#c1d5bf"/><path d="M0 26h320v15H0Z" fill="#7f9c83"/>
    <g fill="#8ca790"><path d="M18 6h56v30H18Z"/><path d="M15 6 46 0 78 6Z" fill="#678674"/><path d="M24 14h9v9h-9m15-9h9v9h-9m15-9h9v9h-9" fill="#d7dfbf"/></g>
    <g stroke="#668a73" stroke-width="1" opacity=".6"><path d="M0 32h320M0 39h320"/>${[6,42,78,114,150,186,222,258,294].map(x=>html`<path d=${`M${x} 27v15`}/>` )}</g>
    <g fill="#70987c"><circle cx="248" cy="15" r="13"/><circle cx="268" cy="12" r="16"/><circle cx="287" cy="19" r="13"/></g><path d="M269 25v12" stroke="#6b8070" stroke-width="4"/>
    <path d="M0 43h320v137H0Z" fill=${rest?'#649779':'#397d62'}/>
    ${rest?html`<path d="M0 142 320 113v67H0Z" fill="#b9b39a"/><ellipse cx="120" cy="110" rx="75" ry="32" fill="#356d53" opacity=".3"/>`:track?html`<ellipse cx="160" cy="108" rx="130" ry="43" fill="none" stroke="#b8896e" stroke-width="28"/><ellipse cx="160" cy="108" rx="130" ry="43" fill="none" stroke="#e7c5a8" stroke-width=".8"/><ellipse cx="160" cy="108" rx="121" ry="35" fill="none" stroke="#e7c5a8" stroke-width=".8"/>`:html`
    ${[0,2,4,6].map(i=>html`<path d=${`M${18+i*40} 45h20v118h-20Z`} fill="#43866b" opacity=".55"/>`)}
    <path d="M18 47h284v116H18Z M160 47v116" fill="none" stroke="#c9dfbd" stroke-width="1" opacity=".7"/><ellipse cx="160" cy="105" rx="26" ry="18" fill="none" stroke="#c9dfbd" opacity=".6"/><path d="M18 77h31v55H18m284-55h-31v55h31" fill="none" stroke="#c9dfbd" opacity=".6"/>`}
    <path d="M8 174h304" stroke="#1b5943" stroke-width="3" opacity=".45"/>
  `;
}
function Drill({menu}) {
  const team=useContext(SceneTeam);
  if(menu==='rest')return html`<g><path d="M79 103h117v10H79Z" fill="#c9aa78"/><path d="M82 92h111v8H82Z" fill="#dbbf89"/><path d="M87 113v18m101-18v18" stroke="#35574c" stroke-width="4"/>
    <g class="scene-recovery">${team?html`<g transform="translate(114 66) scale(.29)"><${Portrait} player=${team.players[0]} size=${48}/></g>`:html`<circle cx="121" cy="76" r="6" fill="#dbaa82"/><path d="M115 70q8-4 12 3" stroke="#253a36" stroke-width="4"/>`}<path d="m114 85 12-1 6 20h-20Z" fill=${team?.kit.main||'#f0ce75'}/><path d="m117 104 20 0 2 20m-14-20 19 2 4 17" fill="none" stroke="#284f46" stroke-width="6"/><path d="m139 125 9 1m0-2 8 0" stroke="#20382f" stroke-width="4"/><path d="m115 88-6 16 14 1m3-17 9 12 8-3" fill="none" stroke="#dbaa82" stroke-width="4"/></g>
    <path d="M166 115h25l4 17h-33Z" fill="#3b5b60"/><path d="M169 114q9-14 18 0" fill="none" stroke="#3b5b60" stroke-width="3"/><rect x="207" y="109" width="8" height="19" rx="2" fill="#a4d8d0"/><path d="M209 106h4v3h-4" fill="#e1dfb9"/>
    <g class="recovery-air" stroke="#e7eed8" fill="none" stroke-linecap="round"><path d="M149 68q6-7 0-14m10 12q6-7 0-14"/></g>
    ${team?html`<${Athlete} x=${231} y=${142}/><${Athlete} x=${65} y=${133} flip=${true}/>`:null}</g>`;
  if(menu==='running')return html`${[0,1,2].map((n)=>html`<${Athlete} x=${50-n*23} y=${143-n*9} pose="run" travel="travel-running" kit=${n===1?'gold':'green'} delay=${`${-n*1.8}s`}/>`)}<${Coach}/>`;
  if(menu==='physical')return html`${[75,125,175,225].map(x=>html`<g><path d=${`M${x-12} 127v-18h22v18`} fill="none" stroke="#edcf7e" stroke-width="3"/><path d=${`M${x-16} 127h9m14 0h9`} stroke="#244d40" stroke-width="2"/></g>`)}<${Athlete} x=${142} y=${117} pose="jump" kit="gold"/><${Athlete} x=${53} y=${143} pose="run" travel="travel-steps"/><${Cone} x=${250} y=${139}/><${Coach}/>`;
  if(menu==='basic')return html`${[90,125,160,195,230].map((x,i)=>html`<${Cone} x=${x} y=${i%2?109:123}/>`)}<path class="scene-guide" d="M65 126Q90 105 110 125T160 125 210 125 251 118"/><${Athlete} x=${66} y=${117} pose="run" travel="travel-dribble"/><${Ball} route="dribble"/><${Athlete} x=${45} y=${75} kit="gold"/><${Coach}/>`;
  if(menu==='shoot')return html`<${Goal}/><path class="scene-guide" d="M101 127 282 92"/><${Cone} x=${84} y=${144}/><${Athlete} x=${95} y=${122} pose="kick"/><${Athlete} x=${265} y=${109} pose="keeper" flip=${true} kit="gold"/><${Athlete} x=${57} y=${145}/><${Ball} route="shot"/>`;
  if(menu==='setplay')return html`<${Goal}/><path d="M35 137v-29l15 6-15 7" stroke="#f6d676" fill="#f6d676" stroke-width="2"/><path class="scene-guide" d="M59 145Q151 34 247 98"/><${Athlete} x=${51} y=${142} pose="kick"/><${Athlete} x=${225} y=${111} pose="header" kit="gold"/><${Athlete} x=${248} y=${127} kit="red"/><${Athlete} x=${275} y=${94} pose="keeper" flip=${true} kit="blue"/><${Ball} route="cross"/>`;
  if(menu==='defense')return html`<path d="M104 71h80v73h-80Z" fill="#8fd0db" opacity=".12"/><path d="M147 84 176 131" stroke="#a5d8e2" stroke-width="2" stroke-dasharray="4 4"/><${Cone} x=${109} y=${145}/><${Cone} x=${188} y=${145}/><${Athlete} x=${147} y=${99} pose="shuffle" travel="travel-cover" kit="blue"/><${Athlete} x=${176} y=${140} pose="shuffle" travel="travel-cover" kit="blue" delay="-1s"/><${Athlete} x=${231} y=${119} pose="kick" flip=${true} kit="red"/><${Ball} route="defend"/><${Coach}/>`;
  if(menu==='tactics'||menu==='manager')return html`<path d="M78 63h152v83H78Z M129 63v83m50-83v83M78 104h152" fill="#a5d8e2" fill-opacity=".09" stroke="#bdded2" stroke-dasharray="3 5" stroke-opacity=".4"/><path class="scene-guide" d="M97 125 153 93 222 125M153 93l23-18m-23 18 5-12m-5 12 13-2"/><${Athlete} x=${92} y=${128} pose="kick"/><${Athlete} x=${154} y=${92} pose="run" travel="travel-support" kit="gold"/><${Athlete} x=${222} y=${135}/><${Athlete} x=${204} y=${80} kit="blue"/><${Ball} route="tactics"/><${Coach}/>`;
  if(menu==='scrimmage'||menu==='match')return html`<${Goal}/><${Goal} left=${true}/>${[[80,95,'green'],[104,144,'green'],[162,94,'gold'],[196,138,'red'],[243,96,'red'],[257,146,'red']].map(([x,y,kit],i)=>html`<${Athlete} x=${x} y=${y} kit=${kit} pose="run" travel=${i%2?'travel-support':'travel-cover'} delay=${`${-i*.4}s`}/>`)}<${Ball} route="game"/>`;
  if(menu==='camp')return html`<path d="M12 42V24h54v18" fill="#c6af7b"/><path d="m10 24 29-15 29 15" fill="#b17459"/><path d="M173 50v110" stroke="#d9e4c2" stroke-dasharray="5 5" opacity=".6"/><${Athlete} x=${66} y=${118} pose="kick"/><${Athlete} x=${146} y=${89} pose="kick" kit="gold" delay="-1s"/><${Ball} route="camp"/>${[198,228,258].map(x=>html`<${Cone} x=${x} y=${135}/>`)}<${Athlete} x=${197} y=${121} pose="run" travel="travel-steps"/><${Athlete} x=${259} y=${93} pose="jump" kit="gold"/><${Coach}/>`;
  // パス回し。閉じたコースを一周し、ボールが途中で飛び戻らない。
  return html`<path class="scene-guide" d="M77 128 159 76 242 130Z"/>${[[70,126,'green'],[158,74,'gold'],[242,130,'green']].map(([x,y,kit],i)=>html`<${Athlete} x=${x} y=${y} kit=${kit} pose="pass" delay=${`${[0,-4,-2][i]}s`}/>`)}<${Ball} route="pass"/>${[[63,141],[159,91],[251,144]].map(([x,y])=>html`<${Cone} x=${x} y=${y}/>`)}<${Coach}/>`;
}
export function TrainingScene({menu,animated=false,intensity='normal',label,players,kit,cover=false}) {
  return html`<svg class=${`training-picture training-scene ${animated?'animated':''} menu-${menu} intensity-${intensity}`} viewBox="0 0 320 180" preserveAspectRatio=${cover?'xMidYMid slice':undefined} role="img" aria-label=${label} focusable="false" style=${{'--pace':intensity==='hard'?.8:intensity==='light'?1.4:1}}>
    <title>${label}</title><${SceneTeam.Provider} value=${players?.length&&kit?{players,kit}:null}><${Ground} rest=${menu==='rest'} track=${menu==='running'}/><${Drill} menu=${menu}/><//>
  </svg>`;
}
