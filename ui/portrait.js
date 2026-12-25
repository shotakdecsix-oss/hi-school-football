import {html} from './vendor/preact-htm.js';
import {useRef} from './vendor/hooks.module.js';
import {onAccent} from './onAccent.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {faceFeatures,hairColor,FACE_HAIR,BEARD_PATHS} from '../data/faceparts.js';
import {SHAPE_SPEC,SKIN_PAL,eyeY,headOutline,hairGeometry,hairPalette} from '../data/faceart2d.js';
export {faceFeatures};
// 調子（-3〜3）を表情の5段（-2〜2）に。段の分け方は調子の矢印と同じ。卒業生は止まった調子なので強い表情にしない
export function moodOf(player) {
  const n=player.play.cond.form;
  return player.status!=='graduate'&&Math.abs(n)>=2?Math.sign(n)*2:Math.sign(n);
}
// この大きさ以下は線と影を減らした簡易描画
export const SIMPLE_MAX=30;
const KIT={main:'#3e7960',dark:'#244b3b',deep:'#173227',hi:'#5ea184',trim:'#dfece4',accent:'#1b3529'};
const num=n=>Math.round(n*100)/100;
// 首から下の服。kit（{ shirt, pat?, sub? }）があればそのユニフォーム、無ければ従来の緑
const mix=(h,to,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*(1-k)+to*k).toString(16).padStart(2,'0')).join('');
function clothes(kit) {
  if(!/^#[0-9a-f]{6}$/i.test(kit?.shirt??''))return KIT;
  const s=kit.shirt,light=onAccent(s)!=='#FFFFFF';
  return {main:s,dark:mix(s,0,.3),deep:mix(s,0,.62),hi:mix(s,255,.18),trim:light?mix(s,0,.35):'#f4f4f0',pat:kit.pat,sub:kit.sub};
}
function Pattern({pat,sub}) {
  return pat==='h'?[44,50,56].map(y=>html`<rect x="-4" y=${y} width="56" height="3" fill=${sub}/>`)
    :pat==='v'?[5,14,23,32,41].map(x=>html`<rect x=${x} y="38" width="4" height="20" fill=${sub}/>`):html`<rect x="24" y="38" width="28" height="20" fill=${sub}/>`;
}
// SVG の id。別々の root に描いても重ならないよう、useId ではなく通し番号
let serial=0;
function useUid() { const ref=useRef(null);ref.current??=`face${++serial}`;return ref.current; }
const stops=list=>list.map(([offset,color,opacity])=>html`<stop offset=${offset} stop-color=${color} stop-opacity=${opacity}/>`);

export function Portrait({player,size=52,faceParts,kit,mood}) {
  const f=faceFeatures(player.face.seed,faceParts??japanWcFaceParts(player.id)),smile=mood??moodOf(player),hair=hairColor(f);
  const uid=useUid(),simple=size<=SIMPLE_MAX,skin=SKIN_PAL[f.skin],chin=SHAPE_SPEC[f.shape].chin;
  const neck=f.shape===2?4.8:f.shape===1?6:5.4,wear=clothes(kit);
  const torso=`M-2 57C1 45.2 11.2 41.4 ${num(24-neck-.6)} 40.4L${num(24+neck+.6)} 40.4C36.8 41.4 47 45.2 50 57Z`;
  return html`<svg class="face" viewBox="-4 -4 56 60" width=${size} height=${size} role="img" aria-label=${`${player.name.join(' ')}の顔`}>
    ${simple?null:html`<defs>
      <linearGradient id=${`${uid}k`} x1=".2" y1="0" x2=".8" y2="1">${stops([['0%',wear.hi],['45%',wear.main],['100%',wear.dark]])}</linearGradient>
      <linearGradient id=${`${uid}n`} x1="0" y1="0" x2="0" y2="1">${stops([['0%',skin.deep],['45%',skin.sh],['100%',skin.mid]])}</linearGradient>
    </defs>`}
    <${HairBack} f=${f} hair=${hair} simple=${simple}/>
    <path d=${torso} fill=${simple?wear.main:`url(#${uid}k)`} stroke=${wear.deep} stroke-width="1.35"/>
    ${wear.pat&&wear.sub?html`<clipPath id=${`${uid}c`}><path d=${torso}/></clipPath><g clip-path=${`url(#${uid}c)`}><${Pattern} pat=${wear.pat} sub=${wear.sub}/></g>`:null}
    ${simple?null:html`<path d="M12.8 41.5Q9.2 48 7 56M35.2 41.5Q38.8 48 41 56" fill="none" stroke=${wear.deep} stroke-width=".9" opacity=".65"/>`}
    <path d=${`M${num(24-neck)} ${num(chin-5.5)}V42.4L24 47.8 ${num(24+neck)} 42.4V${num(chin-5.5)}Z`} fill=${simple?skin.mid:`url(#${uid}n)`} stroke=${skin.line} stroke-width="1.15"/>
    <path d=${`M${num(24-neck)} ${num(chin-4)}Q24 ${num(chin+2.8)} ${num(24+neck)} ${num(chin-4)}V${num(chin-.2)}Q24 ${num(chin+5.2)} ${num(24-neck)} ${num(chin-.2)}Z`} fill=${skin.deep} opacity=".55"/>
    <path d=${`M${num(24-neck-1.2)} 40.2L24 49.4 ${num(24+neck+1.2)} 40.2`} fill="none" stroke=${wear.trim} stroke-width="1.85" stroke-linejoin="round"/>
    <${Face} features=${f} smile=${smile} hair=${hair} simple=${simple} back=${false}/>
  </svg>`;
}
// 後ろ髪。首や服より奥に描くもの
function HairBack({f,hair,simple}) {
  const g=hairGeometry(f.hair,f.shape),p=hairPalette(hair);
  return g.back?html`<path d=${g.back} fill=${p.deep} stroke=${p.line} stroke-width=${simple?.5:.85}/>`:null;
}
// part: 'base'＝目・眉・鼻・口を除く頭、'features'＝その目・眉・鼻・口だけ（引退の日の表情の差し替え用）。指定なしは全部。
// back: 後ろ髪もここで描く。首・服の上に重ねるので、あご下の真ん中は切り抜く。自分で服より奥に描くときは false。
export function Face({features:f,smile,hair=f.tone>=10?hairColor(f):FACE_HAIR,part,simple=false,back=true,clean=false}) {
  const uid=useUid(),{w,chin}=SHAPE_SPEC[f.shape],ey=eyeY(f.shape);
  const skin=SKIN_PAL[f.skin],pal=hairPalette(hair);
  const base=part!=='features',features=part!=='base';
  return html`<g>
    ${base&&back?html`<clipPath id=${`${uid}b`}><path d=${`M-12-12H60V${num(chin-6)}H-12ZM-12 ${num(chin-6)}H13V62H-12ZM35 ${num(chin-6)}H60V62H35Z`}/></clipPath>
      <g clip-path=${`url(#${uid}b)`}><${HairBack} f=${f} hair=${hair} simple=${simple}/></g>`:null}
    ${base?html`<${Head} f=${f} smile=${smile} skin=${skin} pal=${pal} uid=${uid} simple=${simple} clean=${clean}/>`:null}
    ${features?html`<${Mouth} f=${f} smile=${smile} skin=${skin} chin=${chin} ey=${ey} simple=${simple}/>
      <${Nose} f=${f} skin=${skin} ey=${ey} simple=${simple}/>
      <${Eyes} f=${f} smile=${smile} skin=${skin} pal=${pal} ey=${ey} uid=${uid} simple=${simple}/>`:null}
    ${base?html`<${HairFront} f=${f} pal=${pal} uid=${uid} simple=${simple} clean=${clean}/>`:null}
    ${features?html`<${Brows} f=${f} smile=${smile} pal=${pal} ey=${ey}/>`:null}
    ${base&&f.mark===3?html`<${Headband} w=${w} simple=${simple}/>`:null}
    ${base&&smile<=-2?html`<g transform=${`translate(${num(24+w-.8)} 19.5)`}>
      <path d="M0 0C-3.2 4.4-2.8 7.8 0 8.2C2.8 7.8 3.2 4.4 0 0Z" fill="#9ed4ff" stroke="#2e6596" stroke-width=".75"/>
      ${simple?null:html`<path d="M-.8 2.4C-1.6 4.2-1.4 5.8-.6 6.4" fill="none" stroke="#fff" stroke-width=".75" stroke-linecap="round"/>`}
    </g>`:null}
  </g>`;
}
// 耳・輪郭・顔の陰影・ひげ・そばかす・テープ
function Head({f,smile,skin,pal,uid,simple,clean}) {
  const {w,chin,earY}=SHAPE_SPEC[f.shape],l=24-w,r=24+w,ey=eyeY(f.shape),outline=headOutline(f.shape),g=hairGeometry(f.hair,f.shape);
  const big=f.mark===0,rx=big?4.3:2.95,ry=big?6.2:5.4,beard=BEARD_PATHS[f.beard];
  return html`<g>
    ${simple?null:html`<defs>
      <radialGradient id=${`${uid}s`} cx=".44" cy=".34" r=".68">${stops([['0%',skin.hi],['42%',skin.base],['85%',skin.mid],['100%',skin.sh]])}</radialGradient>
      <radialGradient id=${`${uid}c`}>${stops([['0%',skin.blush,smile===2?.42:.22],['100%',skin.blush,0]])}</radialGradient>
    </defs>`}
    ${[-1,1].map(side=>{
      const x=24+side*(w+(big?.8:.15));
      return html`<g transform=${`rotate(${side*(big?11:7)} ${num(x)} ${earY})`}>
        <ellipse cx=${num(x)} cy=${earY} rx=${rx} ry=${ry} fill=${side>0?skin.mid:skin.base} stroke=${skin.line} stroke-width="1.15"/>
        ${simple?null:html`<path d=${`M${num(x-side*.6)} ${num(earY-ry*.52)}Q${num(x+side*rx*.58)} ${earY} ${num(x-side*.4)} ${num(earY+ry*.55)}`} fill="none" stroke=${skin.deep} stroke-width=".75" opacity=".65"/>`}
      </g>`;
    })}
    <path d=${outline} fill=${simple?skin.base:`url(#${uid}s)`}/>
    <clipPath id=${`${uid}h`}><path d=${outline}/></clipPath>
    <g clip-path=${`url(#${uid}h)`}>
      <path d=${`M${num(r-2.4)} 15C${num(r+.5)} 30 ${num(r-2.2)} 41.5 24 ${num(chin+1)}L22 ${num(chin-1.2)}C${num(r-7.5)} 38.5 ${num(r-5.8)} 29 ${num(r-5.2)} 15Z`} fill=${skin.sh} opacity=".38"/>
      ${simple?null:html`${[-1,1].map(side=>html`<ellipse cx=${num(24+side*w*.44)} cy=${num(ey+6.5)} rx="4.2" ry="2.7" fill=${`url(#${uid}c)`}/>`)}
        ${clean?null:html`<path d=${`M${num(l+.9)} 20.5C${num(l+.8)} 31 ${num(l+3)} 40 19 ${num(chin-1.2)}`} fill="none" stroke="#c8f7e4" stroke-width="1.35" opacity=".46" stroke-linecap="round"/>`}`}
      ${g.shaved?html`<path d=${g.shaved} fill=${pal.shaved} opacity=".62"/><path d=${g.shaved} fill=${pal.dark} opacity=".2"/>`:null}
      ${smile===-2?html`<path d=${`M${num(l-1)} 4H${num(r+1)}V25Q24 28 ${num(l-1)} 25Z`} fill="#1d2f45" opacity=".22"/>`:null}
      ${beard?html`<path d=${beard} transform=${`translate(24 ${num(chin-48)}) scale(${num(w/17)} 1) translate(-24 0)`} fill=${f.beard===1?'#1a201e':pal.dark} opacity=${f.beard===1?.26:.96}/>`:null}
      ${f.mark===1?html`<g fill=${skin.deep} opacity=".58">${[[.62,6.4,.78],[.47,7.2,.68],[.56,8.3,.58]].flatMap(([k,dy,rad])=>[-1,1].map(side=>html`<circle cx=${num(24+side*w*k)} cy=${num(ey+dy)} r=${rad}/>`))}</g>`:null}
      ${f.mark===2?html`<g transform=${`translate(${num(24+w*.48)} ${num(ey+6.2)}) rotate(27)`}>${[-2.5,.7].map(y=>html`<rect x="-3.6" y=${y} width="7.8" height="2.1" rx=".5" fill="#f3e5cf" stroke="#8a6c52" stroke-width=".45"/>`)}</g>`:null}
      ${!simple&&g.bangShadow?html`<path d=${g.bangShadow} fill=${skin.deep} opacity=".34"/>`:null}
    </g>
    <path d=${outline} fill="none" stroke=${skin.line} stroke-width=${simple?1.2:1.05} stroke-linejoin="round"/>
  </g>`;
}
function Eyes({f,smile,skin,pal,ey,uid,simple}) {
  const space=[7.6,9.1,6.4][f.spacing],half=f.spacing===2?3.55:4.05;
  const open=smile===-2?-.35:smile===-1?-.42:smile===2?.35:smile===1?.1:0;
  const eh=Math.max(1.15,[3.05,1.55,2.65,3.65,2.1][f.eyes]+open),lift=smile===2?-.35:0;
  const irx=(f.eyes===3?2.15:f.eyes===1?1.5:1.75)*(smile===-2?.86:1),iry=Math.min(eh*.98,f.eyes===3?2.65:2.15)*(smile===-2?.9:1);
  const py=smile===-1?.25:0,top=ey-eh+lift,bottom=ey+(smile===2?eh*.62:eh*.85)+lift;
  return html`<g>
    ${simple?null:html`<defs><linearGradient id=${`${uid}i`} x1="0" y1="0" x2="0" y2="1">${stops([['0%','#0f1513'],['52%','#182420'],['100%',pal.brow==='#7f6934'?'#6c5a32':'#4a6b60']])}</linearGradient></defs>`}
    ${[-1,1].map(side=>{
      const x=24+side*space,inner=x-side*half,outer=x+side*half,drop=f.eyes===2?.35:f.eyes===4?-.35:0,tilt=f.eyes===2?side*8.5:f.eyes===4?-side*8:0;
      const white=`M${num(inner)} ${num(ey+.25)}Q${num(x+side*.2)} ${num(top-.55)} ${num(outer)} ${num(ey+drop)}Q${num(x)} ${num(bottom+.35)} ${num(inner)} ${num(ey+.25)}Z`;
      const lash=`M${num(inner-side*.15)} ${num(ey+.4)}Q${num(x+side*.2)} ${num(top-1.47)} ${num(outer+side*.55)} ${num(ey+drop-.18)}L${num(outer-side*.1)} ${num(ey+drop+.35)}Q${num(x+side*.15)} ${num(top-.15)} ${num(inner)} ${num(ey+.45)}Z`;
      const clip=`${uid}e${side>0?'r':'l'}`;
      return html`<g transform=${`rotate(${tilt} ${num(x)} ${num(ey)})`}>
        <path d=${white} fill="#faf7f1"/>
        <clipPath id=${clip}><path d=${white}/></clipPath>
        <g clip-path=${`url(#${clip})`}>
          <ellipse cx=${num(x)} cy=${num(ey-.15+py)} rx=${num(irx)} ry=${num(iry)} fill=${simple?'#182420':`url(#${uid}i)`}/>
          ${simple?null:html`<circle cx=${num(x)} cy=${num(ey-.05+py)} r=${num(irx*.45)} fill="#070a09"/>
            <circle cx=${num(x-.65)} cy=${num(ey-iry*.38+py)} r=${smile===2?.92:smile===-2?.55:.72} fill="#fff"/>
            <circle cx=${num(x+.68)} cy=${num(ey+iry*.35+py)} r=".34" fill="#d8fff0" opacity=".85"/>
            <path d=${`M${num(inner-side)} ${num(top-1.5)}H${num(outer+side)}V${num(top+1.05)}Q${num(x)} ${num(top+.3)} ${num(inner-side)} ${num(top+1.1)}Z`} fill="#182228" opacity=".24"/>`}
        </g>
        <path d=${lash} fill=${skin.line}/>
        ${simple?null:html`
          ${f.eyes!==1?html`<path d=${`M${num(x-side*2.2)} ${num(top-1.05)}Q${num(x)} ${num(top-1.7)} ${num(outer-side*.3)} ${num(top-.8)}`} fill="none" stroke=${skin.line} stroke-width=".45" opacity=".5"/>`:null}
          <path d=${`M${num(x+side*.4)} ${num(bottom+.18)}Q${num(x+side*2.2)} ${num(bottom-.08)} ${num(outer-side*.35)} ${num(ey+drop+.8)}`} fill="none" stroke=${skin.line} stroke-width=".52" stroke-linecap="round" opacity=${smile===2?.82:.58}/>
          ${smile<=-2?html`<path d=${`M${num(x-side*2.2)} ${num(bottom+.9)}Q${num(x)} ${num(bottom+1.45)} ${num(x+side*2.4)} ${num(bottom+.85)}`} fill="none" stroke=${skin.deep} stroke-width=".5" opacity=".65"/>`:null}`}
      </g>`;
    })}
  </g>`;
}
function Brows({f,smile,pal,ey}) {
  const space=[7.6,9.1,6.4][f.spacing];
  const shift=smile===2?-1.1:smile===1?-.45:smile===-1?.45:smile===-2?.25:0;
  return html`<g>${[-1,1].map(side=>{
    const x=24+side*space,by=ey-(f.eyes===3?6.2:5.4)+shift;
    const rot=(smile===-2?-side*16:smile===-1?-side*9:smile===1?side*3.5:smile===2?side*5:0)+(f.eyes===4?side*5.5:f.eyes===2?-side*3.5:0);
    const i=x-side*4.25,o=x+side*4.75,p=(px,dy)=>`${num(px)} ${num(by+dy)}`;
    const d=[
      `M${p(i,-.85)}L${p(x+side*1.4,-1.5)} ${p(o,-.35)} ${p(x+side*1.4,.3)} ${p(i,1.15)}Z`, // 太眉
      `M${p(i,-.45)}L${p(o,-.7)} ${p(o-side*.2,.25)} ${p(i,.8)}Z`, // ストレート
      `M${p(i,-.2)}Q${p(x+side,-1.45)} ${p(o,-.25)}Q${p(x+side,-.3)} ${p(i,.9)}Z`, // アーチ
      `M${p(i,-1.1)}Q${p(x,-.55)} ${p(o,.85)}L${p(o-side*.25,1.45)}Q${p(x,.35)} ${p(i,.2)}Z`, // 下がり
      `M${p(i,-.1)}Q${p(x+side*.6,-1.35)} ${p(o+side*.2,-.5)}Q${p(x+side*.6,-.55)} ${p(i,.58)}Z`, // 細
      `M${p(i,-1.25)}L${p(o+side*.1,-1.5)} ${p(o,.65)} ${p(i-side*.15,1.15)}Z`, // 極太
    ][f.brow];
    return html`<path d=${d} transform=${`rotate(${rot} ${num(x)} ${num(by)})`} fill=${pal.brow} opacity=".94"/>`;
  })}</g>`;
}
function Nose({f,skin,ey,simple}) {
  const top=ey+1.2,tip=ey+8.6,at=dy=>num(tip+dy);
  const line=(d,width)=>html`<path d=${d} fill="none" stroke=${skin.line} stroke-width=${width} stroke-linecap="round" stroke-linejoin="round"/>`;
  const [shade,opacity,d,width]=[
    [`M23.8 ${num(top)}L21.8 ${at(-.3)} 25.6 ${at(.1)}Z`,.48,`M23.6 ${num(top+1)}L21.7 ${at(-.3)} 25 ${at(.1)}`,.75],
    [`M24.2 ${num(top+1.2)}L26.5 ${at(-.2)} 21.5 ${at(.4)}Z`,.42,`M24.2 ${num(top+1.8)}L24.8 ${at(-1.4)}Q27.2 ${at(-.5)} 26.2 ${at(.6)}M21.4 ${at(.2)}Q24 ${at(1.1)} 25.8 ${at(.6)}`,.85],
    [`M23.8 ${num(top+.4)}Q20.4 ${at(-1.8)} 23.8 ${at(.5)}L26.2 ${at(-.2)}Z`,.4,`M23.6 ${num(top+.8)}Q20.6 ${at(-1.2)} 23.8 ${at(.3)}Q25.8 ${at(.3)} 26.4 ${at(-.8)}`,.82],
    [`M23.7 ${num(top+3.2)}L22.7 ${at(-.4)} 25 ${at(-.1)}Z`,.35,`M23.6 ${num(top+3.4)}L22.8 ${at(-.4)} 24.8 ${at(-.1)}`,.78],
  ][f.nose];
  return html`<g>
    ${simple?null:html`<path d=${shade} fill=${skin.sh} opacity=${opacity}/>`}
    ${line(d,width)}
    ${!simple&&f.nose===1?[22.8,25.2].map(x=>html`<circle cx=${x} cy=${at(.35)} r=".48" fill=${skin.deep} opacity=".72"/>`):null}
  </g>`;
}
function Mouth({f,smile,skin,chin,ey,simple}) {
  const half=4.5+f.mouth*1.15,y=Math.min(chin-5.8,ey+13.6),sw=num((f.mouth===3?1.5:1)*.92),at=dy=>num(y+dy),x=dx=>num(24+dx);
  const line=(d,width=sw)=>html`<path d=${d} fill="none" stroke=${skin.line} stroke-width=${width} stroke-linecap="round"/>`;
  const lip=simple?null:html`<path d=${`M21.7 ${at(smile===2?6.4:2.3)}Q24 ${at(smile===2?7.3:3.2)} 26.3 ${at(smile===2?6.4:2.3)}`} fill="none" stroke=${skin.sh} stroke-width=".9" stroke-linecap="round" opacity=".58"/>`;
  if(smile===2) {
    const m=half+.8;
    return html`<g>
      <path d=${`M${x(-m)} ${at(-1.2)}Q24 ${at(.2)} ${x(m)} ${at(-1.2)}Q24 ${at(8.6)} ${x(-m)} ${at(-1.2)}Z`} fill="#6e242a" stroke=${skin.line} stroke-width=${sw} stroke-linejoin="round"/>
      <path d=${`M${x(.8-m)} ${at(-.6)}Q24 ${at(.5)} ${x(m-.8)} ${at(-.6)}L${x(m-1.4)} ${at(1)}Q24 ${at(1.9)} ${x(1.4-m)} ${at(1)}Z`} fill="#f7f5f0"/>
      ${simple?null:html`<path d=${`M${x(-m*.58)} ${at(3.2)}Q24 ${at(1.9)} ${x(m*.58)} ${at(3.2)}Q24 ${at(6.4)} ${x(-m*.58)} ${at(3.2)}Z`} fill="#d96b6b" opacity=".9"/>`}
      ${lip}
    </g>`;
  }
  const d=smile===1?`M${x(-half)} ${at(-.2)}Q24 ${at(2.8)} ${x(half+.4)} ${at(-.9)}`
    :smile===0?`M${x(-half)} ${at(0)}Q24 ${at(f.mouth===2?.85:.25)} ${x(half)} ${at(-.15)}`
    :smile===-1?`M${x(-half)} ${at(1.1)}Q24 ${at(-1.4)} ${x(half)} ${at(1.1)}`
    :`M${x(-half)} ${at(2.1)}Q24 ${at(-2.6)} ${x(half)} ${at(2.1)}`;
  return html`<g>${line(d,smile===-2?num(sw*1.1):sw)}${lip}</g>`;
}
// 前の髪（スキンヘッドは艶だけ）
function HairFront({f,pal,uid,simple,clean}) {
  const g=hairGeometry(f.hair,f.shape);
  if(g.bald) return html`<g><path d=${g.hi} fill="#fff" opacity=".5"/>${simple?null:html`<path d=${g.rim} fill="none" stroke="#d6f5e8" stroke-width="1.2" opacity=".45" stroke-linecap="round"/>`}</g>`;
  return html`<g>
    ${simple?null:html`<defs><linearGradient id=${`${uid}g`} x1=".15" y1="0" x2=".85" y2="1">${stops([['0%',pal.hi],['28%',pal.base],['88%',pal.dark],['100%',pal.deep]])}</linearGradient></defs>`}
    <path d=${g.main} fill=${simple?pal.base:`url(#${uid}g)`} stroke=${pal.line} stroke-width=${simple?.6:.85} stroke-linejoin="round"/>
    ${simple?null:html`<path d=${g.strands} fill="none" stroke=${g.buzz?pal.hi:pal.deep} stroke-width=${g.buzz?.65:.55} opacity=${g.buzz?.65:.48} stroke-linecap="round"/>
      <path d=${g.hi} fill=${pal.hi} opacity=".54"/>
      ${clean?null:html`<path d=${g.rim} fill="none" stroke=${pal.rim} stroke-width="1.45" opacity=".68" stroke-linecap="round"/>`}`}
    ${g.tie?html`<path d=${g.tie} fill="none" stroke="#e5c878" stroke-width="1.35" stroke-linecap="round"/>`:null}
  </g>`;
}
function Headband({w,simple}) {
  const l=num(24-w-1.4),r=num(24+w+1.4);
  return html`<g>
    <path d=${`M${l} 19.4Q24 13 ${r} 19.4V22.4Q24 16 ${l} 22.4Z`} fill="#e6ebe0" stroke="#58665f" stroke-width=".65"/>
    ${simple?null:html`<path d=${`M${num(+l+3)} 20.6Q24 14.8 ${num(r-3)} 20.6`} fill="none" stroke="#9aa89f" stroke-width=".5" opacity=".7"/>`}
  </g>`;
}
