// 名簿・戦術から開く選手の詳細（代表と同じ部品）
import { html } from './vendor/preact-htm.js';
import { ageOn } from '../sim/success/born.js';
import { salaryOf, yen } from '../sim/pro/finance.js';
import { contractUntil } from '../sim/pro/season.js';
import { PlayerDetail, PlayerDetailOverlay } from './playerDetail.js';

export function ProDetail({ state, id, onClose, inline = false }) {
  const p = state.players.find((x) => x.id === id);
  if (!p) return null;
  const meta = [p.play.mainPosition, `${ageOn(p.born, 0)}歳`, `${p.play.body.h}cm`, p.origin ? `🎓 ${p.origin.school} ${p.origin.year}年度卒${p.origin.blank ? ' 💤' : ''}` : null].filter(Boolean).join(' ・ ');
  const tools = () => html`<span>年俸 ${yen(salaryOf(state, p))} ・ 契約残り ${Math.max(1, contractUntil(state, p) - state.season + 1)}季 ・ 今季 ${p.play.season.g}得点</span>`;
  const Detail = inline ? PlayerDetail : PlayerDetailOverlay;
  return html`<${Detail} key=${id} player=${p} meta=${meta} tools=${tools} onClose=${onClose}/>`;
}
