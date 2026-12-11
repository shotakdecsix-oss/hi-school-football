// 石川の県データ（B92 N6。2026年度男子総体の組合せ表を基準に、合同は1チームで収録）。
// 校名は大会表記を優先。強さ・シード区分・勧誘の中学校名はゲーム用の仮設定。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['鵬学園', '石川', 'private', 8.8, '◎'],
  ['金沢学院', '石川', 'private', 8.7, '◎'],
  ['星稜', '石川', 'private', 8.5, '○'],
  ['遊学館', '石川', 'private', 8.2, '○'],
  ['日本航空石川', '石川', 'private', 8, '○'],
  ['金沢泉丘', '石川', 'public', 7.8, '○'],
  ['金沢', '石川', 'private', 7.7, '○'],
  ['金沢桜丘', '石川', 'public', 7.5, '○'],
  ['小松大谷', '石川', 'private', 7.4, '△'],
  ['金沢龍谷', '石川', 'private', 7.3, '△'],
  ['石川県工', '石川', 'public', 7.2, '△'],
  ['金沢伏見', '石川', 'public', 7.1, '△'],
  ['金沢西', '石川', 'public', 7, '△'],
  ['小松', '石川', 'public', 6.9, '△'],
  ['小松工業', '石川', 'public', 6.8, '△'],
  ['羽咋工業', '石川', 'public', 6.7, '-'],
  ['飯田', '石川', 'public', 6.6, '-'],
  ['石川高専', '石川', 'public', 6.5, '-'],
  ['金沢二水', '石川', 'public', 6.4, '-'],
  ['北陸学院', '石川', 'private', 6.3, '-'],
  ['大聖寺', '石川', 'public', 6.2, '-'],
  ['金沢市工', '石川', 'public', 6.1, '-'],
  ['野々市明倫', '石川', 'public', 6, '-'],
  ['羽咋', '石川', 'public', 5.9, '-'],
  ['金沢北陵', '石川', 'public', 5.85, '-'],
  ['小松明峰', '石川', 'public', 5.8, '-'],
  ['七尾', '石川', 'public', 5.7, '-'],
  ['内灘', '石川', 'public', 5.6, '-'],
  ['小松市立', '石川', 'public', 5.5, '-'],
  ['金沢商業', '石川', 'public', 5.4, '-'],
  ['金沢錦丘', '石川', 'public', 5.3, '-'],
  ['寺井・松任・津幡合同', '石川', 'public', 5.2, '-'],
  ['鹿西', '石川', 'public', 5.15, '-'],
  ['翠星', '石川', 'public', 5, '-'],
  ['輪島', '石川', 'public', 4.9, '-']
];
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['金沢', '小松', '七尾', '輪島', '珠洲', '加賀', '羽咋', 'かほく', '白山', '能美', '野々市', '川北', '津幡', '内灘', '志賀', '宝達志水', '中能登', '穴水', '能登', '松任', '寺井', '大聖寺', '山中', '鶴来'];
export const PREF = Object.freeze({
  code: 'ishikawa', name: '石川', region: '北信越',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さは仮設定、合同と高専は公立扱い）',
  areas: Object.freeze(['石川']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-ishikawa-v1',
  regionalCup: Object.freeze({ name: '北信越高校新人大会石川県予選', short: '北信越新人予選', source: null }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://soccer-u18.ishikawa.jp/r08soutai/r08soutai.pdf',
    second: 'https://soccer-u18.ishikawa.jp/soutai.html'
  }),
  unconfirmed: Object.freeze([
    'リーグ構成・日程・強さ・地域大会の県予選名は実在確認前のゲーム用仮設定',
    '県内の地域区分は未収集。勧誘の中学校名はゲーム用に生成し、実在校との重複は未確認'
  ])
});
