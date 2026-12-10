// 福井の県データ（B92 N6。2026年度男子総体の組合せ表を基準に、合同は1チームで収録）。
// 校名は大会表記を優先。強さ・シード区分・勧誘の中学校名はゲーム用の仮設定。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['丸岡高校', '福井', 'public', 9, '◎'],
  ['福井商業高校', '福井', 'public', 8.2, '◎'],
  ['福井工大福井高校', '福井', 'private', 8, '○'],
  ['北陸高校', '福井', 'private', 7.8, '○'],
  ['敦賀気比高校', '福井', 'private', 7.5, '○'],
  ['坂井高校', '福井', 'public', 7.3, '○'],
  ['武生高校', '福井', 'public', 7.2, '○'],
  ['武生商工高校', '福井', 'public', 7.1, '○'],
  ['敦賀高校', '福井', 'public', 7, '△'],
  ['啓新高校', '福井', 'private', 6.9, '△'],
  ['金津高校', '福井', 'public', 6.8, '△'],
  ['三国高校', '福井', 'public', 6.7, '△'],
  ['鯖江高校', '福井', 'public', 6.6, '△'],
  ['若狭高校', '福井', 'public', 6.5, '△'],
  ['美方高校', '福井', 'public', 6.4, '△'],
  ['福井工業高等専門学校', '福井', 'public', 6.3, '-'],
  ['藤島高校', '福井', 'public', 6.2, '-'],
  ['高志高校', '福井', 'public', 6.1, '-'],
  ['羽水高校', '福井', 'public', 6, '-'],
  ['勝山高校', '福井', 'public', 5.9, '-'],
  ['大野高校', '福井', 'public', 5.8, '-'],
  ['福井農林高校', '福井', 'public', 5.7, '-'],
  ['敦賀工業高校', '福井', 'public', 5.6, '-'],
  ['丹生高校', '福井', 'public', 5.5, '-'],
  ['科学技術高校', '福井', 'public', 5.4, '-'],
  ['奥越明成高校', '福井', 'public', 5.3, '-']
];
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['福井', '敦賀', '小浜', '大野', '勝山', '鯖江', 'あわら', '越前', '坂井', '永平寺', '池田', '南越前', '美浜', '高浜', 'おおい', '若狭', '丸岡', '三国', '金津', '武生', '今立', '松岡', '上志比', '河野'];
export const PREF = Object.freeze({
  code: 'fukui', name: '福井', region: '北信越',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さは仮設定、高専は公立扱い）',
  areas: Object.freeze(['福井']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-fukui-v1',
  regionalCup: Object.freeze({ name: '北信越高校新人大会福井県予選', short: '北信越新人予選', source: null }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://www.fukui-fa.com/main/wp-content/uploads/2026/06/0607-kekka.pdf'
  }),
  unconfirmed: Object.freeze([
    'リーグ構成・日程・強さ・地域大会の県予選名は実在確認前のゲーム用仮設定',
    '県内の地域区分は未収集。勧誘の中学校名はゲーム用に生成し、実在校との重複は未確認'
  ])
});
