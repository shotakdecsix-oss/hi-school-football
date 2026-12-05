// 決定的場面の選択（B29 案A）の画面。観戦中、主人公にボールが来た決定的場面で試合が止まり、ここで選ぶ。
// hold はエンジンの場面の情報（docs/design/b29-choice-api.md）。cands が null の種類は出さない。
import { html } from './vendor/preact-htm.js';
import { HL } from '../engine/consts.js';
import { attackSign } from '../render/attackdir.js';

const KIND = { shot: 'シュート', pass: 'パス', dribble: 'ドリブル', other: 'クリアなど' };
const pct = (p) => `${Math.round(p * 100)}%`;
const goalDist = (x, y, gx) => Math.round(Math.sqrt((gx - x) * (gx - x) + y * y));
// 画面に出す候補の一覧（DOM に触らない。試験からも使う）。half: いまの区間（攻める向き）。players: 自チームの持ち場ごとの選手（名前）
export function choiceOptions(hold, half, players = []) {
  const out = [], c = hold.cands, gx = attackSign(half) * HL;
  if (c.shot) out.push({ choice: 'shot', label: 'シュート', detail: `決まる見込み ${pct(c.shot.xg)}` });
  if (c.pass) {
    const kind = c.pass.cross ? 'クロス' : c.pass.through ? 'スルーパス' : c.pass.lob ? '浮き球' : 'パス';
    const to = players[c.pass.to]?.name ?? `${c.pass.to}番の持ち場`;
    out.push({ choice: 'pass', label: 'パス', detail: `${kind} → ${to}・成功の見込み ${pct(c.pass.p)}` });
  }
  if (c.dribble) {
    const from = goalDist(hold.x, hold.y, gx), to = goalDist(c.dribble.x, c.dribble.y, gx);
    out.push({ choice: 'dribble', label: 'ドリブル', detail: `${Math.round(c.dribble.dist)}m 運ぶ・ゴールまで ${from}m → ${to}m` });
  }
  out.push({ choice: 'auto', label: 'おまかせ', detail: `本人の判断（${KIND[hold.auto] ?? '—'}）。評価には数えません` });
  return out;
}
export function ChoicePanel({ hold, half, players, busy, error, onPick }) {
  return html`<div class="sx-choice" role="dialog" aria-label="決定的場面">
    <h2>決定的場面！ <small>${hold.n}/${hold.max}回目・ゴールまで ${Math.round(hold.dist)}m</small></h2>
    <div class="sx-choice-list">${choiceOptions(hold, half, players).map((o) => html`<button class=${o.choice === 'auto' ? '' : 'primary'} disabled=${busy} onClick=${() => onPick(o.choice)}>
      <b>${o.label}</b><small>${o.detail}</small></button>`)}</div>
    ${error ? html`<p class="sx-error" role="alert">${error}</p>` : null}
    <p class="muted">能力・調子で結果は変わります。選んでもうまくいくとは限りません。結果は採点と監督の評価に響きます。</p></div>`;
}
