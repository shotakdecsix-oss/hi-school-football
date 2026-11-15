import {html} from './vendor/preact-htm.js';
export function faceFeatures(seed) {
  const part=n=>{let x=(seed^Math.imul(n+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x85ebca6b);return (x^(x>>>13))>>>0;};
  return {shape:part(0)%5,hair:part(1)%9,eyes:part(2)%5,brow:part(3)%4,nose:part(4)%4,mouth:part(5)%4,skin:part(6)%5,spacing:part(7)%3,mark:part(8)%7};
}
const hairPaths=[
'M6 25 3 15 10 16 7 7 17 10 23 2 29 10 38 5 38 14 46 15 42 27 35 18 27 23 19 16 12 25Z',
'M5 27Q2 4 24 3Q46 4 43 29L36 19 29 32 27 18 18 28 17 16 10 25Z',
'M6 20Q7 4 24 4Q41 4 42 20L37 17Q24 11 11 18Z',
'M5 27Q1 5 22 3L24 7Q18 10 13 24ZM25 7 26 3Q47 3 43 28L35 21Z',
'M4 27Q2 4 25 3Q43 2 43 25L37 17 18 12 11 22 36 9 15 9Z',
'M5 24 7 9 13 6 36 6 42 12 43 26 35 20 35 12 13 12 13 22Z',
'M5 28Q0 23 4 17Q0 10 9 8Q9 1 17 5Q24-2 29 5Q39-1 41 10Q49 13 43 23L39 28 34 15 28 19 20 13 13 23Z',
'M5 27 7 16 5 12 14 13 12 6 21 9 25 0 31 10 40 6 39 15 46 15 41 29 34 16 23 19 15 17Z',
'M4 47Q1 25 5 11Q12 1 24 3Q43 0 44 21L46 47 37 45 38 21 30 13 23 22 15 14 10 30 11 48Z'];
export function Portrait({player,size=52}) {
  const f=faceFeatures(player.face.seed),width=[17,20,15,19,17][f.shape],chin=[48,44,51,48,46][f.shape],left=24-width,right=24+width;
  const skin=['#e9bd99','#c98f66','#edd0ae','#a97050','#d8a17b'][f.skin],space=[7,9,6][f.spacing],ey=27+(f.shape===2?2:0),eyeHeight=[3.5,1.5,2.7,4,2][f.eyes];
  const jaw=f.shape===3?`L${right-1} 40 ${right-7} 47Q24 ${chin+3} ${left+7} 47L${left+1} 40`:`Q${right} 44 24 ${chin}Q${left} 44 ${left} 30`;
  const smile=Math.sign(player.play.cond.form);
  return html`<svg class="face" viewBox="0 0 48 55" width=${size} height=${size} role="img" aria-label=${`${player.name.join(' ')}の顔`}>
    <path d="M4 55q2-11 15-12v-6h10v6q13 1 15 12" fill="#3e7960" stroke="#182b24" stroke-width="1.3"/>
    ${[left,right].map(x=>html`<ellipse cx=${x} cy="30" rx=${f.mark===0?4:3} ry="6" fill=${skin} stroke="#27352d" stroke-width="1.2"/>`)}
    <path d=${`M${left} 20Q${left} 5 24 5Q${right} 5 ${right} 22L${right} 30${jaw}Z`} fill=${skin} stroke="#182b24" stroke-width="1.5"/>
    <path d=${`M${right-3} 21Q${right} 41 24 ${chin-1}L29 39 32 23Z`} fill="#704228" opacity=".15"/>
    <path d=${hairPaths[f.hair]} fill="#1b211e" stroke="#111d18" stroke-width=".8"/>
    ${[-1,1].map(side=>{const x=24+side*space,tilt=f.eyes===2?side*1.8:f.eyes===4?-side*1.5:0;return html`<g transform=${`rotate(${tilt*5} ${x} ${ey})`}><path d=${`M${x-4.2} ${ey}Q${x} ${ey-eyeHeight} ${x+4.2} ${ey}Q${x} ${ey+eyeHeight} ${x-4.2} ${ey}Z`} fill="#fff7e9" stroke="#1e2b24" stroke-width="1.1"/><ellipse cx=${x} cy=${ey} rx=${f.eyes===3?1.7:1.3} ry=${Math.min(eyeHeight,2)} fill="#17261e"/><path d=${`M${x-4} ${ey-5}q4 ${f.brow-2} 8 ${f.brow===3?2:-1}`} fill="none" stroke="#1b211e" stroke-width=${f.brow===0?2.8:1.8}/></g>`;})}
    <path d=${['M24 29l-3 8h5','M24 31v4l3 2h-6','M24 29q-4 7 1 8l3-1','m24 31-1 5h2'][f.nose]} fill="none" stroke="#8d5a42" stroke-width="1.2"/>
    <path d=${`M${18-f.mouth} 41q${6+f.mouth} ${smile*3+(f.mouth===2?1:0)} ${12+f.mouth*2} 0`} fill="none" stroke="#633f31" stroke-width=${f.mouth===3?2:1.2}/>
    ${f.mark===1?html`<g fill="#a57250">${[12,15,34,37].map((x,i)=>html`<circle cx=${x} cy=${34+i%2} r=".8"/>`)}</g>`:f.mark===2?html`<path d="m35 34 5 3 M34 36l5 3" stroke="#f4dbc0" stroke-width="1.5"/>`:f.mark===3?html`<path d="M6 20q18-7 36 0" stroke="#e5e8d2" stroke-width="3" fill="none"/>`:null}
  </svg>`;
}
