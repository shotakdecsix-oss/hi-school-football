// 2026-04-01をday=0とする、端末の時刻・タイムゾーンに依存しない暦。
export function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
export function daysInMonth(year, month) {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}
export function calendar(day) {
  if (!Number.isSafeInteger(day) || day < 0 || day > 3652500) throw new Error('日数が範囲外です');
  let year = 2026, month = 4, rest = day;
  while (rest >= daysInMonth(year, month)) {
    rest -= daysInMonth(year, month);
    if (++month === 13) { month = 1; year++; }
  }
  return { year, month, date: rest + 1, weekday: (day + 3) % 7, season: month >= 4 ? year : year - 1 };
}
export function dateLabel(day) {
  const d = calendar(day);
  return `${d.year}年${d.month}月${d.date}日（${'日月火水木金土'[d.weekday]}）`;
}
