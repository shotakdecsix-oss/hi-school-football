// 戦術画面の6つのスタイル（おすすめ設定）。id は保存のキー（state.club.cohesion.fam のキー）なので変えない。
// short は画面の狭い所の短い名前（「〇〇寄り」）。中身（tac）を変えると習熟度の重みが変わる（docs/design/cohesion-by-style.md）。data/styles.js（std/hold/direct。tools/style.js の表）とは別物。
export const TACTIC_STYLES = [
  { id: 'positional', name: 'ポジショナル', short: 'ポジショナル', desc: 'つないで押し上げ、失ったら奪い返す', tac: { build: -1, width: .5, tempo: -.5, onWin: -.5, onLose: .5, compact: .5 } },
  { id: 'gegen', name: 'ゲーゲンプレス', short: 'ゲーゲン', desc: '前から追い、奪ったら縦へ速く', tac: { line: .5, pressZone: 1, pressPower: 1, compact: 1, onLose: 1, onWin: .5, tempo: .5 } },
  { id: 'counter', name: '堅守カウンター', short: 'カウンター', desc: '低く守り、奪って前へ', tac: { line: -1, pressZone: -1, compact: .5, onLose: -1, onWin: 1, build: .5, risk: -.5 } },
  { id: 'wide', name: 'サイド展開', short: 'サイド', desc: '横幅を使い、外側から前進', tac: { width: 1, attack: 1, tempo: .5, build: -.5 } },
  { id: 'direct', name: '縦に速い攻撃', short: '縦に速い', desc: '前線を使って素早く仕掛ける', tac: { build: 1, tempo: 1, onWin: 1, risk: .5 } },
  { id: 'balance', name: 'バランス', short: 'バランス', desc: '各指示を中間に戻す', tac: {} },
];
export const TACTIC_STYLE_IDS = TACTIC_STYLES.map(s => s.id);
