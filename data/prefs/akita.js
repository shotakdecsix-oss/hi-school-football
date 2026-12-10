// 秋田の県データ（B92 N6。2026年度男子総体の組合せ表を基準に、合同は1チームで収録）。
// 校名は大会表記を優先。強さ・シード区分・勧誘の中学校名はゲーム用の仮設定。
// 組合せ表19番「国情情報」は試合記録・学校の資料で大館国際情報学院と照合。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['明桜', '秋田', 'private', 8.4, '◎'],
  ['秋田商', '秋田', 'public', 8.1, '◎'],
  ['新屋', '秋田', 'public', 7.9, '○'],
  ['西目', '秋田', 'public', 7.8, '○'],
  ['秋田工', '秋田', 'public', 7.3, '○'],
  ['秋田南', '秋田', 'public', 7.2, '○'],
  ['秋田', '秋田', 'public', 7.1, '○'],
  ['男鹿工', '秋田', 'public', 7, '○'],
  ['大館鳳鳴', '秋田', 'public', 6.6, '△'],
  ['大曲工', '秋田', 'public', 6.5, '△'],
  ['本荘', '秋田', 'public', 6.4, '△'],
  ['角館', '秋田', 'public', 6.3, '△'],
  ['北鷹・能代・大館桂桜合同', '秋田', 'public', 6.1, '△'],
  ['由利工', '秋田', 'public', 6, '△'],
  ['大館国際情報学院', '秋田', 'public', 5.9, '△'],
  ['湯沢', '秋田', 'public', 5.8, '-'],
  ['秋田西', '秋田', 'public', 5.7, '-'],
  ['大曲', '秋田', 'public', 5.6, '-'],
  ['横手', '秋田', 'public', 5.5, '-'],
  ['能代松陽', '秋田', 'public', 5.4, '-'],
  ['秋田高専', '秋田', 'public', 5.3, '-']
];
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['秋田', '能代', '横手', '大館', '男鹿', '湯沢', '鹿角', '由利本荘', '潟上', '大仙', '北秋田', 'にかほ', '仙北', '小坂', '上小阿仁', '藤里', '三種', '八峰', '五城目', '八郎潟', '井川', '大潟', '美郷', '羽後'];
export const PREF = Object.freeze({
  code: 'akita', name: '秋田', region: '東北',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さは仮設定、合同と高専は公立扱い）',
  areas: Object.freeze(['秋田']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-akita-v1',
  regionalCup: Object.freeze({ name: '東北高校新人大会秋田県予選', short: '東北新人予選', source: null }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://fa-akita.net/wp/wp-content/uploads/2026/06/359bd0261020d973e507f678c09a9110.pdf',
    second: 'https://fa-akita.net/16943/',
    schoolName: 'https://kj.odate.school/'
  }),
  unconfirmed: Object.freeze([
    'リーグ構成・日程・強さ・地域大会の県予選名は実在確認前のゲーム用仮設定',
    '県内の地域区分は未収集。勧誘の中学校名はゲーム用に生成し、実在校との重複は未確認'
  ])
});
