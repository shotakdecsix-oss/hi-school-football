// Jリーグモード（B109）のクラブ表。名前は実名（SHO 2026-12-09）。ロゴ・エンブレム・実在の選手は使わない。
// 中身は進路先の表（data/destinations.js・2026-11-22 時点）をそのまま使う。そこにある通り「正確な所属リーグではない」（現在の所属は未確認）。
// 公開前の置き換え対象（指摘台帳 B39）。並びは [J1, J2, J3] の順に20クラブずつ。色は data/clubColors.js の clubKit。
import { J1, J2, J3 } from './destinations.js';
export const PRO_DIVISIONS = [J1, J2, J3];
export const CLUB_DATA_DATE = '2026-11-22'; // クラブの所属の時点（画面の「？」に出す）
