// 自由なフォーメーション（段1）の測定用の配置（data/shape.js の shape）。tools/shapecmp.js・calib.js・freeze.js が使う（環境変数 SHAPE。配置の役割は環境変数 ROLES）。
export const SHAPESET = {
  '2back': [[0.03, 0], [0.2, -0.3], [0.2, 0.3], [0.4, -0.8], [0.4, -0.27], [0.4, 0.27], [0.4, 0.8], [0.6, -0.3], [0.6, 0.3], [0.75, -0.25], [0.75, 0.25]], // 2-4-2-2
  '2-3-2-2-1': [[0.03, 0], [0.18, -0.3], [0.18, 0.3], [0.34, -0.6], [0.34, 0], [0.34, 0.6], [0.48, -0.35], [0.48, 0.35], [0.62, -0.6], [0.62, 0.6], [0.77, 0]],
  '3-3-1-3': [[0.03, 0], [0.18, -0.45], [0.16, 0], [0.18, 0.45], [0.38, -0.6], [0.38, 0], [0.38, 0.6], [0.56, 0], [0.74, -0.6], [0.77, 0], [0.74, 0.6]],
  'back1': [[0.03, 0], [0.25, 0], [0.45, -0.8], [0.45, -0.3], [0.45, 0.3], [0.45, 0.8], [0.62, -0.6], [0.62, 0], [0.62, 0.6], [0.77, -0.25], [0.77, 0.25]], // 後ろ1人（1-4-3-2）
  'front6': [[0.03, 0], [0.2, -0.3], [0.2, 0.3], [0.4, -0.3], [0.4, 0.3], [0.72, -0.85], [0.72, -0.5], [0.75, -0.17], [0.75, 0.17], [0.72, 0.5], [0.72, 0.85]], // 前線6人（2-2-6）
  'sweeper': [[0.03, 0], [0.09, 0], [0.19, -0.35], [0.19, 0.35], [0.3, -0.85], [0.3, 0.85], [0.42, -0.32], [0.4, 0], [0.44, 0.32], [0.72, -0.2], [0.72, 0.2]], // スイーパー風（深い位置に1人＋3バック＋WB）
};
// 環境変数 SHAPE の値 → 入力 teams[k] に足す。'auto:<陣形>' = その陣形の位置で、表は手書きでなく自動（生成）の表。それ以外は SHAPESET の名前
import * as S from '../data/shape.js';
export function applyShape(team, spec) {
  if (!spec) return team;
  if (spec.startsWith('auto:')) { const f = spec.slice(5); team.formation = f; team.shape = S.formationShape(f); team.zones = S.genZones(S.shapeForm(team.shape)); return team; }
  if (!SHAPESET[spec]) throw new Error('SHAPE が不明: ' + spec);
  team.shape = SHAPESET[spec].map((p) => p.slice()); return team;
}
// 環境変数 ROLES の値 → 配置（shape）のチームの roles（B2′。番号は shape の順番）。'5=WG,8=SMF' の形か、'front'（サイドは WG・中央は CF。全員を前の役割へ）・'back'（サイドは SB・中央は DM）。GK・CB は固定なので触らない
import { shapeSlots } from '../data/roles.js';
import { shapeRoleZones } from '../engine/zones.js';
// 環境変数 ROLEZ=1: 役割に合わせて表も役割らしくずらす（層3 L3-1 の雛形 shapeRoleZones。エンジンは自動では使わない＝画面の「役割らしく」の模擬）
export function applyRoles(team, spec) {
  if (!spec) return team;
  if (team.shape === undefined) throw new Error('ROLES は SHAPE（配置）のチームだけ');
  const roles = {};
  if (spec === 'front' || spec === 'back') { const S = shapeSlots(team.shape); for (let s = 1; s <= 10; s++) if (S[s].kind !== 'fixed') roles[s] = spec === 'front' ? (S[s].kind === 'side' ? 'WG' : 'CF') : (S[s].kind === 'side' ? 'SB' : 'DM'); }
  else for (const a of spec.split(',')) { const [k, r] = a.split('='); roles[k] = r; }
  team.roles = roles;
  if (process.env.ROLEZ === '1') team.zones = shapeRoleZones(team.shape, team.zones, roles);
  return team;
}
