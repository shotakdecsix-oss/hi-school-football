import {GuideMessage} from './guide.js';
import {html,useEffect,useRef} from './vendor/preact-htm.js';

// 合宿の可能期間（夏は7月20日〜8月31日・春は3月）の最初の日のお知らせ。
export function CampOpenPopup({report,busy,onClose,onPlan}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  const spring=report.params?.period==='spring',name=spring?'春合宿':'夏合宿';
  return html`<dialog ref=${dialog} class="birthday-popup" aria-label=${`${name}のお知らせ`} onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>${name}が可能な期間です</h2><button disabled=${busy} onClick=${onClose}>あとで</button></div>
    <${GuideMessage}><p>${spring?'3月':'7月20日〜8月31日'}のうち、試合のない3日間で${name}を手配できます！全日参加した部員は練習の伸びが大きく、伸びしろがある5〜6人は飛躍的に成長しますよ。</p><//>
    <div class="actions"><button disabled=${busy} onClick=${onPlan}>行動で手配する</button></div>
  </dialog>`;
}
