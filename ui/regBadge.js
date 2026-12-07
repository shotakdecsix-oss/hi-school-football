// B68 登録ポジションの小さな印（未設定なら何も出さない）。
import {html} from './vendor/preact-htm.js';
import {regPosition} from '../sim/regPosition.js';

export function RegBadge({player,short=false}) {
  const reg=regPosition(player);
  return reg?html`<i class="reg-badge" title=${`登録ポジション ${reg}`} aria-label=${`登録ポジション ${reg}`}>${short?`登${reg}`:`登録 ${reg}`}</i>`:null;
}
