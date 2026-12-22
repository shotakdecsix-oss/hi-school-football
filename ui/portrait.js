import {html} from './vendor/preact-htm.js';
import {useId} from './vendor/hooks.module.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {
  faceFeatures,hairPaths,hairBase,hairColor,FACE_HAIR,FACE_SKIN,HEAD_W,HEAD_CHIN,headPath,
  shavedBase,shavedSides,BEARD_PATHS,EXTRA_BROWS,browColor,
} from '../data/faceparts.js';
export {faceFeatures};
// 調子（-3〜3）を表情の5段（-2〜2）に。段の分け方は調子の矢印と同じ。卒業生は止まった調子なので強い表情にしない
export function moodOf(player) {
  const n=player.play.cond.form;
  return player.status!=='graduate'&&Math.abs(n)>=2?Math.sign(n)*2:Math.sign(n);
}
export function Portrait({player,size=52,faceParts}) {
  const f=faceFeatures(player.face.seed,faceParts??japanWcFaceParts(player.id)),smile=moodOf(player);
  return html`<svg class="face" viewBox="0 0 48 55" width=${size} height=${size} role="img" aria-label=${`${player.name.join(' ')}の顔`}>
    <path d="M4 55q2-11 15-12v-6h10v6q13 1 15 12" fill="#3e7960" stroke="#182b24" stroke-width="1.3"/>
    <${Face} features=${f} smile=${smile} hair=${hairColor(f)}/>
  </svg>`;
}
function Beard({f,outline,width,chin,hair}) {
  const id=`portrait-beard-${useId()}`;
  return html`<g>
    <clipPath id=${id}><path d=${outline}/></clipPath>
    <g clip-path=${`url(#${id})`}>
      <path d=${BEARD_PATHS[f.beard]} transform=${`translate(24 ${chin-48}) scale(${width/17} 1) translate(-24 0)`} fill=${f.beard===1?'#000':hair} opacity=${f.beard===1?.28:1}/>
    </g>
  </g>`;
}
// part: 'base'＝目・眉・鼻・口を除く頭、'features'＝その目・眉・鼻・口だけ（引退の日の表情の差し替え用）。指定なしは全部。
export function Face({features:f,smile,hair=f.tone>=10?hairColor(f):FACE_HAIR,part}) {
  const width=HEAD_W[f.shape],chin=HEAD_CHIN[f.shape],left=24-width,right=24+width,outline=headPath(f.shape);
  const skin=FACE_SKIN[f.skin],space=[7,9,6][f.spacing],ey=27+(f.shape===2?2:0),eyeHeight=[3.5,1.5,2.7,4,2][f.eyes];
  const bald=f.hair===15,shaved=shavedSides(f.hair);
  const base=part==='features'?null:html`
    ${[left,right].map(x=>html`<ellipse cx=${x} cy="30" rx=${f.mark===0?4:3} ry="6" fill=${skin} stroke="#27352d" stroke-width="1.2"/>`)}
    <path d=${outline} fill=${skin} stroke="#182b24" stroke-width="1.5"/>
    <path d=${`M${right-3} 21Q${right} 41 24 ${chin-1}L29 39 32 23Z`} fill="#704228" opacity=".15"/>
    ${f.beard?html`<${Beard} f=${f} outline=${outline} width=${width} chin=${chin} hair=${hair}/>`:null}
    ${bald?html`<path d=${hairPaths[f.hair]} fill="#fff" opacity=".45"/>`:html`
      <path d=${shaved?shavedBase(f.shape):hairBase(f.shape)} fill=${hair} stroke="#111d18" stroke-width=".8" opacity=${shaved?.55:null}/>
      <path d=${hairPaths[f.hair]} fill=${hair} stroke="#111d18" stroke-width=".8"/>`}
    ${f.hair===13?html`<path d="M14 9Q21 4 31 6M17 10Q24 6 34 9" fill="none" stroke="#cbb79a" stroke-width=".5" opacity=".7"/>`:null}
  `,features=part==='base'?null:html`
    ${[-1,1].map(side=>{
      const x=24+side*space,tilt=f.eyes===2?side*1.8:f.eyes===4?-side*1.5:0;
      const brow=smile<0?`rotate(${-side*smile*10} ${x} ${ey-5})`:smile>1?'translate(0 -1.2)':null;
      return html`<g transform=${`rotate(${tilt*5} ${x} ${ey})`}>
        <path d=${`M${x-4.2} ${ey}Q${x} ${ey-eyeHeight} ${x+4.2} ${ey}Q${x} ${ey+eyeHeight} ${x-4.2} ${ey}Z`} fill="#fff7e9" stroke="#1e2b24" stroke-width="1.1"/>
        <ellipse cx=${x} cy=${ey} rx=${f.eyes===3?1.7:1.3} ry=${Math.min(eyeHeight,2)} fill="#17261e"/>
        ${f.brow>=4?html`<g transform=${brow}><path d=${EXTRA_BROWS[f.brow-4]} transform=${`translate(${x} ${ey-27}) scale(${-side} 1) translate(-17 0)`} fill=${browColor(f)}/></g>`:
          html`<path d=${`M${x-4} ${ey-5}q4 ${f.brow-2} 8 ${f.brow===3?2:-1}`} transform=${brow} fill="none" stroke=${browColor(f)} stroke-width=${f.brow===0?2.8:1.8}/>`}
      </g>`;
    })}
    <path d=${['M24 29l-3 8h5','M24 31v4l3 2h-6','M24 29q-4 7 1 8l3-1','m24 31-1 5h2'][f.nose]} fill="none" stroke="#8d5a42" stroke-width="1.2"/>
    ${smile>1?html`<path d=${`M${18-f.mouth} 39.5q${6+f.mouth} 10 ${12+f.mouth*2} 0Z`} fill="#7a2e2e" stroke="#633f31" stroke-width="1.2" stroke-linejoin="round"/>`:
      html`<path d=${`M${18-f.mouth} 41q${6+f.mouth} ${smile*3+(f.mouth===2?1:0)} ${12+f.mouth*2} 0`} fill="none" stroke="#633f31" stroke-width=${f.mouth===3?2:1.2}/>`}
  `;
  return html`<g>
    ${base}
    ${features}
    ${smile<-1?html`<path d="M38 20q-4 6 0 7q4-1 0-7Z" fill="#a9d8ff" stroke="#3a6f99" stroke-width=".8"/>`:null}
    ${f.mark===1?html`<g fill="#a57250">${[12,15,34,37].map((x,i)=>html`<circle cx=${x} cy=${34+i%2} r=".8"/>`)}</g>`:f.mark===2?html`<path d="m35 34 5 3 M34 36l5 3" stroke="#f4dbc0" stroke-width="1.5"/>`:f.mark===3?html`<path d="M6 20q18-7 36 0" stroke="#e5e8d2" stroke-width="3" fill="none"/>`:null}
  </g>`;
}
