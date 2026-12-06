// 面談の画面（段階4-b・設計 docs/設計/サクセス面談.md）。節の合間に、監督・チームメイトが話しかけてくる。応じ方を1つ押せば決まる（押すと結果が出る）。
// 見送り（あとで）は何も変えない・ペナルティなし。発生・効きは sim/success/interview.js。ここは文面と見た目だけ。
import { html } from './vendor/preact-htm.js';
import { POSITION_NAMES } from './successText.js';
import { SuccessIcon } from './successIcons.js';

const SAY = {
  minutes: () => 'ここ数週、出番が回っていないな。気になっていることはあるか。',
  fatigue: () => '疲れがたまっているように見える。無理はしていないか。',
  praise: () => 'ここのところ内容がいい。この調子で続けてくれ。',
  contract: () => '契約は今季までだ。来季のことを、どう考えている。',
  rival: (o) => `同じ${POSITION_NAMES[o.partner.position]}同士、出場を争うことになるな。`,
  goal: () => '前の試合、見事だった！ やったな。',
};
const CHOICE = {
  minutes: { listen: '考えを聞く', challenge: '課題をもらう', cheer: '自分を奮い立たせる' },
  fatigue: { listen: '状態を相談する', cheer: 'まだやれると答える' },
  praise: { challenge: 'もっと高い課題を求める', bond: '支えへの感謝を伝える' },
  contract: { bond: 'このクラブで続けたいと伝える', challenge: '結果で示すと伝える' },
  rival: { listen: 'プレーのコツを聞く', challenge: '負けないと宣言する', bond: '一緒に練習しようと誘う' },
  goal: { bond: 'みんなのおかげだと返す', cheer: '次も決めると返す' },
};
const REPLY = { listen: 'じっくり話を聞いてもらえた。', challenge: '気持ちが引き締まった。', cheer: '前向きな気持ちになれた。', bond: '距離が少し縮まった。', later: '今回は話さずに済ませた。' };
const TITLE = { manager: '監督との面談', mate: 'チームメイトとの会話' };
const effects = (r) => [r.morale && `士気 ${r.morale > 0 ? '+' : ''}${r.morale}`, r.eval && `評価 +${r.eval}`, r.relief && `不満 −${r.relief}`, r.fatigue && `疲労 −${r.fatigue}`,
  r.drive && '練習の効き ×1.2（7日）', r.rapport && `${r.partner.id === 'manager' ? '監督' : r.partner.name}との信頼 +${r.rapport}`].filter(Boolean);

// offer: talkOffer の戻り（選ぶ前）／out: { offer, result }（選んだあと）。onChoose(choice)・onClose()
export function Talk({ offer, out, onChoose, onClose }) {
  const o = out?.offer ?? offer, r = out?.result;
  return html`<div class="sx-body"><section class="card sx-talk">
    <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="talk"/></span><div>
      <span class="eyebrow">${TITLE[o.who]} ・ 第${o.round}節のあと</span>
      <h2>${o.partner.name}${o.who === 'mate' ? html` <small>（${POSITION_NAMES[o.partner.position]}）</small>` : null}</h2>
    </div></header>
    <p class="sx-say">「${SAY[o.topic](o)}」</p>
    ${r ? html`<div class="sx-talk-result"><p><b>${REPLY[r.choice]}</b>${r.fit ? (r.fit === 'good' ? '（性格に合った応じ方で、よく響いた）' : '（今ひとつ響かなかったようだ）') : ''}</p>
      <p class="muted">${effects(r).join(' ・ ') || '何も変わらなかった（ペナルティもありません）'}</p></div>
      <div class="sx-row"><button class="primary" onClick=${onClose}>つづける</button></div>` :
      html`<div class="sx-choices">${offer.choices.filter((c) => c !== 'later').map((c) => html`<button key=${c} onClick=${() => onChoose(c)}>${CHOICE[o.topic][c]}<${SuccessIcon} name="next"/></button>`)}</div>
      <div class="sx-row"><button onClick=${() => onChoose('later')}>あとで（何も変えない）</button></div>`}
  </section></div>`;
}
