// タイトル画面の「データの引っ越し」。中身は sim/backup.js。
import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {createBackup,readBackupFile,planImport,applyBackup,recover} from '../sim/backup.js';
import {LIBRARY_LIMIT} from '../sim/tacticsLibrary.js';

const localDate=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const env=()=>({idb:globalThis.indexedDB,storage:globalThis.localStorage,locks:globalThis.navigator?.locks});
const CSS=`
.title-hero-actions{display:flex;gap:8px}
.title-hero-actions .data-move-open{order:-1}
.data-move-open{min-height:44px;font-size:var(--font-caption)}
.data-move{width:min(420px,94vw);max-height:calc(100dvh - 16px);padding:10px 16px}
.data-move .dialog-heading h2{font-size:18px}
.data-move button{min-height:44px}
.data-move table{width:100%;border-collapse:collapse;font-size:13px;line-height:1.3;margin:6px 0}
.data-move td{padding:1px 4px}
.data-move td+td{text-align:right}
.data-move p{margin:6px 0;font-size:13px}
.data-move .data-move-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
`;

export function DataMove({busy}) {
  const dialog=useRef(),input=useRef(),[work,setWork]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [file,setFile]=useState(null),[pending,setPending]=useState(null),[done,setDone]=useState(false);
  // 読み込みの途中でアプリが閉じた場合は、ここで元に戻す
  useEffect(()=>{recover(env()).then(back=>{if(!back)return;setMessage('前の読み込みが途中で止まったため、元に戻しました');dialog.current?.showModal();}).catch(e=>setError(e.message));},[]);
  async function run(job){
    setWork(true);setError('');setMessage('');
    try{await job();}catch(e){setMessage('');setError(e.message||'失敗しました');}
    finally{setWork(false);}
  }
  function download(out){
    const url=URL.createObjectURL(out),link=document.createElement('a');
    link.href=url;link.download=out.name;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    setFile(null);setMessage('ファイルを保存しました。保存先を確認してください');
  }
  // iPhone は共有シートの「"ファイル"に保存」。使えなければダウンロード
  async function hand(out){
    const data={files:[out]};
    if(!(navigator.share&&navigator.canShare?.(data)&&matchMedia('(pointer: coarse)').matches))return download(out);
    if(navigator.userActivation&&!navigator.userActivation.isActive){setFile(out);setMessage('準備できました。「保存する」を押してください');return;}
    try{await navigator.share(data);setFile(null);setMessage('書き出しました');}
    catch(e){
      if(e.name==='AbortError'){setFile(out);setMessage('保存をやめました');}
      else download(out);
    }
  }
  const exportAll=()=>run(async()=>{
    setPending(null);setFile(null);setMessage('準備中…');
    const {blob,asis}=await createBackup(env());
    await hand(new File([blob],`蹴球人生_全データ_${localDate()}.json.gz`,{type:'application/gzip'}));
    if(asis.length)setMessage(m=>`${m}（開けないデータ${asis.length}件もそのまま入っています）`);
  });
  async function choose(e){
    const picked=e.currentTarget.files[0];e.currentTarget.value='';
    if(!picked)return;
    await run(async()=>{
      setPending(null);setFile(null);setMessage('確認中…');
      const body=await readBackupFile(env(),picked);
      setPending({body,items:await planImport(env(),body)});setMessage('');
    });
  }
  const apply=()=>run(async()=>{setMessage('読み込み中…');const {skipped}=await applyBackup(env(),pending.body);setPending(null);setDone(true);setMessage(skipped?`読み込みました。戦術${skipped}件は入りませんでした`:'読み込みました');});
  const close=()=>{if(done){location.reload();return;}dialog.current.close();};
  return html`<style>${CSS}</style>
    <button class="data-move-open" disabled=${busy} aria-haspopup="dialog" onClick=${()=>{setMessage('');setError('');setPending(null);setFile(null);dialog.current.showModal();}}>データの引っ越し</button>
    <dialog ref=${dialog} class="data-move" aria-label="データの引っ越し" onCancel=${e=>{if(work||done)e.preventDefault();}}>
      <div class="dialog-heading"><h2>データの引っ越し</h2><button disabled=${work} onClick=${close}>${done?'開き直す':'閉じる'}</button></div>
      ${pending?html`<table><tbody>${pending.items.filter(i=>i.count).map(i=>html`<tr key=${i.label}><td>${i.label}</td><td>${i.count}${i.unit}${i.replaced?html` <small>（${i.replaced}${i.unit}置換）</small>`:null}</td></tr>`)}</tbody></table>
        <p>同じ保存枠は置き換わります。ほかは残ります。</p>
        ${pending.items.filter(i=>i.skipped).map(i=>html`<p key="skip" class="error">戦術${i.skipped}件は入りません（上限${LIBRARY_LIMIT}件）</p>`)}
        <div class="data-move-actions"><button disabled=${work} onClick=${()=>{setPending(null);setMessage('');}}>やめる</button><button class="primary" disabled=${work} onClick=${apply}>置き換える</button></div>`
      :done?null:html`<div class="data-move-actions">${file?html`<button class="primary" disabled=${work} onClick=${()=>run(()=>hand(file))}>保存する</button>`:html`<button class="primary" disabled=${work} onClick=${exportAll}>全部書き出す</button>`}<button disabled=${work} onClick=${()=>input.current.click()}>全部読み込む</button></div>`}
      ${error?html`<p role="alert" class="error">${error}</p>`:message?html`<p role="status">${message}</p>`:null}
      <input ref=${input} type="file" hidden onChange=${choose}/>
    </dialog>`;
}
