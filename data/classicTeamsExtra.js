// 追加12件。座標・局面は史料の実測ではなく陣形からの近似。指示の0は根拠不足を含む。
import { formationShape, shapeName } from './shape.js';
import { TACTICS } from './tactics.js';

const items = [
  ['real-2003', 'レアル・マドリード 2002-03（デル・ボスケ）', '世界', '4-2-3-1',
    '2列目の連係とサイドからの攻撃。守備時は4-4-2にも変化。', '中',
    ['https://lagrinta.fr/real-madrid-les-galactiques-2002-2003-un-football-protagoniste-avec-des-artistes%267245/'], {build:-0.5, attack:0.5}],
  ['chiba-2005', 'ジェフ千葉 2005（オシム）', '日本', '3-5-2',
    '考えて走り、状況に応じて前へ出る。布陣は近似。', '低',
    ['https://data.j-league.or.jp/SFMS02/?match_card_id=8400','https://yukkuriikou.hatenablog.com/entry/20050518/p2'], {risk:0.5, pressPower:0.5}],
  ['japan-osim-2007', '日本代表 2006-07（オシム）', '日本', '4-2-3-1',
    '考えて走り、味方を追い越して数的優位を作る。2007年の4人守備と2人の中盤を基に近似。', '低',
    ['https://www.jfa.jp/national_team/mens_all_2022/news/00029957/'], {tempo:0.5}],
  ['milan-2007', 'ACミラン 2007（アンチェロッティ）', '世界', '4-3-3',
    '1トップの後ろに2人を置くクリスマスツリー。', '中',
    ['https://www.acmilan.com/en/news/articles/history/2023-03-16/udinese-v-ac-milan-time-machine'], {width:-0.5, attack:-0.5}, 'tree'],
  ['real-2017', 'レアル・マドリード 2016-18（ジダン）', '世界', '4-3-1-2',
    '2017年決勝を基準に中央を厚くし、両サイドバックも攻撃参加。試合により形は変化。', '中',
    ['https://www.uefa.com/newsfiles/UCL/2017/2019641_LU.pdf'], {risk:0.5}],
  ['france-1998', 'フランス代表 1998（ジャケ）', '世界', '4-3-3',
    '初戦は4-3-3。相手や試合によって前線の並びは変化。', '低',
    ['https://www.fff.fr/selection/matchs/1316-france-afrique-du-sud.html'], {}],
  ['argentina-2022', 'アルゼンチン代表 2022（スカローニ）', '世界', '4-3-3',
    '相手に応じて複数の布陣を使い分けた。4-3-3は大会中の一例。', '中',
    ['https://cdn.conmebol.com/wp-content/uploads/2023/04/ORG_GET-Mundial-Qatar-2022-ING-DIGITAL-FINAL.pdf'], {pressPower:0.5}],
  ['kawasaki-2020', '川崎フロンターレ 2020（鬼木）', '日本', '4-3-3',
    '4-3-3で幅を使い、短いパスと前線への飛び出しを組み合わせる。', '中',
    ['https://sportiva.shueisha.co.jp/clm/football/jleague_other/2020/02/18/___split___fw/?page=2'], {build:-0.5, tempo:0.5, width:0.5}],
  ['shizuoka-2019', '静岡学園 2019（川口）', '高校', '4-3-3',
    '選手権で3トップと中盤からの飛び出しを見せた。並びと守備は近似。', '低',
    ['https://koko-soccer.com/column/61-2019cs/1015-2019cs74'], {risk:0.5}],
  ['porto-2004', 'FCポルト 2004（モウリーニョ）', '世界', '4-3-1-2',
    '中盤をダイヤモンド型に置く4-4-2。サイドは主に両サイドバックが補う。', '中',
    ['https://www.uefa.com/newsfiles/279822.pdf','https://archive.sportsgazette.co.uk/section.php?aid=2146&sid=3'], {}],
  ['verdy-1993', 'ヴェルディ川崎 1993（松木安太郎）', '日本', '4-3-1-2',
    '攻撃的な中盤をダイヤモンド型に近似。左右の担当と底の役割は未確認。', '低',
    ['https://www.jleague.jp/news/article/17053/?mode=pc','https://www.jleague.jp/leaguecup/2017/special/report/1993.html?mode=pc'], {}],
  ['spain-2012', 'スペイン代表 2012（デル・ボスケ）', '世界', '4-3-3',
    '決勝は中央の選手が下がるゼロトップ。前線の動きは固定配置で近似。', '中',
    ['https://www.uefa.com/MultimediaFiles/Download/TechnicalReport/competitions/EURO/01/86/72/05/1867205_DOWNLOAD.pdf'], {build:-0.5}, 'false9'],
];

export const EXTRA_CLASSIC_NAMES = Object.fromEntries(items.map(([id,name,group,formation,how,confidence,sources]) => [
  `classic-extra-${id}`, { name, group, why: '公開資料を基にした近似。', how, confidence, evidence: { formation:'P', attack:'P', defence:'N' }, guessed:['座標','6局面','役割','指示'], sources },
]));

// 列の前後関係を維持して左右を対称化。区画は表示専用ではなく試合に渡す配置。
// 例外: スペインの中央を下げた形は上記 UEFA 報告の false nine が根拠。
function orderedZones(shape) {
  const phases = shifts => shifts.map(shift => shape.slice(1).map(([depth, lane]) => {
    const row = Math.max(0, Math.min(5, Math.round(depth * 5 + shift)));
    const col = 2 + Math.sign(lane) * Math.max(1, Math.min(2, Math.round(Math.abs(lane) * 2)));
    return `${row}${'abcde'[col]}`;
  }));
  return { att: phases([-1, 0, 1]), def: phases([1, 0, -1]) };
}

export const EXTRA_CLASSIC_TACTICS = items.map(([id,name,group,formation,how,confidence,sources,changes,variant]) => {
  const shape = formationShape(formation);
  if (variant === 'tree') { shape[8] = [0.60,-0.28]; shape[10] = [0.60,0.28]; }
  if (variant === 'false9') shape[9] = [0.60,0];
  return { id:`classic-extra-${id}`, version:1, modes:['school','national','pro'], formation, shape,
    roles:{}, tactics:Object.fromEntries(TACTICS.map(({key}) => [key,changes[key] ?? 0])),
    zones:orderedZones(shape), fallbackFormation:formation, label: variant === 'false9' ? '4-3-3（ゼロトップ近似）' : shapeName(shape) };
});
