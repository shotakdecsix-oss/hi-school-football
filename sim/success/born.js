// 卒業生の生年月日を、通算日 0 で age 歳になるように移す（サクセスとプロモードで共有）。
import { calendar, dayFromDate } from '../clock.js';

export const ageOn = (born, day) => Math.floor((day - born) / 365.25);
// 月日はそのまま、通算日 0（2026-04-01）で age 歳になる年へ移す。
export function bornFor(born, age) {
  const { month, date } = calendar(born + 146097); // 400年先は同じ月日（calendar は負の日を扱わない）
  const year = 2026 - age - (month > 4 || month === 4 && date > 1 ? 1 : 0);
  let day = dayFromDate(year, month, month === 2 && date === 29 ? 28 : date);
  while (ageOn(day, 0) < age) day--; // 年齢は 365.25 日で数えるので、4月1日ごろの誕生日は1〜2日ずれる
  while (ageOn(day, 0) > age) day++;
  return day;
}
