import {html,useEffect,useRef} from './vendor/preact-htm.js';

// 夏合宿の可能期間（7月20日〜8月31日）の最初の日のお知らせ。
export function CampOpenPopup({report,busy,onClose,onPlan}) {
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="birthday-popup" aria-label="夏合宿のお知らせ" onCancel=${e=>{e.preventDefault();if(!busy)onClose();}}>
    <div class="dialog-heading"><h2>夏合宿が可能な期間です</h2><button disabled=${busy} onClick=${onClose}>あとで</button></div>
    <p>7月20日〜8月31日のうち、試合のない3日間で夏合宿を手配できます。全日参加した部員から2〜3人を選び、伸びしろがある選手は飛躍的に成長します。</p>
    <div class="actions"><button disabled=${busy} onClick=${onPlan}>行動で手配する</button></div>
  </dialog>`;
}
