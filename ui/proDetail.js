// 名簿・戦術から開く選手の詳細（代表と同じ部品）
import { html } from './vendor/preact-htm.js';
import { ageOn } from '../sim/success/born.js';
import { PlayerDetailOverlay } from './playerDetail.js';

export function ProDetail({ state, id, onClose }) {
  const p = state.players.find((x) => x.id === id);
  if (!p) return null;
  const meta = [p.play.mainPosition, `${ageOn(p.born, 0)}歳`, `${p.play.body.h}cm`, p.origin ? `🎓 ${p.origin.school} ${p.origin.year}年度卒${p.origin.blank ? ' 💤' : ''}` : null].filter(Boolean).join(' ・ ');
  return html`<${PlayerDetailOverlay} key=${id} player=${p} meta=${meta} onClose=${onClose}/>`;
}
