// プレー特性（設計書 5.2）と個人指示。エンジンの入力: teams[k].players[s].traits = [id, …]（0〜4個）・.instr = { stay, shoot, free, mark }。
// 特性は試合の選択や動きを実際に変える（engine/decide.js・brain.js・match.js の m.trt のビット）。順番を変えない（ビットの位置）。
export const TRAITS = [
  { id: 'run_behind', name: '裏へ抜けたがる', kind: 'act', desc: 'ライン裏への走り込みを狙い、前線から裏へ出ていく回数が増える' },
  { id: 'long_shot', name: 'ミドルを狙う', kind: 'act', desc: '遠い位置からでも撃つ（撃つ位置の下限が遠くへ伸びる）' },
  { id: 'one_touch', name: 'ワンタッチ', kind: 'act', desc: '止めずにつなぐ・撃つ選択が増え、その蹴りの誤差も少し小さい' },
  { id: 'hold_ball', name: '持ちすぎる', kind: 'act', desc: '短所。パスより運ぶ（ドリブル）を選びやすい' },
  { id: 'cut_in', name: 'カットイン', kind: 'act', desc: '外から中へ運ぶ・中へ運んでから撃つ選択が増える' },
  { id: 'long_feed', name: 'ロングフィード', kind: 'weapon', desc: '浮き球のパスの質が上がる（ロングキック +3。GK は配球も +3）' },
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
  // 連携の認定（engine/extreme.js・data/combos.js の組）にも使う特性。B90（v60）で playmaker・finisher・press_resist・second_ball、2回目（v61）で link_up・target_man・overlap・switch_play が試合の動きに効く（engine/ の K_TR_PM・K_TR_FN・K_TR_PR・K_TR_SB・K_TR_LU・K_TR_TM/K_TR_TP・K_TR_OV・K_TR_SW）。captain は記録・表示用。ビットは後ろに足す
  { id: 'playmaker', name: 'キラーパス', kind: 'act', desc: '決定的なパスを出す司令塔。裏・前方への決定的なパス（スルーパス・ライン裏へのパス）を選びやすい' },
  { id: 'link_up', name: 'つなぎ役', kind: 'act', desc: '味方の間に入ってつなぐ。保持者のサポートに入りやすく、相手から離れた場所（間）で受ける' },
  { id: 'target_man', name: 'ポストプレー', kind: 'weapon', desc: '前線で受けて起点になる。敵陣では空中の競り合いに強く、寄せられた時のトラップが乱れにくい（受ける時の圧力の影響 −15%）' },
  { id: 'finisher', name: '仕上げ役', kind: 'weapon', desc: '崩しを決めに行く。ゴールに近い（約11m以内、20mまでで弱まる）シュートの誤差が小さい（シュートの精度 +2 相当）' },
  { id: 'overlap', name: 'オーバーラップ', kind: 'act', desc: '外を追い越して攻め上がる（サイドバック）。早い段階から追い越し、遠くからでも、より前（約4m）まで走る' },
  { id: 'switch_play', name: 'サイドチェンジ', kind: 'weapon', desc: '逆サイドへ展開する。横に大きく動かすパス（約22m以上）を選びやすい' },
  { id: 'press_resist', name: 'プレス耐性', kind: 'weapon', desc: '寄せられても外せる。相手に寄せられた時のトラップが乱れにくい（受ける時の圧力の影響 −12%）' },
  { id: 'second_ball', name: 'こぼれ球狙い', kind: 'act', desc: 'こぼれ球（クリア・弾いた球・ブロックの跳ね返りなど）への反応が速い（約0.08秒）' },
  { id: 'captain', name: 'キャプテンシー', kind: 'mind', desc: 'チームをまとめる。記録・表示用で、試合の動きへの効きはない' },
  // E3（SHO 2026-12-06）: 曲げて蹴れる選手だけが意図したカーブ（ボールの回転）をかけられる。能力値にはしない。特性なしの蹴りは回転なし（従来と同じ）。ビットの位置は固定（後ろへ足す）
  { id: 'curve', name: 'カーブ', kind: 'weapon', desc: '曲げて蹴れる。直接FK・CK・クロスで利き足のカーブ（回転）をかけて蹴り、狙いの散らばりが小さい。利き足と逆の向きへ曲げると回転が弱く、ばらつきが大きい' },
];
export const TRAIT_BIT = Object.fromEntries(TRAITS.map((t, n) => [t.id, 1 << n]));
export const MAX_TRAITS = 4;
