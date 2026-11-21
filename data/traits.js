// プレー特性（設計書 5.2）と個人指示。エンジンの入力: teams[k].players[s].traits = [id, …]（0〜4個）・.instr = { stay, shoot, free, mark }。
// 特性は試合の選択や動きを実際に変える（engine/decide.js・brain.js・match.js の m.trt のビット）。順番を変えない（ビットの位置）。
export const TRAITS = [
  { id: 'run_behind', name: '裏へ抜けたがる', kind: 'act', desc: 'ライン裏への走り込みを狙い、前線から裏へ出ていく回数が増える' },
  { id: 'long_shot', name: 'ミドルを狙う', kind: 'act', desc: '遠い位置からでも撃つ（撃つ位置の下限が遠くへ伸びる）' },
  { id: 'one_touch', name: 'ワンタッチ', kind: 'act', desc: '止めずにつなぐ・撃つ選択が増え、その蹴りの誤差も少し小さい' },
  { id: 'hold_ball', name: '持ちすぎる', kind: 'act', desc: '短所。パスより運ぶ（ドリブル）を選びやすい' },
  { id: 'cut_in', name: 'カットイン', kind: 'act', desc: '外から中へ運ぶ・中へ運んでから撃つ選択が増える' },
  { id: 'long_feed', name: 'ロングフィード', kind: 'weapon', desc: '浮き球のパスの質が上がる（ロングキック +3）' },
  { id: 'free_kick', name: '無回転FK', kind: 'weapon', desc: 'セットプレー（直接FK・CK）の能力 +4' },
  { id: 'pk_master', name: 'PK職人', kind: 'weapon', desc: 'PK・PK戦の精度が上がる' },
  { id: 'long_throw', name: 'ロングスロー', kind: 'weapon', desc: 'スローインを遠く（最大約36m）まで投げられ、敵陣ではこの選手が投げる' },
  // 気質（kind 'mind'）: その時の状況で、技術・判断の質が上下する（engine/match.js の applyMood）。ビットは後ろに足す
  { id: 'clutch', name: '逆境に強い', kind: 'mind', desc: '負けているとき、プレーの質が上がる（2点差以上で最大）' },
  { id: 'late_hero', name: '終了間際の男', kind: 'mind', desc: '後半の終盤（最後の約1/4）にかけて、プレーの質が上がる' },
  { id: 'big_stage', name: '大舞台に強い', kind: 'mind', desc: '重要な試合ほど、プレーの質が上がる' },
  { id: 'big_stage_weak', name: '大舞台に弱い', kind: 'mind', desc: '短所。重要な試合ほど、プレーの質が下がる' },
  { id: 'inspire', name: '鼓舞する', kind: 'mind', desc: '近くの味方（約20m）のプレーの質を上げる。負けているときは特に' },
  { id: 'body_block', name: '体を張るブロック', kind: 'weapon', desc: '相手のシュートに体を投げ出し、止められる範囲が広い（足・体の届く範囲 +60%）' },
];
export const TRAIT_BIT = Object.fromEntries(TRAITS.map((t, n) => [t.id, 1 << n]));
export const MAX_TRAITS = 4;
