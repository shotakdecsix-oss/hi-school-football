// 色の上に載せる文字色（--on-accent）。第1段（2026-12-19）では画面から使わない。
// 学校色など背景色（'#rrggbb'）に対し、白と黒のうちコントラスト比が大きいほうを返す。
// 白と黒の比は輝度0.179 で等しくなり、そこでも約4.58 なので、どの色でも 4.5 以上になる（WCAG AA）。
const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrastRatio = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export function onAccent(bg) {
  if (!/^#[0-9a-fA-F]{6}$/.test(bg || '')) return '#FFFFFF';
  return contrastRatio(bg, '#FFFFFF') >= contrastRatio(bg, '#000000') ? '#FFFFFF' : '#000000';
}
