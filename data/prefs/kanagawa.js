// 神奈川の県データ（B92）。値は既存のファイルを参照するだけ（複製しない。神奈川の結果を変えないため）。
// 大会の構成は sim/seasonProfile.js の KANAGAWA_REAL（構成ID kanagawa-real178-v1 のまま）。
import { REAL_SCHOOLS, REAL_SCHOOLS_NOTE } from '../real-schools.js';
import { JUNIOR_SCHOOL_NAMES } from '../junior-school-names.js';

export const PREF = Object.freeze({
  code: 'kanagawa', name: '神奈川', region: '関東',
  schools: REAL_SCHOOLS, schoolsNote: REAL_SCHOOLS_NOTE, // [校名, 地域, 公私, power, シード種別]
  // 地域（実在校の地域・仮の校名・架空校名の地名）。2026-11-16 照合済み（sim/schoolNames.js）
  areas: Object.freeze(['横浜', '川崎', '横須賀', '藤沢', '相模原', '小田原']),
  placeMaterials: 'data/kanagawa-place-materials.json', // 市町村（校名用の地名素材。いまは未使用）
  juniorSchoolNames: JUNIOR_SCHOOL_NAMES, // 勧誘の中学校名
  profile: 'kanagawa-real178-v1', // 新規開始の大会の構成ID
  // 新人戦の上位が出る地域大会（大会コードは保存との互換のため winterKanto のまま）
  regionalCup: Object.freeze({ name: '冬の関東大会県予選', short: '冬の関東予選',
    source: 'https://kanagawa-fa.gr.jp/wp-content/uploads/2026/04/r08_keikaku.pdf?20260406=' }),
  unconfirmed: Object.freeze(['参加チーム数（組合せ表の177チームのほかは未照合）'])
});
