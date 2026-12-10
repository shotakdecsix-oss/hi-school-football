// 山形の県データ（B92 N6。2026年度男子総体の組合せ表を基準に、合同は1チームで収録）。
// 校名は大会表記を優先。強さ・シード区分・勧誘の中学校名はゲーム用の仮設定。
// [校名, 地域, 'private'|'public', power, cls]
export const SCHOOLS = [
  ['山形明正', '山形', 'private', 8.6, '◎'],
  ['山形中央', '山形', 'public', 8.2, '◎'],
  ['米沢中央', '山形', 'private', 7.9, '○'],
  ['日大山形', '山形', 'private', 7.8, '○'],
  ['東海大山形', '山形', 'private', 7.6, '○'],
  ['羽黒', '山形', 'private', 7.5, '○'],
  ['鶴岡東', '山形', 'private', 7.3, '○'],
  ['山形城北', '山形', 'private', 7.2, '○'],
  ['山形商業', '山形', 'public', 7, '△'],
  ['山形東', '山形', 'public', 6.9, '△'],
  ['米沢東', '山形', 'public', 6.8, '△'],
  ['山形南', '山形', 'public', 6.7, '△'],
  ['米沢興譲館', '山形', 'public', 6.6, '△'],
  ['酒田光陵', '山形', 'public', 6.5, '△'],
  ['酒田南', '山形', 'private', 6.4, '△'],
  ['長井', '山形', 'public', 6.3, '-'],
  ['致道館', '山形', 'public', 6.2, '-'],
  ['山形工業', '山形', 'public', 6.1, '-'],
  ['酒田東', '山形', 'public', 6, '-'],
  ['鶴岡中央', '山形', 'public', 5.9, '-'],
  ['上山明新館', '山形', 'public', 5.8, '-'],
  ['新庄東', '山形', 'private', 5.7, '-'],
  ['東桜学館', '山形', 'public', 5.6, '-'],
  ['創学館', '山形', 'private', 5.5, '-']
];
const STEMS = ['蒼帆', '翠帆', '晴帆', '瑞帆', '風嶺', '光嶺', '碧嶺', '凪嶺', '蒼凪', '翠凪', '陽凪', '晴凪', '瑞岳', '晴岳', '光岳', '碧岳', '蒼陵', '晴陵', '瑞陵', '風杜', '碧杜', '晴杜', '瑞杜', '光汐'];
const TOWNS = ['山形', '米沢', '鶴岡', '酒田', '新庄', '寒河江', '上山', '村山', '長井', '天童', '東根', '尾花沢', '南陽', '山辺', '中山', '河北', '西川', '朝日', '大江', '大石田', '高畠', '川西', '白鷹', '庄内'];
export const PREF = Object.freeze({
  code: 'yamagata', name: '山形', region: '東北',
  schools: Object.freeze(SCHOOLS.map(Object.freeze)),
  schoolsNote: '検証用の実在校名（強さは仮設定）',
  areas: Object.freeze(['山形']),
  placeMaterials: null,
  juniorSchoolNames: Object.freeze(TOWNS.map((town, i) => `${town}${STEMS[i]}中学校`)),
  profile: 'pref-yamagata-v1',
  regionalCup: Object.freeze({ name: '東北高校新人大会山形県予選', short: '東北新人予選', source: null }),
  sources: Object.freeze({
    fetched: '2026-12-10',
    first: 'https://www.goalnote.net/detail-standings-tournament.php?tid=18989',
    second: 'https://www.pweb.jp/taikai/taikaidata2026/20266soutai-kumiawase-soccer-m.pdf',
    teamList: 'https://www.goalnote.net/detail-team.php?tid=18989'
  }),
  unconfirmed: Object.freeze([
    'リーグ構成・日程・強さ・地域大会の県予選名は実在確認前のゲーム用仮設定',
    '県内の地域区分は未収集。勧誘の中学校名はゲーム用に生成し、実在校との重複は未確認'
  ])
});
