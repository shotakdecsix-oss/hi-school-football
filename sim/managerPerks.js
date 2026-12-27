// 女性マネージャーの人数で段階的に増える効果（SHO 2026-12-26）。上の段は下の段を含む。費用が払えない月は止まる。
// やる気の下駄（playerMood.js の FMGR_BOOST）はこれとは別に、従来どおり効く。
export const activeManagers = state => state.club.finance?.active === false ? 0 : state.club.fmgr?.n ?? 0;
export const CARE_RECOVERY = 4, CARE_INJURY = 0.8, SUPPORT_GAIN = 1.05;
const SCOUT_GAIN = [25, 34, 50, 100], DISCOVER_RATE = [35, 35, 35, 50];
// 1人〜: ケア（休養の回復が増える・練習と出場のけがが減る）
export const careRecovery = state => activeManagers(state) >= 1 ? CARE_RECOVERY : 0;
export const careInjury = state => activeManagers(state) >= 1 ? CARE_INJURY : 1;
// 2人〜: 分析（対戦相手の偵察が、その日の行動を使わない）
export const freeOpponentScout = state => activeManagers(state) >= 2;
// 3人: 練習サポート（練習の伸び）
export const supportGain = state => activeManagers(state) >= 3 ? SUPPORT_GAIN : 1;
// 入部候補: 視察1回で進む量（100で確定）と、新しい候補が見つかる確率
export const scoutGain = state => SCOUT_GAIN[Math.min(3, activeManagers(state))];
export const discoverRate = state => DISCOVER_RATE[Math.min(3, activeManagers(state))];
export const MANAGER_PERKS = [
  '回復アップ・けが減／視察1回で大きく進む（4回→3回で確定）',
  '対戦相手の偵察が行動を使わない／視察2回で確定',
  '練習の伸びアップ／視察1回で確定・新しい候補が見つかりやすい',
];
