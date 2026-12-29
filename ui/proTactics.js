// Jリーグの戦術。画面は高校の部品（tactics.js の TacticsScreen）をそのまま使い、名簿を読み取り用の形に写して渡す（写しは保存しない）。
// 保存する形は今までどおり state.setup。変更はその場で保存し、共用プリセットの呼び出しだけ「設定を保存／取り消す」で決める。
import { html } from './vendor/preact-htm.js';
import { TacticsScreen } from './tactics.js';
import { autoSetup } from '../sim/pro/state.js';
import { positionFactor } from '../sim/friendly.js';
import { overall } from '../sim/success/player.js';
import { ability, POSITION_NAMES } from './successText.js';
import { ProDetail } from './proDetail.js';

const HELP = [
  '陣形を選び、先発11人と控え9人を決めます。カードをタップすると選手を選べます。「入れ替え」は2人を順にタップします。',
  'カードの数字は総合（20が最高）、⚠は不慣れな位置。「詳細」は候補の一覧か、カードの長押しで開きます。',
  '変更はその場で保存します。共用プリセットを呼び出したときだけ「設定を保存」か「取り消す」で決めます。試合中の交代は自動です。',
  'ポゼッション：つないでボールを持つ／ゲーゲンプレス：前から追う／堅守カウンター：引いて守って速く／サイド展開：横幅を使う／縦に速い：前線へ素早く／バランス：中間',
];
const value = (p) => ability(overall(p));

function view(state) {
  const persons = Object.fromEntries(state.players.map((p) => [p.id, { ...p, school: 'pro', status: 'student',
    play: { ...p.play, cond: { ...p.play.cond, form: undefined } } }])); // 調子・疲労はJに無いので出さない
  return {
    ownSchool: 'pro', schools: { pro: { id: 'pro', name: state.club.name, roster: state.players.map((p) => p.id) } }, persons,
    club: { tactics: [], lineup: { tactic: null } }, clock: { day: 0 }, matches: {}, comps: {}, archive: {}, meta: { seed: state.seed, nextId: { m: 0 } },
    pro: {
      setup: { ...state.setup, selection: [...state.setup.starters, ...state.setup.bench] },
      help: HELP, value,
      rate: (p, pos) => `${pos && positionFactor(p, pos) < .9 ? '⚠' : ''}${value(p)}`,
      note: (p) => `${POSITION_NAMES[p.play.mainPosition]} · 出場${p.play.season.apps}`,
      auto: (setup) => { const a = autoSetup(state.players, setup.formation, setup.tactics, setup.shape); return [...a.starters, ...a.bench]; },
      detail: (id, onClose) => html`<${ProDetail} state=${state} id=${id} onClose=${onClose}/>`,
    },
  };
}

export function ProTactics({ state, busy, onSetup }) {
  // 欠けた控えは詰めて保存する（保存の形は変えない）
  const save = ({ selection, benchPos, ...setup }, fromLibrary = false) =>
    onSetup({ ...setup, starters: selection.slice(0, 11), bench: selection.slice(11).filter(Boolean) }, fromLibrary);
  return html`<div class="shell one-bar pro-tactics"><${TacticsScreen} state=${view(state)} busy=${busy} compact=${true} onSave=${save}/></div>`;
}
