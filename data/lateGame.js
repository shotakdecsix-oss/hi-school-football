// 終盤の戦い方（試合中の戦術変更に使うプリセット）。UI が読む。tacticsPatch は data/tactics.js の項目（-1〜+1）で、いまの指示の上に重ねる。
// 測定と判定は docs/design/late-game-presets.md（tools/lategame.js）。入力だけなので結果の計算は変わらない。
export const LATE_GAME = [
  { id: 'stay', name: 'ステイ', desc: '戦い方を変えない。', tacticsPatch: {} },
  { id: 'closing', name: 'クロージング', desc: 'ボールを回して時間を使い、相手に打たせない。自分もほとんど撃たない。',
    tacticsPatch: { build: -0.8, tempo: -1, risk: -0.8, onWin: -1, line: -0.3, pressZone: -0.3, pressPower: -0.2, onLose: -0.6, width: 0.2 } },
  { id: 'power', name: 'パワープレー', desc: 'ラインを上げ、全員で攻めて点を取りに行く。体力を多く使う。',
    tacticsPatch: { risk: 0.9, line: 0.7, attack: 0.3, width: 0.4, build: 0.5, pressZone: 0, pressPower: 0, onLose: 0.3, onWin: 0.8, tempo: 0.6 } },
];
export function lateGameTactics(base, id) {
  const p = LATE_GAME.find(x => x.id === id);
  return { ...base, ...(p ? p.tacticsPatch : {}) };
}
