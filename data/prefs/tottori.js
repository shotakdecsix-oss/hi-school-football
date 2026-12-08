// 鳥取の県データ（B92 N3。検証用の実在校名。公開前に B39 でもじる）。
// 出典（取得 2026-12-08）: 第105回全国高校サッカー選手権 鳥取県大会の組合せ、鳥取県サッカー協会の大会情報。本文・表は取り込んでいない。
// 強さ（power）はイメージで、公式の成績ではない。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['米子北高校', '米子', 'private', 9.8, '◎'],
  ['鳥取城北高校', '鳥取', 'private', 8.2, '◎'],
  ['米子東高校', '米子', 'public', 6.8, '○'],
  ['八頭高校', '八頭', 'public', 6.8, '○'],
  ['境高校', '境港', 'public', 6.6, '○'],
  ['米子松蔭高校', '米子', 'private', 6.6, '○'],
  ['鳥取東高校', '鳥取', 'public', 6.2, '△'],
  ['鳥取西高校', '鳥取', 'public', 5.6, '△'],
  ['米子工業高校', '米子', 'public', 5.2, '△'],
  ['米子西高校', '米子', 'public', 5.2, '△'],
  ['米子工業高等専門学校', '米子', 'public', 5.0, '-'],
  ['境港総合技術高校', '境港', 'public', 5.0, '-'],
  ['鳥取工業高校', '鳥取', 'public', 4.8, '-'],
  ['鳥取商業高校', '鳥取', 'public', 4.6, '-'],
  ['鳥取敬愛高校', '鳥取', 'private', 4.8, '-'],
  ['倉吉東高校', '倉吉', 'public', 4.8, '-'],
  ['倉吉北高校', '倉吉', 'private', 4.6, '-'],
  ['鳥取中央育英高校', '倉吉', 'public', 4.6, '-'],
  ['倉吉総合産業高校', '倉吉', 'public', 4.4, '-']
];
const AREAS = ['鳥取', '米子', '倉吉', '境港', '八頭'];
// 勧誘の中学校名（地名＋架空の語。実在の中学校名との照合は未了）
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['鳥取', '米子', '倉吉', '境港', '岩美', '若桜', '智頭', '八頭', '三朝', '湯梨浜', '琴浦', '北栄', '日吉津', '大山', '南部', '伯耆', '日南', '日野', '江府', '青谷', '気高', '河原', '淀江', '関金'];
export const PREF = Object.freeze({
  code: 'tottori', name: '鳥取', region: '中国',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)), schoolsNote: '検証用の実在校名（強さはイメージ・未照合）',
  areas: Object.freeze(AREAS),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((t, i) => `${t}${STEMS[i]}中学校`)),
  profile: 'pref-tottori-v1',
  // 新人戦の上位が出る地域大会の県予選（名前は仮置き・未確認）。大会コードは winterKanto のまま
  regionalCup: Object.freeze({ name: '中国高校新人大会県予選', short: '中国新人予選', source: 'https://www.juniorsoccer-news.com/post-1960693' }),
  sources: Object.freeze({
    fetched: '2026-12-08',
    draw: 'https://www.juniorsoccer-news.com/post-1960693',
    association: 'https://www.fa-tottori.com/?cat=3'
  }),
  unconfirmed: Object.freeze([
    '学校一覧（19チーム。略称「境総合」は境港総合技術高校と推定。協会の記載の出場20校との差1は未確認）',
    '強さ（イメージ）',
    '県U-18リーグの段、総体・新人戦の形式と日程、地域大会の名前（仮置き）',
    '勧誘の中学校名と実在校の重複'
  ])
});
