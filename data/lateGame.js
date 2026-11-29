// 終盤の戦い方（試合中の戦術変更に使うプリセット）。UI が読む。tacticsPatch は data/tactics.js の項目（-1〜+1）で、いまの指示の上に重ねる。
// 測定と判定は docs/design/late-game-presets.md（tools/lategame.js）。tacticsPatch の late（1=クロージング 2=パワープレー）はエンジン v50 の仕組みを開く。
export const LATE_GAME = [
  { id: 'stay', name: 'ステイ', desc: '戦い方を変えない。', tacticsPatch: {} },
  { id: 'closing', name: 'クロージング', desc: '自陣に固めて再開の時間を使い、ゴール前を締める。自分はほとんど攻めない。',
    tacticsPatch: { late: 1, line: -0.5, pressZone: -0.5, pressPower: 0.6, compact: 1, risk: -0.6, onWin: -1, tempo: -1, onLose: -1, build: 0.2 } },
  { id: 'power', name: 'パワープレー', desc: 'ヘディングの強いCB2人を前線へ上げ、サイドから放り込む。後ろが薄くなる。',
    tacticsPatch: { late: 2, risk: 1, attack: 0.8, width: 0.8, build: 0.2, onWin: 0.6, tempo: 0.4, onLose: 0.3 } },
];
export function lateGameTactics(base, id) {
  const p = LATE_GAME.find(x => x.id === id);
  return { ...base, ...(p ? p.tacticsPatch : {}) };
}
