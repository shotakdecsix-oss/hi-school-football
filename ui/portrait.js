import {html} from './vendor/preact-htm.js';
import {faceFeatures,hairPaths,hairBase,hairColor,FACE_SKIN,FACE_HAIR} from '../data/faceparts.js';
export {faceFeatures};
// 調子（-3〜3）を表情の5段（-2〜2）に。段の分け方は調子の矢印と同じ。卒業生は止まった調子なので強い表情にしない
export function moodOf(player) {
  const n=player.play.cond.form;
  return player.status!=='graduate'&&Math.abs(n)>=2?Math.sign(n)*2:Math.sign(n);
}
export function Portrait({player,size=52}) {
  const f=faceFeatures(player.face.seed),smile=moodOf(player);
  return html`<svg class="face" viewBox="0 0 48 55" width=${size} height=${size} role="img" aria-label=${`${player.name.join(' ')}の顔`}>
    <path d="M4 55q2-11 15-12v-6h10v6q13 1 15 12" fill="#3e7960" stroke="#182b24" stroke-width="1.3"/>
    <${Face} features=${f} smile=${smile} hair=${hairColor(f)}/>
  </svg>`;
}
export function Face({features:f,smile,hair=FACE_HAIR}) {
  const width=[17,20,15,19,17][f.shape],chin=[48,44,51,48,46][f.shape],left=24-width,right=24+width;
  const skin=FACE_SKIN[f.skin],space=[7,9,6][f.spacing],ey=27+(f.shape===2?2:0),eyeHeight=[3.5,1.5,2.7,4,2][f.eyes];
  const jaw=f.shape===3?`L${right-1} 40 ${right-7} 47Q24 ${chin+3} ${left+7} 47L${left+1} 40`:`Q${right} 44 24 ${chin}Q${left} 44 ${left} 30`;
  return html`<g>
    ${[left,right].map(x=>html`<ellipse cx=${x} cy="30" rx=${f.mark===0?4:3} ry="6" fill=${skin} stroke="#27352d" stroke-width="1.2"/>`)}
    <path d=${`M${left} 20Q${left} 5 24 5Q${right} 5 ${right} 22L${right} 30${jaw}Z`} fill=${skin} stroke="#182b24" stroke-width="1.5"/>
    <path d=${`M${right-3} 21Q${right} 41 24 ${chin-1}L29 39 32 23Z`} fill="#704228" opacity=".15"/>
    <path d=${hairBase(f.shape)} fill=${hair} stroke="#111d18" stroke-width=".8"/>
    <path d=${hairPaths[f.hair]} fill=${hair} stroke="#111d18" stroke-width=".8"/>
    ${[-1,1].map(side=>{const x=24+side*space,tilt=f.eyes===2?side*1.8:f.eyes===4?-side*1.5:0;const brow=smile<0?`rotate(${-side*smile*10} ${x} ${ey-5})`:smile>1?'translate(0 -1.2)':null;return html`<g transform=${`rotate(${tilt*5} ${x} ${ey})`}><path d=${`M${x-4.2} ${ey}Q${x} ${ey-eyeHeight} ${x+4.2} ${ey}Q${x} ${ey+eyeHeight} ${x-4.2} ${ey}Z`} fill="#fff7e9" stroke="#1e2b24" stroke-width="1.1"/><ellipse cx=${x} cy=${ey} rx=${f.eyes===3?1.7:1.3} ry=${Math.min(eyeHeight,2)} fill="#17261e"/><path d=${`M${x-4} ${ey-5}q4 ${f.brow-2} 8 ${f.brow===3?2:-1}`} transform=${brow} fill="none" stroke="#1b211e" stroke-width=${f.brow===0?2.8:1.8}/></g>`;})}
    <path d=${['M24 29l-3 8h5','M24 31v4l3 2h-6','M24 29q-4 7 1 8l3-1','m24 31-1 5h2'][f.nose]} fill="none" stroke="#8d5a42" stroke-width="1.2"/>
    ${smile>1?html`<path d=${`M${18-f.mouth} 39.5q${6+f.mouth} 10 ${12+f.mouth*2} 0Z`} fill="#7a2e2e" stroke="#633f31" stroke-width="1.2" stroke-linejoin="round"/>`:
      html`<path d=${`M${18-f.mouth} 41q${6+f.mouth} ${smile*3+(f.mouth===2?1:0)} ${12+f.mouth*2} 0`} fill="none" stroke="#633f31" stroke-width=${f.mouth===3?2:1.2}/>`}
    ${smile<-1?html`<path d="M38 20q-4 6 0 7q4-1 0-7Z" fill="#a9d8ff" stroke="#3a6f99" stroke-width=".8"/>`:null}
    ${f.mark===1?html`<g fill="#a57250">${[12,15,34,37].map((x,i)=>html`<circle cx=${x} cy=${34+i%2} r=".8"/>`)}</g>`:f.mark===2?html`<path d="m35 34 5 3 M34 36l5 3" stroke="#f4dbc0" stroke-width="1.5"/>`:f.mark===3?html`<path d="M6 20q18-7 36 0" stroke="#e5e8d2" stroke-width="3" fill="none"/>`:null}
  </g>`;
}
