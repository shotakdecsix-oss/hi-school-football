// 47都道府県の一覧（B92 全国化。常に読む）。詳細データ（学校一覧など）は detail:true の県だけ data/prefs/<code>.js にあり、sim/prefs.js の loadPref で読む。
// 出場枠は年度つき。総体の枠は年度と開催県で変わる。県の参加チーム数は未確認（null）。
// top: 全国大会の代表を決める上位校 [校名, power]（N4 で入れる。今は空）。
export const REGIONS = ['北海道','東北','関東','北信越','東海','関西','中国','四国','九州'];
export const QUOTA_SOURCES = {
  championship: { year: 2026, total: 48, note: '各都道府県1（東京都だけ2）',
    src: ['https://www.footballchannel.jp/?p=1057697', 'https://www.footballchannel.jp/?p=803436'] },
  interhigh: { year: 2026, total: 51, note: '各都道府県1。加盟登録数の多い東京・神奈川・大阪は2、開催県（福島）は2',
    src: ['https://web.gekisaka.jp/news/soutai/detail/?453612-453612-fl', 'https://www.jfa.jp/match/koukou_soutai_2026/men/about.html'] }
};
// [code, 名前, 地域, 選手権の枠, 総体の枠, 詳細データ]
const ROWS = [
  ['hokkaido','北海道','北海道',1,1],
  ['aomori','青森','東北',1,1],['iwate','岩手','東北',1,1],['miyagi','宮城','東北',1,1],['akita','秋田','東北',1,1],['yamagata','山形','東北',1,1],['fukushima','福島','東北',1,2],
  ['ibaraki','茨城','関東',1,1],['tochigi','栃木','関東',1,1],['gunma','群馬','関東',1,1],['saitama','埼玉','関東',1,1],['chiba','千葉','関東',1,1],['tokyo','東京','関東',2,2,true],['kanagawa','神奈川','関東',1,2,true],['yamanashi','山梨','関東',1,1],
  ['niigata','新潟','北信越',1,1],['toyama','富山','北信越',1,1],['ishikawa','石川','北信越',1,1],['fukui','福井','北信越',1,1],['nagano','長野','北信越',1,1],
  ['shizuoka','静岡','東海',1,1],['aichi','愛知','東海',1,1],['mie','三重','東海',1,1],['gifu','岐阜','東海',1,1],
  ['shiga','滋賀','関西',1,1],['kyoto','京都','関西',1,1],['osaka','大阪','関西',1,2],['hyogo','兵庫','関西',1,1],['nara','奈良','関西',1,1],['wakayama','和歌山','関西',1,1],
  ['tottori','鳥取','中国',1,1,true],['shimane','島根','中国',1,1],['okayama','岡山','中国',1,1],['hiroshima','広島','中国',1,1],['yamaguchi','山口','中国',1,1],
  ['tokushima','徳島','四国',1,1],['kagawa','香川','四国',1,1],['ehime','愛媛','四国',1,1],['kochi','高知','四国',1,1],
  ['fukuoka','福岡','九州',1,1,true],['saga','佐賀','九州',1,1],['nagasaki','長崎','九州',1,1],['kumamoto','熊本','九州',1,1],['oita','大分','九州',1,1],['miyazaki','宮崎','九州',1,1],['kagoshima','鹿児島','九州',1,1],['okinawa','沖縄','九州',1,1]
];
export const PREFS = Object.freeze(ROWS.map(([code, name, region, championship, interhigh, detail = false], no) => Object.freeze({
  code, no, name, region, detail,
  quota: Object.freeze({ championship, interhigh }), // 年度・出典は QUOTA_SOURCES
  teams: null, teamsNote: '未確認', top: Object.freeze([])
})));
const BY_CODE = new Map(PREFS.map(p => [p.code, p]));
export const prefInfo = code => BY_CODE.get(code) || null;
export const isPrefCode = code => BY_CODE.has(code);
