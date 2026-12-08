// 47都道府県の一覧（B92 全国化。常に読む）。詳細データ（学校一覧など）は detail:true の県だけ data/prefs/<code>.js にあり、sim/prefs.js の loadPref で読む。
// 出場枠は年度つき。総体の枠は年度と開催県で変わる。県の参加チーム数は未確認（null）。
// top: 全国大会の代表を決める上位校 [校名, power]（N4a。出典と決め方は TOP の上）。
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
  ['aomori','青森','東北',1,1],['iwate','岩手','東北',1,1],['miyagi','宮城','東北',1,1,true],['akita','秋田','東北',1,1],['yamagata','山形','東北',1,1],['fukushima','福島','東北',1,2],
  ['ibaraki','茨城','関東',1,1],['tochigi','栃木','関東',1,1],['gunma','群馬','関東',1,1],['saitama','埼玉','関東',1,1,true],['chiba','千葉','関東',1,1,true],['tokyo','東京','関東',2,2,true],['kanagawa','神奈川','関東',1,2,true],['yamanashi','山梨','関東',1,1],
  ['niigata','新潟','北信越',1,1],['toyama','富山','北信越',1,1],['ishikawa','石川','北信越',1,1],['fukui','福井','北信越',1,1],['nagano','長野','北信越',1,1],
  ['shizuoka','静岡','東海',1,1,true],['aichi','愛知','東海',1,1],['mie','三重','東海',1,1],['gifu','岐阜','東海',1,1],
  ['shiga','滋賀','関西',1,1],['kyoto','京都','関西',1,1],['osaka','大阪','関西',1,2,true],['hyogo','兵庫','関西',1,1],['nara','奈良','関西',1,1],['wakayama','和歌山','関西',1,1],
  ['tottori','鳥取','中国',1,1,true],['shimane','島根','中国',1,1],['okayama','岡山','中国',1,1],['hiroshima','広島','中国',1,1],['yamaguchi','山口','中国',1,1],
  ['tokushima','徳島','四国',1,1],['kagawa','香川','四国',1,1],['ehime','愛媛','四国',1,1],['kochi','高知','四国',1,1],
  ['fukuoka','福岡','九州',1,1,true],['saga','佐賀','九州',1,1],['nagasaki','長崎','九州',1,1],['kumamoto','熊本','九州',1,1],['oita','大分','九州',1,1],['miyazaki','宮崎','九州',1,1],['kagoshima','鹿児島','九州',1,1],['okinawa','沖縄','九州',1,1]
];
// top の出典（取得 2026-12-08）。取り込んだのは校名（事実）だけで、本文・表は入れていない。
export const TOP_SOURCES = {
  fetched: '2026-12-08',
  championship: [ // 全国選手権の代表 第102〜105回
    'https://resemom.jp/article/2026/11/16/88323.html',
    'https://web.gekisaka.jp/news/highschool/detail/%3F440972-440972-fl',
    'https://www.soccer-king.jp/news/japan/highschool/20251122/2090686.html',
    'https://ja.wikipedia.org/wiki/%E7%AC%AC103%E5%9B%9E%E5%85%A8%E5%9B%BD%E9%AB%98%E7%AD%89%E5%AD%A6%E6%A0%A1%E3%82%B5%E3%83%83%E3%82%AB%E3%83%BC%E9%81%B8%E6%89%8B%E6%A8%A9%E5%A4%A7%E4%BC%9A',
    'https://www.goal.com/jp/%E3%83%AA%E3%82%B9%E3%83%88/alljapan-high-school-soccer-tournament-team-2024-2025/bltb1cc22b9010926ae',
    'https://www.olympics.com/ja/news/102nd-all-japan-high-school-football-championship-schedule'
  ],
  interhigh: [ // 総体の代表 2024〜2026年度と、2024年度の県予選決勝
    'https://web.gekisaka.jp/news/soutai/detail/%3F453612-453612-fl',
    'https://web.gekisaka.jp/news/soutai/detail/%3F431918-431918-fl',
    'https://www.soccer-king.jp/news/japan/highschool/20240625/1904871.html',
    'https://kori-nokko.com/soccer-2/'
  ]
};
// power の決め方（イメージで、公式の評価ではない）:
//  詳細データの無い38県: 点 = 選手権の代表（第102〜105回）1回1点 + 総体の代表（2024〜2026年度）1回1点 + 2024年度の総体県予選の準優勝0.5点。
//    power = 7.0 + 0.4 × 点（上限9.8）。上位12校まで。
//  詳細データのある9県（東京・神奈川・鳥取・福岡と N6 の埼玉・千葉・大阪・静岡・宮城）: 県データの学校一覧の power 上位10校をそのまま写す（試験で一致を確認）。
// 未確認: 各校の正式名称（資料の略称に「高校」を付けた）、過去の校名変更、資料どうしの突き合わせは一部だけ。
//  5年より前の実績は見ていない。8校に満たない県がある（代表を出した学校だけで、推測の校名は足していない）。架空校の県は無い。
const TOP = {
  hokkaido: [['札幌大谷高校',8.6],['北海高校',7.8],['旭川実高校',7.8]],
  aomori: [['青森山田高校',9.4],['八戸学院野辺地西高校',7.6]],
  iwate: [['専大北上高校',8.8],['遠野高校',7.8],['盛岡商高校',7.4]],
  miyagi: [['聖和学園高校',9.4],['仙台育英高校',9.1],['東北学院高校',8.7],['東北生活文化大学高校',8.5],['利府高校',8.4],['東北高校',8.3],['宮城県工業高校',8.2],['古川学園高校',8.1],['仙台城南高校',7.5],['仙台大明成高校',7.1]],
  akita: [['明桜高校',8.2],['秋田商高校',8],['西目高校',7.8]],
  yamagata: [['山形明正高校',8.6],['羽黒高校',7.6],['東海大山形高校',7.4],['山形中央高校',7.4]],
  fukushima: [['尚志高校',9.8],['帝京安積高校',7.8],['学法石川高校',7.4]],
  ibaraki: [['鹿島学園高校',9],['明秀日立高校',8]],
  tochigi: [['矢板中央高校',9],['佐野日大高校',8]],
  gunma: [['前橋育英高校',9.4],['共愛学園高校',7.4],['常磐高校',7.2]],
  saitama: [['昌平高校',9.8],['西武台高校',9.3],['武南高校',9.1],['正智深谷高校',8.9],['浦和学院高校',8.4],['花咲徳栄高校',8.3],['浦和南高校',8.2],['成徳深谷高校',8.1],['聖望学園高校',8],['武蔵越生高校',7.9]],
  chiba: [['流通経済大柏高校',9.8],['市立船橋高校',9.6],['日体大柏高校',9.1],['八千代高校',8.8],['習志野高校',8.4],['専大松戸高校',8.3],['東京学館浦安高校',8.2],['東京学館高校',8.1],['市立松戸高校',8],['市立柏高校',7.9]],
  tokyo: [['帝京高校',9.8],['堀越高校',9.6],['國學院久我山高校',9.5],['関東第一高校',9.4],['成立学園高校',9.1],['実践学園高校',9],['駒澤大学高校',8.9],['東海大高輪台高校',8.8],['早稲田実業高校',8.4],['国士舘高校',8.4]],
  kanagawa: [['桐光学園高校',9.8],['桐蔭学園高校',9.6],['日大藤沢高校',9.5],['川崎市立橘高校',9],['慶應義塾高校',8.8],['相洋高校',8.6],['横浜創英高校',8.5],['日本大学高校',8.4],['東海大相模高校',8.3],['法政大学第二高校',8.2]],
  yamanashi: [['山梨学院高校',9.4],['帝京第三高校',7.6]],
  niigata: [['帝京長岡高校',9],['新潟明訓高校',7.8],['開志学園JSC高校',7.2]],
  toyama: [['富山第一高校',9.4],['龍谷富山高校',7.4],['富山北部高校',7.2]],
  ishikawa: [['金沢学院大附高校',8.2],['星稜高校',8],['鵬学園高校',7.8]],
  fukui: [['丸岡高校',9],['福井商高校',7.8],['福井工大福井高校',7.2]],
  nagano: [['松本国際高校',8],['上田西高校',7.8],['東京都市大塩尻高校',7.8],['市立長野高校',7.4]],
  shizuoka: [['静岡学園高校',9.8],['浜松開誠館高校',9.3],['藤枝東高校',8.9],['東海大翔洋高校',8.8],['富士市立高校',8.4],['藤枝明誠高校',8.3],['飛龍高校',8.2],['清水桜が丘高校',8.1],['磐田東高校',8],['常葉大橘高校',7.9]],
  aichi: [['豊川高校',7.8],['愛工大名電高校',7.8],['名古屋高校',7.6],['東海学園高校',7.4],['東邦高校',7.4]],
  mie: [['四日市中央工高校',8.2],['三重高校',7.8],['津工高校',7.6],['宇治山田商高校',7.4]],
  gifu: [['帝京大可児高校',9.8],['中京高校',7.2]],
  shiga: [['近江高校',8.6],['立命館守山高校',7.6],['水口高校',7.4],['草津東高校',7.4]],
  kyoto: [['京都橘高校',8.6],['東山高校',8.2],['大谷高校',7.2]],
  osaka: [['阪南大高高校',9.4],['興國高校',9.3],['金光大阪高校',9.1],['履正社高校',9],['東海大仰星高校',8.4],['近大附高校',8.3],['大阪桐蔭高校',8.2],['産大附高校',8.1],['関大北陽高校',8],['大阪学院高校',7.9]],
  hyogo: [['神戸弘陵高校',8.2],['滝川第二高校',8.2],['AIE国際高校',7.4],['三田学園高校',7.2]],
  nara: [['奈良育英高校',8.8],['生駒高校',7.8],['畝傍高校',7.4]],
  wakayama: [['初芝橋本高校',8.8],['近大和歌山高校',8.2]],
  tottori: [['米子北高校',9.8],['鳥取城北高校',8.2],['米子東高校',6.8],['八頭高校',6.8],['境高校',6.6],['米子松蔭高校',6.6],['鳥取東高校',6.2],['鳥取西高校',5.6],['米子工業高校',5.2],['米子西高校',5.2]],
  shimane: [['立正大淞南高校',9],['大社高校',7.6],['明誠高校',7.4]],
  okayama: [['岡山学芸館高校',9.6],['作陽学園高校',7.4]],
  hiroshima: [['瀬戸内高校',8.2],['広島国際学院高校',7.8],['広島皆実高校',7.6],['如水館高校',7.4]],
  yamaguchi: [['高川学園高校',9.4],['西京高校',7.4],['早鞆高校',7.2]],
  tokushima: [['徳島市立高校',9.4],['鳴門高校',7.4],['徳島科学技術高校',7.2]],
  kagawa: [['大手前高松高校',7.8],['寒川高校',7.8],['四国学院大香川西高校',7.6],['高松商高校',7.4],['尽誠学園高校',7.4]],
  ehime: [['済美高校',7.8],['松山北高校',7.8],['今治東高校',7.8],['新田高校',7.4],['帝京第五高校',7.2]],
  kochi: [['高知高校',8.2],['高知中央高校',7.8],['明徳義塾高校',7.6],['高知小津高校',7.4]],
  fukuoka: [['東福岡高校',9.8],['飯塚高校',9.5],['東海大福岡高校',9.2],['九州国際大学付属高校',9.1],['筑陽学園高校',8.8],['福岡大学附属大濠高校',8.6],['九州産業大学付属九州高校',8.4],['福智高校',8.2],['福岡大学附属若葉高校',8],['希望が丘高校',7.9]],
  saga: [['佐賀東高校',9.4],['龍谷高校',7.4],['佐賀学園高校',7.2]],
  nagasaki: [['長崎総科大附高校',8.8],['国見高校',7.8],['九州文化学園高校',7.4]],
  kumamoto: [['大津高校',9.8],['熊本国府高校',7.2]],
  oita: [['大分鶴崎高校',8.2],['柳ヶ浦高校',8],['大分高校',7.8]],
  miyazaki: [['日章学園高校',9.8],['宮崎日大高校',7.2]],
  kagoshima: [['神村学園高校',9.4],['鹿児島城西高校',7.6]],
  okinawa: [['那覇西高校',8.6],['興南高校',7.6],['名護高校',7.4],['KBC高沖縄',7.4]]
};
export const PREFS = Object.freeze(ROWS.map(([code, name, region, championship, interhigh, detail = false], no) => Object.freeze({
  code, no, name, region, detail,
  quota: Object.freeze({ championship, interhigh }), // 年度・出典は QUOTA_SOURCES
  teams: null, teamsNote: '未確認', top: Object.freeze(TOP[code].map(t => Object.freeze(t)))
})));
const BY_CODE = new Map(PREFS.map(p => [p.code, p]));
export const prefInfo = code => BY_CODE.get(code) || null;
export const isPrefCode = code => BY_CODE.has(code);
// B92 N5: 冬の地域大会の本戦（大会コード regional。comps[].region に地域）。新人戦の上位 → 県予選（winterKanto）→ 本戦。
// 出場: 自県は県予選の勝ち上がりの順（優勝・準優勝…）、同じ地域の他県は top の power＋乱数（hash4(種, regionRep, 県番号×16＋順位, 年度)）。
// size: 出場校数。quota: 県ごとの枠（無ければ size を県の数で割り、余りは年度ごとに持ち回り）。dates: [月,日]（年度の翌年の1〜3月）。
// rules: 'ko70'＝70分・PK（延長なし）、'ko70et'＝70分・延長・PK。qualifierDates: 県予選の日（本戦が県予選の既定の日程〔1/16・1/30・2/7〕より前の地域だけ）。
// 予選リーグのある大会も、ゲームではノックアウトだけにした（共通の大会処理にリーグの段が無いため）。
// confirmed: 要項・報道で確かめた項目。確かめられない地域は「未確認」で、仮の共通形（8校・2/14・2/15・2/21・ko70）。
const TENTATIVE = Object.freeze({ size: 8, dates: [[2,14],[2,15],[2,21]], rules: 'ko70', confirmed: Object.freeze([]), unconfirmed: '大会名・校数・枠・日程・試合規定' });
export const REGIONAL_CUPS = Object.freeze({
  北海道: Object.freeze({ ...TENTATIVE, name: '北海道高校新人大会（仮）', short: '北海道新人', source: null }),
  東北: Object.freeze({ name: '東北高校新人選手権', short: '東北新人', size: 16, rules: 'ko70et',
    quota: Object.freeze({ fukushima: 3, aomori: 3, iwate: 3, miyagi: 3, akita: 2, yamagata: 2 }),
    dates: [[1,31],[2,1],[2,2],[2,3]], qualifierDates: [[1,17],[1,24],[1,25]],
    source: 'https://tohoku-fa.jp/wp-content/uploads/2025/04/6d7694ed0fe8d597957e4c34e3189bc4.pdf',
    confirmed: Object.freeze(['16校（令和7年度。開催県3・県の枠は年ごとに持ち回り）','トーナメント・70分・延長・PK','1/31〜2/2']),
    unconfirmed: '日ごとの回戦（要項に記載なし。16校の4回戦を4日に置き、決勝を2/3にした）・2026年度の県の枠（令和7年度の値）・県予選の日（仮）' }),
  関東: Object.freeze({ ...TENTATIVE, name: '関東高校新人大会（仮）', short: '関東新人', source: null }),
  北信越: Object.freeze({ ...TENTATIVE, name: '北信越高校新人大会（仮）', short: '北信越新人', source: null }),
  東海: Object.freeze({ ...TENTATIVE, name: '東海高校新人大会（仮）', short: '東海新人', source: null }),
  関西: Object.freeze({ ...TENTATIVE, name: '近畿高校新人大会（仮）', short: '近畿新人', source: null }),
  中国: Object.freeze({ ...TENTATIVE, name: '中国高校新人大会', short: '中国新人', dates: [[3,7],[3,8],[3,15]],
    source: 'https://web.gekisaka.jp/news/youth/detail/%3F447971-447971-fl',
    confirmed: Object.freeze(['大会名（第18回中国高等学校サッカー新人大会）','決勝 3/15（令和7年度）']),
    unconfirmed: '校数・県の枠・決勝のほかの日程・試合規定（仮の共通形）' }),
  四国: Object.freeze({ ...TENTATIVE, name: '四国高校新人大会（仮）', short: '四国新人', source: null }),
  九州: Object.freeze({ name: '九州高校U-17大会', short: '九州U-17', size: 16, rules: 'ko70',
    quota: Object.freeze({ fukuoka: 2, saga: 2, nagasaki: 2, kumamoto: 2, oita: 2, miyazaki: 2, kagoshima: 2, okinawa: 2 }),
    dates: [[2,14],[2,15],[2,16],[2,17]],
    source: 'https://kyushu-fa.jp/class/hs/2025-2026/2026_47th_U17_m-league_youkou.pdf',
    confirmed: Object.freeze(['16校（各県2）','2/14〜2/17（令和7年度）','決勝トーナメント70分・PK']),
    unconfirmed: '予選リーグ（4組）はノックアウトに置き換えた（1回戦2/14・準々決勝2/15・準決勝2/16・決勝2/17）' })
});
// 地域大会の県の枠 {県コード: 校数}
export function regionalQuota(region, season) {
  const def = REGIONAL_CUPS[region], prefs = PREFS.filter(p => p.region === region);
  if (def.quota) return { ...def.quota };
  const base = Math.floor(def.size / prefs.length), rest = def.size - base * prefs.length, k = prefs.length, out = {};
  prefs.forEach((p, i) => { out[p.code] = base + (((i - season % k) + k) % k < rest ? 1 : 0); });
  return out;
}
