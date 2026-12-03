// 暦（通算日 clock.day）。1年 = 364日。季の始めからキャンプ21日 → 38節（1節7日）→ オフ。
import { DAYS_PER_YEAR, CAMP_DAYS } from './consts.js';
export const seasonStartDay = (season) => (season - 1) * DAYS_PER_YEAR; // オフ・キャンプの始め
export const openingDay = (season) => seasonStartDay(season) + CAMP_DAYS; // 開幕（第1節の週の始め）
