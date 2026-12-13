import { formationShape } from './shape.js';
import { normTactics } from './tactics.js';

const france98 = formationShape('3-5-2');
france98[6] = [0.59, 0];
const germany06 = formationShape('4-4-2');
germany06.splice(5, 4, [0.38, -0.25], [0.38, 0.25], [0.58, -0.30], [0.58, 0.30]);

// docs/design/B23_歴代戦術.md §1。標準値も含めて下書きを上書きする。
export const NATIONAL_HISTORICAL_TACTICS = [
  { year: 1998, label: 'フランス（岡田）', formation: '3-5-2', shape: france98,
    confidence: '低', feature: '3バックと2トップの間にトップ下。', note: '特定の相手への専任マークは報告がある。指示は標準。' },
  { year: 2002, label: '日韓（トルシエ）', formation: '3-5-2', tactics: { line: 0.5 },
    confidence: '低', feature: 'フラット3。相手に圧がかかるとラインを上げた。', note: '陣形は近似。ロシア戦では5バックで守った。' },
  { year: 2006, label: 'ドイツ（ジーコ）', formation: '4-3-1-2', shape: germany06,
    confidence: '低', feature: '第2戦以降の4-2-2-2。中盤は2人ずつ前後に並ぶ。', note: '初戦の3バックは推定。指示は標準。' },
  { year: 2010, label: '南アフリカ（岡田）', formation: '4-1-4-1',
    tactics: { attack: 0.5, line: -1, pressZone: -1, pressPower: -0.5, onWin: 0.5, onLose: -1 },
    confidence: '高（陣形・カメルーン戦）', feature: '低く構えて素早く戻り、奪ったら縦へ。', note: '残る3試合の内容は資料で未確認。' },
  { year: 2014, label: 'ブラジル（ザッケローニ）', formation: '4-2-3-1', tactics: { line: -0.5 },
    confidence: '中', feature: '初戦は押し込まれ、ラインが低かった。', note: '陣形は近似。狙いは前から奪って保持し、左から崩すこと。ギリシャ戦は保持とクロスが多かった。' },
  { year: 2018, label: 'ロシア（西野）', formation: '4-2-3-1', tactics: { onWin: 0.5 },
    confidence: '中', feature: '自陣で奪ったボールを素早く縦へ。', note: 'ポーランド戦は4-4-2。基本の並びは先発から推定。' },
  { year: 2022, label: 'カタール（森保）', formation: '4-2-3-1',
    tactics: { attack: 0.5, line: -0.5, pressZone: -0.5, pressPower: -0.5, compact: 0.5, onWin: 0.5 },
    confidence: '高が中心', feature: '低くコンパクトに守り、奪ったらサイドを使う。', note: '試合によって3バックや5-4-1。スペイン戦のハイプレスは短時間。' },
  { year: 2026, label: '北中米（森保）', formation: '3-4-2-1', tactics: { line: -0.5, pressZone: -0.5, onWin: 0.5 },
    confidence: '中', feature: '強豪戦は低く構え、奪って素早く縦へ。', note: 'チュニジア戦は高い位置からプレスし、ボールを保持した。' },
].map(({ year, label, tactics, ...entry }) => ({
  ...entry, year, id: `jpn-wc-${year}`, name: `${year} ${label}`, mode: 'national', version: 1, tactics: normTactics(tactics),
}));
