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
];
export const TRAIT_BIT = Object.fromEntries(TRAITS.map((t, n) => [t.id, 1 << n]));
export const MAX_TRAITS = 4;
