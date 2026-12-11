// B79-A5b 続きもの（サクセス）の画面。面談（ui/successTalk.js）と同じ置き場所・作法、言い回しと見た目は高校（ui/arc.js・A4）にそろえる。
// 届く・応じる・判定は sim/success/arc.js（arcOffer・answerArc）。文面は data/arcLines.js（A3）。ここは表示だけ（純関数＋部品）。
import { html } from './vendor/preact-htm.js';
import { ARC_LINES, formatArcLine } from '../data/arcLines.js';
import { ARC, choiceFit } from '../sim/arc.js';
import { toneOf } from '../sim/arcView.js';
import { SCENES } from '../sim/success/scenes.js';
import { ARC_SX } from '../sim/success/consts.js';
import { POSITION_NAMES } from './successText.js';
import { SuccessIcon } from './successIcons.js';

export const SX_ARC_TITLES = Object.freeze({ manager: '監督と', rival: 'ライバルと' });
const GAP = `次の話は${ARC.gap.success[0]}〜${ARC.gap.success[1]}週間後`;
const mateOf = (state, id) => state.club?.players.find((p) => p.id === id) ?? null;
const sceneOf = (offer) => ARC_LINES[offer.type]?.episodes[offer.ep]?.[offer.path ?? 'start'];
const vars = (state, offer) => ({ name: state.hero.name.join(''), partner: offer.partner.id === 'manager' ? '監督' : offer.partner.name.split(' ')[0] });

// 届いた話（arcOffer の戻り）を表示用に。文面が欠けるときは null（画面は出さない）
export function sxArcView(state, offer) {
  const scene = offer && sceneOf(offer);
  if (!scene) return null;
  const mate = offer.type === 'rival' ? mateOf(state, offer.partner.id) : null;
  const intro = scene.intro[offer.type === 'manager' ? 'standard' : mate ? toneOf(mate) : 'polite'] ?? Object.values(scene.intro)[0];
  const choices = offer.choices.filter((c) => c !== 'later' && scene.choices[c]).map((id) => ({ id, label: scene.choices[id][0] }));
  if (choices.length !== offer.choices.length - 1) return null;
  return { title: SX_ARC_TITLES[offer.type], ep: offer.ep, round: offer.round, partner: offer.partner, text: formatArcLine(intro, vars(state, offer)), choices, late: offer.late };
}

// 応じたあとの結果（answerArc の result と、応じる前の offer から）
export function sxArcResultView(state, offer, choice, result) {
  const lines = ARC_LINES[offer.type], scene = sceneOf(offer), v = vars(state, offer);
  if (choice === 'later') return { title: SX_ARC_TITLES[offer.type], ep: offer.ep, partner: offer.partner, later: true, ended: result.ended === 'expired' };
  const [label, line] = scene.choices[choice], fit = choiceFit(offer.personality, choice), final = 'ok' in result;
  return { title: SX_ARC_TITLES[offer.type], ep: offer.ep, partner: offer.partner, choiceLabel: label, text: formatArcLine(line, v),
    fit: fit > 0 ? lines.fit.good : fit < 0 ? lines.fit.poor : '', final, ok: final ? result.ok : null,
    ending: final ? formatArcLine(scene.ending[result.ok ? 'success' : 'failure'], v) : '',
    gauge: final && result.ok && result.scene ? { scene: result.scene, name: SCENES[result.scene]?.name ?? result.scene, n: result.gauge } : null };
}

// 週の更新・年度更新で途切れた続きもの（応じずに終わったもの）。1行の知らせ用。無ければ null
export function sxArcCut(prev, next) {
  const run = prev?.hero.arc?.run, after = next?.hero.arc;
  if (!run || !after || after.run || after.done.length === 0) return null;
  const last = after.done.at(-1);
  return last[1] === run.type && last[2] === run.b && last[3] === 0 ? `続きもの「${SX_ARC_TITLES[run.type]}」は途切れた。` : null;
}

export function SxArcDots({ done, cur = 0 }) {
  return html`<span class="arc-dots" role="img" aria-label=${`全${ARC.episodes}話のうち${done + cur}話目`}>${Array.from({ length: ARC.episodes }, (_, i) =>
    html`<i class=${i < done ? 'on' : i < done + cur ? 'cur' : ''}></i>`)}</span>`;
}

// view: sxArcView の戻り（選ぶ前）／out: sxArcResultView の戻り（選んだあと）。onChoose(choice)・onClose()
export function SuccessArc({ view, out, onChoose, onClose }) {
  const v = out ?? view, partner = v.partner;
  return html`<div class="sx-body"><section class="card sx-talk sx-arc">
    <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="talk"/></span><div>
      <span class="eyebrow">続きもの「${v.title}」 ・ 第${v.ep}話</span>
      <h2>${partner.name}${partner.position ? html` <small>（${POSITION_NAMES[partner.position]}）</small>` : null}</h2>
    </div><${SxArcDots} done=${out && !out.later ? v.ep : v.ep - 1} cur=${out ? 0 : 1}/></header>
    ${out ? html`<div class="sx-talk-result">${out.later ? html`<p>${out.ended ? '「あとで」が続き、この続きものは終わった。' : '今回は話さずに済ませた（来週また届く）。'}</p>` : html`
      <p><b>${out.choiceLabel}</b> ${out.text}</p>${out.fit ? html`<p class="muted">${out.fit}</p>` : null}
      ${out.final ? html`<p class=${`arc-ending ${out.ok ? 'ok' : 'ng'}`}>${out.ending}</p>
        ${out.gauge ? html`<p class="arc-reward"><span class="arc-trait"><b>${out.gauge.name}</b></span><span>ゲージ +${out.gauge.n}（${v.title === '監督と' ? '監督' : partner.name.split(' ')[0]}との続きもので）</span></p>` :
          html`<p class="muted">${out.ok ? '良い形で終えた（今回はゲージに入る場面がなかった）。' : '今回は実らなかった。'}</p>`}` : html`<p class="muted">${GAP}</p>`}`}</div>
      <div class="sx-row"><button class="primary" onClick=${onClose}>つづける</button></div>` :
      html`<p class="sx-say">「${view.text}」</p>
      <div class="sx-choices">${view.choices.map((c) => html`<button key=${c.id} onClick=${() => onChoose(c.id)}>${c.label}<${SuccessIcon} name="next"/></button>`)}</div>
      <div class="sx-row"><button onClick=${() => onChoose('later')}>あとで${view.late ? `（あと${ARC_SX.laterMax - view.late}回で終わる）` : ''}</button></div>`}
  </section></div>`;
}
