// 青森の県データ（B92 N6。検証用の実在校名。公開前に B39 でもじる）。
// 2026年度の男子総体の組合せを基準に、合同は1チームで収録。強さ・シード区分はゲーム用の目安。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['青森山田高校', '青森', 'private', 9.4, '◎'],
  ['八戸学院野辺地西高校', '青森', 'private', 8.4, '◎'],
  ['八戸学院光星高校', '青森', 'private', 8.1, '○'],
  ['弘前実業高校', '青森', 'public', 7.9, '○'],
  ['三本木高校', '青森', 'public', 7.8, '○'],
  ['八戸工業大学第一高校', '青森', 'private', 7.6, '○'],
  ['向陵高校', '青森', 'private', 7.5, '○'],
  ['三本木農業恵拓高校', '青森', 'public', 7.4, '○'],
  ['青森東高校', '青森', 'public', 7.3, '△'],
  ['青森北高校', '青森', 'public', 7.2, '△'],
  ['八戸高校', '青森', 'public', 7.1, '△'],
  ['東奥義塾高校', '青森', 'private', 7, '△'],
  ['弘前中央高校', '青森', 'public', 6.9, '△'],
  ['弘前高校', '青森', 'public', 6.8, '△'],
  ['八戸東高校', '青森', 'public', 6.7, '△'],
  ['八戸北高校', '青森', 'public', 6.6, '△'],
  ['三沢高校', '青森', 'public', 6.5, '△'],
  ['青森南高校', '青森', 'public', 6.4, '△'],
  ['弘前工業高校', '青森', 'public', 6.3, '△'],
  ['青森工業高校', '青森', 'public', 6.2, '△'],
  ['五所川原高校', '青森', 'public', 6.1, '-'],
  ['五所川原農林高校', '青森', 'public', 6, '-'],
  ['八戸西高校', '青森', 'public', 5.9, '-'],
  ['八戸工業高校', '青森', 'public', 5.8, '-'],
  ['田名部・むつ工業・大湊合同', '青森', 'public', 5.7, '-'],
  ['青森高校', '青森', 'public', 5.6, '-'],
  ['弘前南高校', '青森', 'public', 5.5, '-'],
  ['八戸工業大学第二高校', '青森', 'private', 5.4, '-'],
  ['東奥学園高校', '青森', 'private', 5.3, '-'],
  ['木造高校', '青森', 'public', 5.2, '-'],
  ['十和田工業高校', '青森', 'public', 5.1, '-'],
  ['三沢商業・六ヶ所合同', '青森', 'public', 5, '-'],
  ['青森西高校', '青森', 'public', 4.9, '-'],
  ['青森商業高校', '青森', 'public', 4.8, '-'],
  ['五所川原工科高校', '青森', 'public', 4.7, '-'],
  ['八戸水産・名久井農業・八戸聖ウルスラ学院合同', '青森', 'public', 4.6, '-']
];
// 勧誘の中学校名（地名＋架空の語）。
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['八戸', '青森', '弘前', '十和田', '三沢', 'むつ', '五所川原', '黒石', '平川', 'つがる', '三戸', '五戸', '南部', '田子', '階上', '野辺地', '七戸', '六戸', '横浜', '六ヶ所', '鰺ヶ沢', '深浦', '藤崎', '大鰐'];
export const PREF = Object.freeze({
  code: 'aomori', name: '青森', region: '東北',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さはイメージ。合同は公立扱い）',
  areas: Object.freeze(['青森']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-aomori-v1',
  regionalCup: Object.freeze({ name: '東北高校新人大会青森県予選', short: '東北新人予選', source: 'https://www.aomori-fa.jp/category/committee/all-committee/highschool/' }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://kouryo-high-school.com/wp-content/uploads/2026/05/d78fb36958d56689f36dc7021a332b45.pdf',
    second: 'https://koukou-soccer.jp/score/6/',
    schoolRegister: 'https://www.pref.aomori.lg.jp/soshiki/kyoiku/e-seisaku/kou01.html'
  }),
  unconfirmed: Object.freeze([
    '県内の地域区分（全校を県名で登録）・勧誘の中学校名と実在校の重複',
    'リーグの段・組、県大会の形式・日程、地域大会の県予選の表示名はゲーム用の仮設定'
  ])
});
