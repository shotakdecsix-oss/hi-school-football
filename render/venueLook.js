// 会場の格（5段階）の色。3D（venue.js）と 2D（view2d.js）で共通。見本 docs/design/gemini/19_会場_v1.html。見た目だけ。
// 格の順: 校庭 yard < 専用の土 dirt < 芝 turf < 強豪の本拠地 turf2 < 全国・決勝 pro（どの会場になるかは sim/venue.js）
// 会場の既定の組み合わせ（id → ピッチ・観客席）。ゲーム側は、学校の設備レベルや大会に応じてこの id か { pitch, stands } を渡す
export const VENUES = {
  yard: { pitch: 'dirt', stands: 'school' },   // 校庭: 土のグラウンド。フェンスと校舎
  dirt: { pitch: 'dirt', stands: 'basic' },    // 土のグラウンドに簡易観客席
  turf: { pitch: 'grass', stands: 'basic' },   // 芝のグラウンドに簡易観客席（既定）
  turf2: { pitch: 'grass', stands: 'grand' },  // 芝のグラウンドに立派な観客席
  pro: { pitch: 'pro', stands: 'pro' },        // プロ仕様（決勝・全国大会）
};
export const PITCHES = ['dirt', 'grass', 'pro'];
export const STANDS = ['school', 'basic', 'grand', 'pro'];
export const VENUE_NAMES = { dirt: '土', grass: '芝', pro: 'プロ芝', school: '校庭', basic: '簡易観客席', grand: '立派な観客席' };

export function normVenue(v) {
  const d = typeof v === 'string' ? VENUES[v] : v;
  const base = VENUES.turf;
  return { pitch: PITCHES.includes(d && d.pitch) ? d.pitch : base.pitch, stands: STANDS.includes(d && d.stands) ? d.stands : base.stands };
}

export const LOOKS = {
  yard: { ground: '#6c6a53', base: '#9e825a', worn: '#826742', apron: '#8d7a59', line: '#ece6d2', lineW: 0.16, stripes: 0, crowd: 26, crowdBg: '#6c767c', lamp: 0, puddle: [14, 0.28] },
  dirt: { ground: '#5f684e', base: '#a78b62', worn: '#8c6f48', apron: '#8f7d5d', line: '#f0ead8', lineW: 0.15, stripes: 0, crowd: 90, crowdBg: '#6c767c', lamp: 0.42, puddle: [9, 0.22] },
  turf: { ground: '#395a3d', base: '#2e7c40', alt: '#276e37', worn: '#7a7248', apron: '#266134', line: '#f4f7f3', lineW: 0.135, stripes: 14, crowd: 180, crowdBg: '#58666e', lamp: 0.42, puddle: [5, 0.16] },
  turf2: { ground: '#2b4d37', base: '#287b3e', alt: '#216e35', worn: '#5a733b', apron: '#1b4f30', edge: '#265c3b', line: '#f7faf7', lineW: 0.135, stripes: 16, crowd: 340, crowdBg: '#2c363e', lamp: 0.65, puddle: [2, 0.14] },
  pro: { ground: '#1d3632', base: '#23773c', alt: '#1c6a34', worn: null, apron: '#164034', edge: '#1f4d62', line: '#ffffff', lineW: 0.14, stripes: 20, crowd: 560, crowdBg: '#1f282f', lamp: 0.92, puddle: [0, 0] },
};

// { pitch, stands }（venue.js の normVenue の形）→ 格
export function tierOfVenue({ pitch, stands }) {
  if (pitch === 'pro') return 'pro';
  if (pitch === 'dirt') return stands === 'school' ? 'yard' : 'dirt';
  return stands === 'grand' || stands === 'pro' ? 'turf2' : 'turf';
}
