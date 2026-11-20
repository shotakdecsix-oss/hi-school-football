// 3D描画の見た目の設定（色・ユニフォーム・ライト・カメラ・画質）。
// 見た目を変えるときはここだけ触ればよい（view3d.js の動きの部分は触らない）。
import { HL, HW } from '../engine/consts.js';

export const THEME = {
  bg: '#0a1a13',            // 背景の色
  ground: '#1b4a2b',        // ピッチの外の地面
  turf: ['#318c40', '#2a7c38'], // 芝の縞（2色）
  line: '#f4f7ee',          // ライン
  // [赤（チーム0）, 青（チーム1）]。shirt=シャツ・shorts=パンツ・socks=ソックス
  kit: [
    { shirt: '#e8453c', shorts: '#f2f2f2', socks: '#e8453c' },
    { shirt: '#3b7bf0', shorts: '#f2f2f2', socks: '#3b7bf0' },
  ],
  gk: [
    { shirt: '#ffd60a', shorts: '#222222', socks: '#ffd60a' },
    { shirt: '#6fdc4a', shorts: '#222222', socks: '#6fdc4a' },
  ],
  referee: { shirt: '#1c1c1c', shorts: '#1c1c1c', socks: '#1c1c1c' }, // 審判（見た目だけ）
  skin: ['#f1c9a5', '#d9a577', '#b57d54'], // 選手ごとに番号で割り当て
  hair: ['#2a2018', '#4b3321', '#111111', '#7a5a2a'],
  ball: '#ffffff', ballSpot: '#222222',
  ballScale: 1.8,           // ボールの見やすさのための拡大（実物は半径0.11m）
  mark: '#ffe600',          // ボールを持つ選手の輪
  pick: '#5ad1ff',          // 選んだ選手の輪
  post: '#f4f4f4', net: 0.55, // ゴールポストの色・ネットの濃さ
  crowd: ['#c9d2d8', '#e8453c', '#3b7bf0', '#f2c230', '#8fa3ad', '#ffffff'],
  light: { sky: '#ffffff', ground: '#3a5a44', hemi: 1.0, sun: '#ffffff', sunI: 0.75, sunPos: [-30, 60, 25] },
};

// 画質（Fire HD 8 Plus は 0 から。実機のFPSを見て上げる）
// joints: 人形の関節（0=なし・1=膝・2=膝と肘）。描画の数が増えるので、画質の低いほうは減らす
export const QUALITY = [
  { name: '低', pr: 1, aa: false, tex: 1024, stands: false, joints: 0 },
  { name: '中', pr: 1.5, aa: false, tex: 2048, stands: true, joints: 1 },
  { name: '高', pr: 2, aa: true, tex: 2048, stands: true, joints: 2 },
];

// カメラ。引数 T=ボールをならした位置（x=長辺・z=短辺）、s.end=いまボールのある側のゴール（±1）、
// s.me=目線の選手 {x, z, h}（h=体の向き。向きは (cos h, sin h) が (x, z) 方向）。
// 返す値: 位置(px,py,pz)・見る点(lx,ly,lz)・縦の画角 fov（度）。単位はm。
// fp:true は一人称（指のドラッグで首を振る・ピンチで画角）。false は見る点を中心に回る（ドラッグで回る・ピンチで寄る）。
export const CAMERAS = [
  { id: 'auto', name: '自動（演出）', rig: (T) => ({ px: T.x, py: 30, pz: HW + 24, lx: T.x, ly: 0, lz: T.z * 0.6, fov: 40 }) }, // 基本は中継。シュートでゴール裏・得点で得点者の追従に切り替わる（view3d.js の auto）
  { id: 'tv', name: '中継', rig: (T) => ({ px: T.x, py: 30, pz: HW + 24, lx: T.x, ly: 0, lz: T.z * 0.6, fov: 40 }) },
  { id: 'high', name: '俯瞰', rig: (T) => ({ px: T.x, py: 56, pz: T.z * 0.3 + 16, lx: T.x, ly: 0, lz: T.z * 0.3, fov: 40 }) },
  { id: 'low', name: 'サイド低', rig: (T) => ({ px: T.x, py: 3.2, pz: HW + 3, lx: T.x, ly: 1, lz: T.z * 0.5, fov: 62 }) },
  // ゴール裏: ゴールの後ろ 13m・高さ 9m から、ボールとゴールの間（ボール寄り）を見る。近すぎるとゴール脇のボールが端に寄りゴール枠に隠れるので少し引く
  { id: 'goal', name: 'ゴール裏', rig: (T, s) => ({ px: s.end * (HL + 13), py: 9, pz: T.z * 0.3, lx: T.x + (s.end * HL - T.x) * 0.3, ly: 0.8, lz: T.z * 0.65, fov: 48 }) },
  { id: 'diag', name: '斜め', rig: (T) => ({ px: T.x + 30, py: 20, pz: T.z * 0.5 + 34, lx: T.x - 4, ly: 0, lz: T.z * 0.6, fov: 40 }) },
  { id: 'full', name: '全景', rig: () => ({ px: 0, py: 40, pz: 50, lx: 0, ly: 0, lz: 0, fov: 56 }) },
  // 監督目線: 赤（チーム0）のベンチ前（タッチライン際・中央付近）から、ボールを見る
  { id: 'coach', name: '監督', fp: true, rig: (T) => ({ px: 6, py: 2.1, pz: HW + 3, lx: T.x, ly: 1, lz: T.z, fov: 52 }) },
  // 選手目線: 選んだ選手（選んでいなければボールを持つ選手）の目の高さから、体の向きへ
  { id: 'player', name: '選手目線', fp: true, rig: (T, s) => ({ px: s.me.x + Math.cos(s.me.h) * 0.2, py: 1.65, pz: s.me.z + Math.sin(s.me.h) * 0.2, lx: s.me.x + Math.cos(s.me.h) * 12, ly: 1.25, lz: s.me.z + Math.sin(s.me.h) * 12, fov: 78 }) },
  // 選手の後ろから追う（三人称）
  { id: 'chase', name: '選手追従', rig: (T, s) => ({ px: s.me.x - Math.cos(s.me.h) * 5.5, py: 2.7, pz: s.me.z - Math.sin(s.me.h) * 5.5, lx: s.me.x + Math.cos(s.me.h) * 8, ly: 1, lz: s.me.z + Math.sin(s.me.h) * 8, fov: 55 }) },
];
