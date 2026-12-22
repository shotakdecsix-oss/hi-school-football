import {html,useRef,useState} from './vendor/preact-htm.js';
import {TrainingScene} from './trainingScene.js';
import {LineIcon} from './lineIcon.js';
import {MODE_ART, MODE_ART_CSS} from './titleModeArt.js';

const MODES=[
  {key:'hs',name:'高校',kind:'チーム育成',tag:'青春・戦術',desc:'自校を育てて全国制覇を目指す',art:'hs'},
  {key:'success',name:'サクセス',kind:'1人育成',tag:'成長・物語',desc:'一人の選手を引退まで支える',art:'success',page:'success.html'},
  {key:'league',name:'Jリーグ',kind:'クラブ運営',tag:'編成・連戦',desc:'プロクラブを率いて頂点へ',art:'league',page:'pro.html'},
  {key:'national',name:'日本代表',kind:'世界挑戦',tag:'招集・世界大会',desc:'代表監督として世界に挑む',art:'national',page:'national.html'}
];
const ART={
  hs:'M5 43h38M10 43V22h28v21M7 22 24 10l17 12M24 10V3h9l-3 3 3 3h-9M20 43V32h8v11M14 27h4m12 0h4',
  success:'M24 3l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM24 27a5 5 0 1 0 0 10a5 5 0 1 0 0-10M12 46c1-7 6-10 12-10s11 3 12 10',
  league:'M13 5h22v13a11 11 0 0 1-22 0zM13 9H6c0 8 3 12 9 12M35 9h7c0 8-3 12-9 12M24 29v9M16 44h16M19 38h10v6H19z',
  national:'M24 4a20 20 0 1 0 0 40a20 20 0 1 0 0-40M4 24h40M24 4c-11 11-11 29 0 40M24 4c11 11 11 29 0 40'
};
function ModeArt({mode}) {
  return html`<span class=${'mode-art art-'+mode.key} aria-hidden="true"><span class="tmg-wrap" dangerouslySetInnerHTML=${{__html:MODE_ART[mode.key]}}></span><svg class="mode-symbol" viewBox="0 0 48 48"><path d=${ART[mode.art]}/></svg></span>`;
}
export function ModeActions({label,busy,canContinue,onNew,onContinue,onLoad,status}) {
  return html`<div class="title-actions" role="group" aria-label=${label+'の開始'}>
    <button class="primary" disabled=${busy} onClick=${onNew}>はじめから</button>
    <button disabled=${busy||!canContinue} onClick=${onContinue}>続きから</button>
    <button disabled=${busy} onClick=${onLoad}>読み込む</button>${status}</div>`;
}
export function TitleModes({schoolHelp,actions,busy,saves}) {
  const [stage,setStage]=useState('title'),[selected,setSelected]=useState('hs');
  const dialog=useRef(null),[help,setHelp]=useState(null);
  const mode=MODES.find(m=>m.key===selected);
  const showHelp=m=>{setHelp(m);dialog.current.showModal();};
  const go=(m,action)=>()=>{location.href='./'+m.page+'?go='+action;};
  const selectedActions=mode.key==='hs'?actions:html`<${ModeActions} label=${mode.name} busy=${busy}
    canContinue=${saves[mode.key]} onNew=${go(mode,'new')} onContinue=${go(mode,'continue')} onLoad=${go(mode,'load')}/>`;
  return html`<div class="title-content">
    ${stage==='title'?html`<section class="title-hero">
      <div class="title-hero-scene" aria-hidden="true"><${TrainingScene} menu="match" cover=${true} label="サッカーのグラウンド"/></div>
      <div class="title-hero-copy"><span class="title-kicker">育成 × 戦術シミュレーション</span>
        <h1>高校サッカー監督</h1><span class="title-subtitle">KICK OFF TO NATIONALS</span></div>
      <div class="title-hero-actions"><button class="primary" disabled=${busy} onClick=${()=>setStage('modes')}>▶ はじめる</button>
        <button disabled=${busy} onClick=${()=>setStage('modes')}>↻ 続きから・読み込み</button></div>
    </section>`:html`<section class="mode-select"><style>${MODE_ART_CSS}</style>
      <header><button onClick=${()=>setStage('title')}>‹ 戻る</button><h1>モード選択</h1></header>
      <div class="mode-grid" role="group" aria-label="モード">
        ${MODES.map(m=>html`<button key=${m.key} class=${'mode-card'+(selected===m.key?' selected':'')}
          aria-pressed=${selected===m.key} onClick=${()=>setSelected(m.key)}>
          <${ModeArt} mode=${m}/><span class="mode-card-title"><strong>${m.name}</strong><small>${m.kind}</small></span>
          <span>${m.desc}</span><small class="mode-tag">${m.tag}</small></button>`)}
      </div>
      <footer class="mode-footer"><button class="mode-help" aria-label=${mode.name+'の説明'} onClick=${()=>showHelp(mode)}><${LineIcon} name="report"/> ${mode.name}</button>
        ${selectedActions}</footer>
    </section>`}
    <dialog ref=${dialog} aria-label="モードの説明"><div class="dialog-heading"><h2>${help?.name}</h2>
      <button onClick=${()=>dialog.current.close()}>閉じる</button></div>
      <p>${help?.desc}</p>${help?.key==='hs'?schoolHelp.map(s=>html`<p>${s}</p>`):html`<p>横向きで遊びます。</p>`}
    </dialog>
  </div>`;
}
