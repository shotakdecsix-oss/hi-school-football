// iPhone の横向きは左右の両方に安全領域が返る。ノッチのある側が分かるときは <html data-notch="left|right"> を付け、
// 反対側を使えるようにする（CSS は ui/tokens.css）。分からないとき・縦向き・iPhone 以外は何も付けない（両側のまま）。
export function notchSide(win) {
  if (!/iPhone|iPod/.test(win.navigator?.userAgent || '')) return null;
  const angle = typeof win.orientation === 'number' ? win.orientation : win.screen?.orientation?.angle;
  // 90 = 端末の上が左（ノッチが左）。-90 / 270 = 右
  return angle === 90 ? 'left' : angle === -90 || angle === 270 ? 'right' : null;
}
export function installSafeSide(win = window, root = document.documentElement) {
  const apply = () => {
    const side = notchSide(win);
    if (side) root.dataset.notch = side; else delete root.dataset.notch;
  };
  // 向きを変えた直後は値が古いことがあるので、少し待ってもう一度読む
  const update = () => { apply(); win.setTimeout(apply, 300); };
  apply();
  for (const type of ['orientationchange', 'resize', 'pageshow', 'focus']) win.addEventListener(type, update);
  win.screen?.orientation?.addEventListener?.('change', update);
}
