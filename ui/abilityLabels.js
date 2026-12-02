export const ABILITY_LABELS = {
  PAS: 'パス', LNG: 'ロングキック', TRP: 'トラップ', DRI: 'ドリブル', SHT: 'シュート', CRS: 'クロス', HED: 'ヘディング', TCK: 'タックル', MRK: 'マーク', SET: 'セットプレー',
  DEC: '判断力', VIS: '視野', OFF: 'オフザボール', POS: 'ポジショニング', ANT: '予測', CMP: '冷静さ', CON: '集中力', WRK: '運動量', AGG: '闘争心', LDR: '統率力',
  SPD: 'スピード', ACC: '加速', AGI: '敏捷性', STM: 'スタミナ', STR: '筋力', JMP: 'ジャンプ', BAL: 'バランス',
  GKR: '反応', GKC: 'キャッチング', GK1: '1対1', GKH: 'ハイボール処理', GKD: '配球'
};

// 能力の表示は 20 段階。小数で表示する画面も整数に丸めて同じ境界を使う。
export function abilityValueClass(value) {
  const level = Math.round(value);
  if (level >= 14) return 'ability-value ability-value-good';
  if (level <= 6) return 'ability-value ability-value-caution';
  return 'ability-value';
}
