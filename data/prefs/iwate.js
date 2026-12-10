// 岩手の県データ（B92 N6。検証用の実在校名。公開前に B39 でもじる）。
// 2026年度の男子総体の組合せを基準に、合同は1チームで収録。強さ・シード区分はゲーム用の目安。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['専修大学北上高校', '岩手', 'private', 8.8, '◎'],
  ['遠野高校', '岩手', 'public', 8.3, '◎'],
  ['花巻東高校', '岩手', 'private', 8.1, '○'],
  ['盛岡誠桜高校', '岩手', 'private', 8, '○'],
  ['盛岡大学附属高校', '岩手', 'private', 7.9, '○'],
  ['盛岡商業高校', '岩手', 'public', 7.8, '○'],
  ['盛岡市立高校', '岩手', 'public', 7.7, '○'],
  ['江南義塾盛岡高校', '岩手', 'private', 7.5, '○'],
  ['盛岡第一高校', '岩手', 'public', 7.2, '△'],
  ['南昌みらい高校', '岩手', 'public', 7.1, '△'],
  ['水沢高校', '岩手', 'public', 7, '△'],
  ['黒沢尻北高校', '岩手', 'public', 6.9, '△'],
  ['盛岡北高校', '岩手', 'public', 6.8, '△'],
  ['盛岡中央高校', '岩手', 'private', 6.7, '△'],
  ['一関第一高校', '岩手', 'public', 6.6, '△'],
  ['水沢工業高校', '岩手', 'public', 6.5, '△'],
  ['久慈高校', '岩手', 'public', 6.4, '△'],
  ['盛岡第三高校', '岩手', 'public', 6.3, '△'],
  ['一関第二高校', '岩手', 'public', 6.2, '△'],
  ['花巻南高校', '岩手', 'public', 6.1, '△'],
  ['北上翔南高校', '岩手', 'public', 6, '-'],
  ['一関工業高校', '岩手', 'public', 5.9, '-'],
  ['盛岡第四高校', '岩手', 'public', 5.8, '-'],
  ['花巻北高校', '岩手', 'public', 5.7, '-'],
  ['宮古高校', '岩手', 'public', 5.6, '-'],
  ['高田高校', '岩手', 'public', 5.5, '-'],
  ['岩手高校', '岩手', 'private', 5.4, '-'],
  ['盛岡農業高校', '岩手', 'public', 5.3, '-'],
  ['千厩高校', '岩手', 'public', 5.2, '-'],
  ['久慈翔北高校', '岩手', 'public', 5.1, '-'],
  ['花北青雲高校', '岩手', 'public', 5, '-'],
  ['福岡・北桜・葛巻合同', '岩手', 'public', 4.9, '-'],
  ['釜石・宮古商工・岩泉・大槌・大船渡合同', '岩手', 'public', 4.8, '-'],
  ['一関工業高等専門学校', '岩手', 'public', 4.7, '-']
];
// 勧誘の中学校名（地名＋架空の語）。
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['盛岡', '滝沢', '花巻', '北上', '遠野', '奥州', '一関', '宮古', '釜石', '大船渡', '陸前高田', '久慈', '二戸', '八幡平', '雫石', '矢巾', '紫波', '金ケ崎', '平泉', '住田', '大槌', '山田', '岩泉', '葛巻'];
export const PREF = Object.freeze({
  code: 'iwate', name: '岩手', region: '東北',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さはイメージ。合同は公立扱い）',
  areas: Object.freeze(['岩手']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-iwate-v1',
  regionalCup: Object.freeze({ name: '東北高校新人大会岩手県予選', short: '東北新人予選', source: 'https://www.fa-iwate.com/tournament-event-workshop/second/' }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://www.fa-iwate.com/documents/26/26_ken_2_kousoutai_sche.pdf',
    second: 'https://koukou-soccer.jp/score/7/',
    schoolRegister: 'https://www2.iwate-ed.jp/',
    privateSchools: 'https://www.pref.iwate.jp/kyouikubunka/kyouiku/shigaku/1006747/index.html'
  }),
  unconfirmed: Object.freeze([
    '県内の地域区分（全校を県名で登録）・勧誘の中学校名と実在校の重複',
    'リーグの段・組、県大会の形式・日程、地域大会の県予選の表示名はゲーム用の仮設定'
  ])
});
