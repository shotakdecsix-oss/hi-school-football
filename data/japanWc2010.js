// B23 D-1 試作。登録は FIFA、年齢は JFA の大会開幕日（6月11日）基準。
// 実名は検証用。一般公開前に B39 で配信物から取り除く。
import { AB } from '../engine/abil.js';
import { planTraits, applyTraits } from './japanWcCard.js';
import { withPlayTraits } from './japanWcPlayTraits.js';

const checked = '（2026-12-11確認）';
const squad = 'FIFA 公式登録表 https://www.fifadata.com/document/fwc/2010/PDF_BackUp_2010_06_13/FWC_2010_SquadLists.pdf#page=17';
const jfa = 'JFA 2022メディアガイド 2010年大会 https://jfa.jp/common/pdf/mediaguide_JPN_FWC2022.pdf#page=36';
const report = 'FIFA 2010技術報告 p.248–249 https://universidadedofutebol.com.br/wp-content/uploads/2011/11/reportwm2010_web.pdf#page=249';
const match = 'JFA カメルーン戦 https://jfa.jp/samuraiblue/worldcup_2018/news/00017723/';
const overlap = 'JFA 東アジア選手権2010 https://jfa.jp/national_team/mens_all_2017/news/00015657/';
const awards = 'Jリーグ 歴代受賞者 https://www.jleague.jp/awards/2019/archive.html';
const endo = 'Jリーグ 遠藤保仁の記録 https://www.jleague.jp/j-tano/1821/';
const endoFk = 'FIFA 遠藤のFK https://collect.fifa.com/marketplace/FT_M11';
const honda = 'FIFA 2010年大会回顧 https://www.fifa.com/ja/articles/2010-w';
const left = 'Jリーグ 左利きベストイレブン https://www.jleague.jp/j-tano/2094/';
const tamada = '名古屋グランパス 玉田の左足 https://nagoya-grampus.jp/game/assets_c/2018/03/mdp-180307.pdf#page=2';
const frontale = (no) => '川崎フロンターレ 2010年プロフィール https://www.frontale.co.jp/profile/2010/mem_' + no + '.html';
const kawaguchi = 'JFA 川口のA代表通算 https://jfa.jp/news/00025298/';
const grampus = '名古屋グランパス 楢﨑のプロフィール https://nagoya-grampus.jp/team/top/player/2017/1-seigo-narazaki.html';
const hondaProfile = '本田圭佑 公式プロフィール https://keisuke-honda.com/profile';
const hasebe = '長谷部誠 公式プロフィール https://www.hasebe-makoto.com/';

// 先頭が主ポジション。主要能力は sim/players.js の roleAbilityKeys に対応させる。
const core = {
  GK: 'GKR GKC GK1 GKH GKD', CB: 'TCK MRK POS HED STR',
  LB: 'SPD STM TCK CRS', RB: 'SPD STM TCK CRS',
  DM: 'PAS TCK POS ANT', CM: 'PAS TRP DEC STM', AM: 'PAS VIS TRP OFF',
  LW: 'SPD DRI CRS ACC', RW: 'SPD DRI CRS ACC', FW: 'SHT OFF ACC HED',
};
const roleShape = {
  GK: { GKR: 8, GKC: 2, GK1: 2, GKH: -2, GKD: -10, POS: 18, ANT: 12, JMP: 18, AGI: 14, CMP: 12, SHT: -35, CRS: -30 },
  CB: { TCK: 3, MRK: 3, POS: 4, HED: -3, STR: -7, ANT: 13, JMP: 12, DRI: -15, CRS: -18 },
  LB: { SPD: 6, STM: 4, TCK: -3, CRS: -7, ACC: 12, WRK: 12, HED: -16, SHT: -14 },
  RB: { SPD: 6, STM: 4, TCK: -3, CRS: -7, ACC: 12, WRK: 12, HED: -16, SHT: -14 },
  DM: { PAS: 3, TCK: -2, POS: 1, ANT: -2, WRK: 12, DEC: 12, SHT: -14, CRS: -9 },
  CM: { PAS: 6, TRP: 2, DEC: 1, STM: -9, VIS: 12, LNG: 12, HED: -14, STR: -8 },
  AM: { PAS: 1, VIS: 6, TRP: 2, OFF: -9, DRI: 12, SET: 12, MRK: -18, TCK: -16 },
  LW: { SPD: 5, DRI: 1, CRS: -10, ACC: 4, AGI: 12, OFF: 12, HED: -15, TCK: -14 },
  RW: { SPD: 5, DRI: 1, CRS: -10, ACC: 4, AGI: 12, OFF: 12, HED: -15, TCK: -14 },
  FW: { SHT: 5, OFF: 5, ACC: 2, HED: -12, CMP: 12, STR: 10, TCK: -20, MRK: -18 },
};
const leagueBase = { J1: 121, '欧州主要1部': 125, 'その他1部': 123 };

// 各値の根拠に使う単位は総合力（能力を10倍した値）。
function makeAbilities(role, records, features) {
  const { league, apps, starts, min, g, caps, nationalGoals, awards, outstanding } = records;
  const target = leagueBase[league]
    + Math.min(4, Math.floor((caps + 10) / 20))
    + Math.min(2, Math.floor(nationalGoals / 8))
    + Math.round((apps + starts) / 4 + 4 * min / 390)
    + Math.min(3, g * 2)
    + (awards.length ? 2 : 0) + (outstanding ? 2 : 0);
  const important = core[role].split(' ');
  const shape = roleShape[role];
  const ab = Array(Object.keys(AB).length);
  for (const [key, index] of Object.entries(AB)) {
    const base = role !== 'GK' && key.startsWith('GK') ? 20
      : important.includes(key) ? target : target - (role === 'GK' ? 35 : 12);
    ab[index] = Math.max(10, Math.min(200, base + (shape[key] ?? 0) + (features[key] ?? 0))) / 10;
  }
  return ab;
}

// 番号、実名、表示名、開幕時年齢、cm、主／副の順、登録クラブ、リーグ段階、実績、確認できた特徴。
// 実績は [本大会出場、先発、分、得点、開幕前A代表出場、得点]。開幕前実績は FIFA 7/12 時点から本大会分を引く（川口は JFA の A 代表通算）。
const rows = [
  [1, '楢﨑 正剛', '楢﨑 正剛', 34, 187, 'GK', '名古屋グランパス', 'J1', [0, 0, 0, 0, 76, 0],
    { foot: 'right', awards: ['2010年JリーグMVP'], src: [awards, grampus] }],
  [2, '阿部 勇樹', '阿部 勇樹', 28, 177, 'DM', '浦和レッズ', 'J1', [4, 4, 351, 0, 44, 3],
    { foot: 'right', src: [match, "サッカーキング 阿部選手名鑑 https://www.soccer-king.jp/player/article/413741.html"] }],
  [3, '駒野 友一', '駒野 友一', 28, 172, 'RB LB', 'ジュビロ磐田', 'J1', [4, 4, 390, 0, 53, 0],
    { foot: 'right', traits: ['overlap'], features: { OFF: 6 }, src: [match, overlap, "駒野本人インタビュー https://news.livedoor.com/article/detail/22943099/"] }],
  [4, '田中 マルクス闘莉王', '田中 マルクス闘莉王', 29, 185, 'CB', '名古屋グランパス', 'J1', [4, 4, 390, 0, 39, 8],
    { foot: 'right', awards: ['2006年JリーグMVP'], src: [match, awards, "サッカーキング 闘莉王選手名鑑 https://www.soccer-king.jp/player/article/414375.html"] }],
  [5, '長友 佑都', '長友 佑都', 23, 170, 'LB', 'FC東京', 'J1', [4, 4, 390, 0, 26, 3],
    { foot: 'right', traits: ['overlap'], features: { OFF: 6 }, src: [match, overlap, "サッカーキング 長友選手名鑑 https://www.soccer-king.jp/player/article/415941.html"] }],
  [6, '内田 篤人', '内田 篤人', 22, 176, 'RB', '鹿島アントラーズ', 'J1', [0, 0, 0, 0, 31, 1],
    { foot: 'right', traits: ['overlap'], features: { CRS: 6 }, src: [overlap, "鉾田市 内田選手紹介 https://www.city.hokota.lg.jp/data/doc/1486791196_doc_7_0.pdf#page=7"] }],
  [7, '遠藤 保仁', '遠藤 保仁', 30, 178, 'CM DM', 'ガンバ大阪', 'J1', [4, 4, 389, 1, 94, 8],
    { foot: 'right', awards: ['2008年ACL大会MVP', '2009年AFC年間最優秀選手'], traits: ['curve'], features: { SET: 12 }, src: [endo, endoFk, match] }],
  [8, '松井 大輔', '松井 大輔', 29, 175, 'RW LW', 'グルノーブル', '欧州主要1部', [4, 4, 272, 0, 24, 1],
    { foot: 'right', outstanding: true, features: { SPD: 6, DRI: 12, CRS: 6 }, src: [match, "横浜FC 松井選手プロフィール https://yokohamafc.com/ymca/%E7%89%B9%E5%88%A5%E8%AC%9B%E5%B8%AB1-%E6%9D%BE%E4%BA%95%E5%A4%A7%E8%BC%94%E9%81%B8%E6%89%8B/"] }],
  [9, '岡崎 慎司', '岡崎 慎司', 24, 174, 'FW', '清水エスパルス', 'J1', [4, 0, 105, 1, 28, 16],
    { foot: 'right', src: ["日刊スポーツ 岡崎の大会記録と利き足 https://www.nikkansports.com/soccer/japan/news/202402260000521.html"] }],
  [10, '中村 俊輔', '中村 俊輔', 31, 178, 'AM', '横浜F・マリノス', 'J1', [1, 0, 26, 0, 97, 24],
    { foot: 'left', awards: ['2000年JリーグMVP'], traits: ['curve'], features: { SET: 12 }, src: [awards, left] }],
  [11, '玉田 圭司', '玉田 圭司', 30, 173, 'FW', '名古屋グランパス', 'J1', [2, 0, 28, 0, 70, 16],
    { foot: 'left', features: { PAS: 6 }, src: [tamada] }],
  [12, '矢野 貴章', '矢野 貴章', 26, 185, 'FW', 'アルビレックス新潟', 'J1', [1, 0, 8, 0, 18, 2],
    { foot: 'right', src: ["アルビレックス新潟 矢野選手プロフィール https://www.albirex.co.jp/team/player/2019/19/"] }],
  [13, '岩政 大樹', '岩政 大樹', 28, 187, 'CB', '鹿島アントラーズ', 'J1', [0, 0, 0, 0, 2, 0],
    { foot: 'right', src: ["潮来市 岩政選手紹介 https://www.city.itako.lg.jp/data/doc/1324365497_doc_12_4.pdf#page=10"] }],
  [14, '中村 憲剛', '中村 憲剛', 29, 175, 'CM AM', '川崎フロンターレ', 'J1', [1, 0, 39, 0, 47, 5],
    { foot: 'right', src: [frontale('14')] }],
  [15, '今野 泰幸', '今野 泰幸', 27, 178, 'CB DM', 'FC東京', 'J1', [1, 0, 2, 0, 37, 0],
    { foot: 'right', src: ["サッカーキング 今野選手名鑑 https://www.soccer-king.jp/player/article/415373.html"] }],
  [16, '大久保 嘉人', '大久保 嘉人', 28, 170, 'LW FW', 'ヴィッセル神戸', 'J1', [4, 4, 352, 0, 50, 5],
    { foot: 'right', src: [match, "川崎フロンターレ 大久保選手プロフィール https://www.frontale.co.jp/profile/2013/mem_13.html"] }],
  [17, '長谷部 誠', '長谷部 誠', 26, 177, 'CM DM', 'ヴォルフスブルク', '欧州主要1部', [4, 4, 375, 0, 31, 1],
    { foot: 'right', traits: ['captain'], src: [hasebe, match] }],
  [18, '本田 圭佑', '本田 圭佑', 23, 182, 'FW AM', 'CSKAモスクワ', 'その他1部', [4, 4, 390, 2, 15, 4],
    { foot: 'left', outstanding: true, traits: ['free_kick'], features: { DRI: 12, TRP: 6, SET: 12 }, src: [match, honda, hondaProfile] }],
  [19, '森本 貴幸', '森本 貴幸', 22, 180, 'FW', 'カターニア', '欧州主要1部', [0, 0, 0, 0, 6, 1],
    { foot: 'right', awards: ['2004年Jリーグ新人王'], src: [awards, "川崎フロンターレ 森本選手プロフィール https://www.frontale.co.jp/profile/2017/mem_09.html"] }],
  [20, '稲本 潤一', '稲本 潤一', 30, 181, 'DM CM', '川崎フロンターレ', 'J1', [2, 0, 3, 0, 80, 5],
    { foot: 'right', src: [frontale('20')] }],
  [21, '川島 永嗣', '川島 永嗣', 27, 185, 'GK', '川崎フロンターレ', 'J1', [4, 4, 390, 0, 10, 0],
    { foot: 'right', src: [frontale('01')] }],
  [22, '中澤 佑二', '中澤 佑二', 32, 187, 'CB', '横浜F・マリノス', 'J1', [4, 4, 390, 0, 105, 17],
    { foot: 'right', awards: ['2004年JリーグMVP'], outstanding: true, features: { HED: 12, VIS: 6 }, src: [match, awards, "サッカーキング 中澤選手名鑑 https://www.soccer-king.jp/player/article/414040.html"] }],
  [23, '川口 能活', '川口 能活', 34, 180, 'GK', 'ジュビロ磐田', 'J1', [0, 0, 0, 0, 116, 0],
    { foot: 'right', src: [kawaguchi, "Transfermarkt 川口選手名鑑 https://www.transfermarkt.co.uk/yoshikatsu-kawaguchi/profil/spieler/4174"] }],
];

export const JAPAN_WC2010 = rows.map((row) => {
  const [no, name, displayName, age, h, positions, club, league, totals, options = {}] = row;
  const [apps, starts, min, g, caps, nationalGoals] = totals;
  const { foot = null, awards = [], outstanding = false, traits = [], features: baseFeatures = {}, src = [] } = options;
  const id = `wc2010-${String(no).padStart(2, '0')}`;
  const plan = planTraits(id, baseFeatures);
  const features = plan.features;
  const pos = positions.split(' ');
  const records = { club, league, apps, starts, min, g, caps, nationalGoals, awards, outstanding };
  return {
    id,
    name, displayName, wc: 2010, no, pos, age, foot, h, traits: withPlayTraits(id, traits), records,
    ab: applyTraits(pos[0], makeAbilities(pos[0], records, features), plan),
    src: [squad, jfa, report, ...src].map((source) => source + checked),
  };
});
