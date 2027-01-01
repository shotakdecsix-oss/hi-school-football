import {html,useState,useEffect} from './vendor/preact-htm.js';
// Service Worker の登録と「新しい版」の切り替え。設定の欄（PwaStatus）とタイトル・サクセスの案内（UpdateBanner）が共通で使う。
async function register() {
  // 初期の開発版で使った狭い登録だけを整理する。セーブは変更しない。
  const legacy=await navigator.serviceWorker.getRegistration('./game.html');
  if(legacy?.scope===new URL('./game.html',location.href).href)await legacy.unregister();
  return navigator.serviceWorker.register('./game-sw.js',{scope:'./',updateViaCache:'none'});
}
// 待機中の版に切り替えて読み込み直す。onSave が false なら何もしない
async function activateWaiting({registration,onSave,setNotice,reload=()=>location.reload()}) {
  if(!registration?.waiting)return;
  try {
    if(!await onSave())return;
    const channel=new MessageChannel();
    const worker=registration.waiting;
    // 返事が無い（通信中の処理が終わらず切り替えが待たされる）ときは、次の手を知らせる
    const slow=setTimeout(()=>setNotice('切り替わらないときは、アプリを閉じて開き直してください'),10000);
    channel.port1.onmessage=e=>{
      clearTimeout(slow);channel.port1.close();
      if(e.data!=='ready'){setNotice('ほかのゲーム画面を閉じてから、もう一度更新してください');return;}
      if(worker.state==='activated')reload();
      else worker.addEventListener('statechange',()=>{if(worker.state==='activated')reload();});
    };
    worker.postMessage('activate',[channel.port2]);
  }catch(e){setNotice(`更新前の保存に失敗しました：${e.message}`);}
}
// タイトル・サクセス用: 新しい版が待っているときだけ出す案内。試合中の画面には置かない
export function UpdateBanner({busy=false,onSave=()=>true,reload}) {
  const [registration,setRegistration]=useState(null),[waiting,setWaiting]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    let disposed=false,reg=null;
    // 初めての準備（まだどの版も使っていない）は更新ではない
    const check=()=>{if(!disposed)setWaiting(!!(reg?.waiting&&navigator.serviceWorker.controller));};
    const again=()=>{if(document.visibilityState==='visible')reg?.update().catch(()=>{});};
    register().then(r=>{
      if(disposed)return;
      reg=r;setRegistration(r);check();
      r.addEventListener('updatefound',()=>r.installing?.addEventListener('statechange',check));
      r.installing?.addEventListener('statechange',check);
      again();
    }).catch(()=>{}); // 準備の失敗は設定の欄で知らせる
    document.addEventListener('visibilitychange',again);
    return()=>{disposed=true;document.removeEventListener('visibilitychange',again);};
  },[]);
  if(!waiting)return null;
  return html`<div class="update-banner" role="status"><span>${notice||'新しい版があります'}</span><button class="primary" disabled=${busy} onClick=${()=>activateWaiting({registration,onSave,setNotice,reload})}>更新する</button></div>`;
}
export function PwaStatus({busy,playing,onSave}) {
  const [registration,setRegistration]=useState(null),[waiting,setWaiting]=useState(false),[notice,setNotice]=useState(''),[install,setInstall]=useState(null);
  useEffect(()=>{
    if(!('serviceWorker' in navigator)) {setNotice('このブラウザではオフライン準備に対応していません');return;}
    let disposed=false;
    const prompted=e=>{e.preventDefault();setInstall(e);};
    window.addEventListener('beforeinstallprompt',prompted);
    const activated=()=>setNotice('オフライン準備ができました');
    register().then(reg=>{
      if(disposed)return;
      setRegistration(reg);setWaiting(!!reg.waiting);
      reg.addEventListener('updatefound',()=>{
        const worker=reg.installing;
        worker?.addEventListener('statechange',()=>{
          if(worker.state==='installed') {setWaiting(!!reg.waiting);if(!reg.waiting)activated();}
          if(worker.state==='redundant')setNotice('オフライン準備に失敗しました。通信のある場所で再試行してください');
        });
      });
      navigator.serviceWorker.ready.then(activated);
      reg.update().catch(()=>setNotice('通信を確認できません。保存済みの版で続けられます'));
    }).catch(()=>setNotice('オフライン準備ができませんでした。通信を確認してください'));
    return()=>{disposed=true;window.removeEventListener('beforeinstallprompt',prompted);};
  },[]);
  async function update() {
    if(busy||playing)return;
    await activateWaiting({registration,onSave,setNotice});
  }
  return html`<section class="pwa-settings" aria-label="ホーム画面に追加・オフライン">
    <h3>ホーム画面に追加・オフライン ${waiting?'／ 更新あり':''}</h3>
      <p>ホーム画面からアプリとして起動し、準備完了後は通信なしでも遊べます。追加は任意です。</p>
      ${waiting?html`<button disabled=${busy||playing} onClick=${update}>保存して最新版に更新</button>`:null}<p>${notice||'オフライン準備中…'}</p>
      <p>iPhone：Safariの共有から「ホーム画面に追加」。Android：ブラウザのメニューから「アプリをインストール」。</p>
      <p>初回は通信のある場所で「オフライン準備ができました」を確認してください。</p>
      ${install?html`<button onClick=${async()=>{await install.prompt();setInstall(null);}}>ホーム画面に追加</button>`:null}
      <button disabled=${busy} onClick=${()=>registration?.update().catch(()=>setNotice('更新の確認に失敗しました'))}>更新を確認</button>
  </section>`;
}
