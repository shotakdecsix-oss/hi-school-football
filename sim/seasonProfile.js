import { RULES } from '../data/rules.js';
import { PREF as KANAGAWA_PREF } from '../data/prefs/kanagawa.js';
import { prefData } from './prefs.js';
import { REGIONAL_CUPS } from '../data/prefs/index.js';
import { dayFromDate } from './clock.js';

export const NATIONAL_RULES=[
  {...RULES.sensyuken,et:0},
  {...RULES.sensyuken,half:45,et:0},
  {...RULES.sensyuken,half:45}
];
export const WINTER_CUPS={
  // B92 N4: 48校（1回戦16試合＋シード16校、6回戦）。日程は第105回（2026年度）、試合時間は要項
  // （準々決勝まで80分・延長なし、準決勝90分・延長なし、決勝90分・延長あり。いずれも決しなければPK）。
  // 開会式の日（12/28）の開幕戦1試合は、1回戦の日（12/29）にまとめた。
  national:{name:'全国選手権',size:48,dates:[[12,29],[12,31],[1,2],[1,4],[1,9],[1,11]],rules:NATIONAL_RULES[0],
    roundRules:[0,0,0,0,1,2].map(i=>NATIONAL_RULES[i]),sourceYear:2026,
    source:'https://www.jfa.jp/news/00035659/',
    sources:['https://www.jfa.jp/news/00035659/','https://l-tike.com/ntvzero/event/hs105.html','https://www.footballchannel.jp/?p=1057730'],
    note:'48校（1回戦16試合・シード16校）。日程は第105回（2026年度）、試合時間は大会の要項に合わせた。開幕戦は1回戦の日にまとめた。'},
  // 地域大会の県予選。名前と出典は県データ（regionalCup）。大会コードは保存との互換のため winterKanto のまま
  winterKanto:{name:KANAGAWA_PREF.regionalCup.name,dates:[[1,16],[1,30],[2,7]],rules:RULES.interhigh,maxGrade:2,
    source:KANAGAWA_PREF.regionalCup.source,note:'8校に縮めた試験版です。日付の参考は2026年度のみ。'}
};
// B92 N5: 総体の全国大会（インターハイ本戦）。51校（各都道府県1・東京・神奈川・大阪・開催県の福島は2）、6回戦（1回戦19試合・シード13校）。
// 日程と試合時間は令和8年度（2026年度）の要項。70分・PK、決勝だけ延長（10分ハーフ）・PK。
// 決勝は要項の 8/1 を 8/2 にずらした（県リーグの節 8/1 と重なるため。SHO 2026-12-08）。開催県の枠は年度つき（今は2026年度の値だけ）。
WINTER_CUPS.interhighNational={name:'全国総体（インターハイ）',size:51,dates:[[7,25],[7,26],[7,28],[7,29],[7,31],[8,2]],rules:RULES.interhigh,
  roundRules:[0,0,0,0,0,1].map(i=>i?RULES.interhighFinal:RULES.interhigh),sourceYear:2026,host:{2026:'fukushima'},
  source:'https://www.jfa.jp/match/koukou_soutai_2026/men/about.html',
  sources:['https://www.jfa.jp/match/koukou_soutai_2026/men/about.html','https://jfa.jp/attachment/6a3f76a7-2d08-4e04-82ce-5efbd3093d95/koukou_soutai_2026_men.pdf','https://www.footballchannel.jp/?p=951999'],
  note:'51校（1回戦19試合・シード13校）。日程と試合時間は令和8年度の要項。決勝は県リーグの節と重ならないよう、要項の8/1を8/2にずらした。'};
// 冬の大会の日（年度の日付。4月以降はその年、1〜3月は翌年）
const seasonDays=(dates,season)=>dates.map(([m,d])=>dayFromDate(m>=4?season:season+1,m,d));
export const winterCupDays=(code,season)=>seasonDays(WINTER_CUPS[code].dates,season);
// B92 N5: 冬の地域大会の本戦（data/prefs/index.js の REGIONAL_CUPS）
const REGIONAL_RULES={ko70:[RULES.interhigh,RULES.interhigh],ko70et:[RULES.interhighFinal,RULES.interhighFinal]};
export function regionalCupDef(region){
  const r=REGIONAL_CUPS[region],[rules,finalRules]=REGIONAL_RULES[r.rules];
  return {name:r.name,short:r.short,size:r.size,dates:r.dates,rules,finalRules,maxGrade:2,source:r.source,
    note:r.unconfirmed?`未確認: ${r.unconfirmed}`:'',sourceYear:2025};
}
export const regionalCupDays=(region,season)=>seasonDays(REGIONAL_CUPS[region].dates,season);
// 地域大会の県予選（winterKanto）の日。本戦が既定の日程より前の地域（東北）だけ地域の値
export const qualifierDays=(region,season)=>seasonDays(REGIONAL_CUPS[region]?.qualifierDates||WINTER_CUPS.winterKanto.dates,season);

// B141: 公式戦の連戦を避ける。大会の日（県の日程）は動かさず、県リーグの節だけをずらす。
// 自校が出るかもしれない大会の日すべて（全国・地域大会を含む）と、前の節から LEAGUE_GAP 日以上離れた、元の日にいちばん近い日にする（同じ近さなら前の日）。
export const LEAGUE_GAP=3; // 日付の差（間が2日）
export function leagueDays(profile,region,season){
  const fixed=[...profile.cups.flatMap(c=>seasonDays(c.dates,season)),...winterCupDays('interhighNational',season),...winterCupDays('national',season),
    ...qualifierDays(region,season),...(REGIONAL_CUPS[region]?regionalCupDays(region,season):[])];
  let last=-Infinity;
  return seasonDays(profile.leagueDates,season).map(day=>{
    const free=d=>d>=0&&d-last>=LEAGUE_GAP&&fixed.every(f=>Math.abs(f-d)>=LEAGUE_GAP);
    for(let n=0;n<=14;n++)for(const d of [day-n,day+n])if(free(d))return last=d;
    throw new Error('県リーグの日程を組めません');
  });
}

// 動作確認用。実際の校数・地区配分・K1〜K6を表す設定ではない。
// 実規模化ではここを公式資料に基づく学校・チーム・大会定義へ置き換える。
export const TEST_PROFILE = {
  id: 'kanagawa-test32-v1', label: '32校の動作確認版', schoolCount: 32, leagueSize: 10,
  leagueDates: [[4,11],[4,25],[5,9],[5,23],[6,6],[6,20],[7,4],[7,18],[8,1],
    [8,15],[8,29],[9,12],[9,19],[10,3],[10,17],[11,14],[11,28],[12,19]],
  cups: [
    { code: 'interhigh', name: '総体県予選', size: 32,
      dates: [[4,29],[5,10],[5,30],[6,14],[6,17]], rules: RULES.interhigh, finalRules: RULES.interhighFinal,
      source: 'https://www.kanagawa-fa.gr.jp/cms/h-school/2026/inter-high/' },
    { code: 'championship', name: '選手権県予選', size: 32,
      dates: [[6,13],[6,27],[9,27],[10,24],[11,8]], rules: RULES.sensyuken,
      source: 'https://www.kanagawa-fa.gr.jp/cms/h-school/2026/alljpn-hs/' },
    { code: 'rookie', name: '新人戦・地区', size: 8,
      dates: [[10,31],[11,21],[12,6]], rules: { ...RULES.interhigh }, maxGrade: 2,
      source: 'https://www.kanagawa-fa.gr.jp/cms/h-school/2026/rookie/' }
  ],
  leagueRules: RULES.league, leagueSource: 'https://kanagawa-fa.gr.jp/u18_league/',
  note: '試験用の日程・参加数・方式です。県の実際の組合せではありません。試合時間・延長・PKは仮の規定です。'
};

// 実在校名（検証用）の約170校版（実際の神奈川の規模）。県リーグは10校（自校の組）だけ試合をする。
// 総体・選手権は170校のトーナメント（8回戦・1回戦は不戦勝が多い）、新人戦は64校（6回戦）。日程は試験用の仮置き。
export const KANAGAWA_REAL = {
  ...TEST_PROFILE,
  id: 'kanagawa-real178-v1', label: '実在校名178校の検証版', schoolCount: 178, realSchools: true,
  // 県リーグの段（1組10校）。K1・K2 は1組、K3 以下は地区別の組。年度末に昇降格（sim/leagueTiers.js）。リーグに入りきらない学校はリーグ外。
  tiers: [{code:'K1',blocks:1},{code:'K2',blocks:1},{code:'K3',blocks:2},{code:'K4',blocks:3},{code:'K5',blocks:4},{code:'K6',blocks:6}],
  // 県リーグの日程は、総体・選手権の日と重ならないようにずらした仮置き
  leagueDates: [[4,11],[4,26],[5,9],[5,23],[6,3],[6,24],[7,4],[7,18],[8,1],[8,15],[8,29],[9,12],[9,19],[10,3],[10,17],[11,14],[11,28],[12,19]],
  cups: [
    // 総体県予選: 1次予選（10ブロック・3回戦）→ 2次予選（10ブロック・3回戦）→ 決勝トーナメント（64校・6回戦）。校数の配分は推定（出典は docs/調査_神奈川の地区予選_2026-11-22.md）
    { ...TEST_PROFILE.cups[0], name: '総体県予選',
      stages: [{type:'blocks',n:10,rounds:3},{type:'blocks',n:10,rounds:3,direct:60},{type:'seeded',rounds:6,direct:54}],
      stageNames: ['1次予選','2次予選','決勝トーナメント'],
      dates: [[4,5],[4,12],[4,19],[4,29],[5,3],[5,10],[5,30],[5,31],[6,6],[6,7],[6,14],[6,17]] },
    // 選手権県予選: 1次予選（20ブロック・3回戦）→ 2次予選（6回戦。総体の成績上位は2・3回戦から登場）。実際の組合せ表（令和8年度）に基づく
    { ...TEST_PROFILE.cups[1], name: '選手権県予選',
      stages: [{type:'blocks',n:20,rounds:3},{type:'entry',rounds:1,direct:20},{type:'entry',rounds:1,direct:6},{type:'entry',rounds:1,direct:3},{type:'adjacent',rounds:3}],
      stageNames: ['1次予選','2次予選','2次予選','2次予選','2次予選'],
      dates: [[6,13],[6,20],[6,27],[9,27],[10,4],[10,18],[10,24],[11,3],[11,8]] },
    { ...TEST_PROFILE.cups[2], name: '新人戦・県', size: 64, dates: [[9,5],[9,13],[10,10],[10,31],[11,21],[12,6]] }
  ],
  note: '検証用の日程・参加数・方式です。校名は実在校ですが、強さはイメージで、県の実際の組合せ・成績ではありません。'
};
// 福岡（B92 N2。L2＝共通の型＋県の数値）。実在校名の検証版。
// 県リーグ: U-18リーグ福岡の 1部・2部・3部（3部は地区の組。組の数は推定）。
// 選手権県予選: 一次トーナメント（16組）→ 二次トーナメント（40チーム・8組）→ 決勝トーナメント（16チーム。シード8）。福岡県サッカー協会の要項（令和8年度）の形。日程は要項の日付に近い仮置き。
// 総体県予選・新人戦の形式と日程は仮置き（未確認）。
export const FUKUOKA_REAL = {
  ...TEST_PROFILE,
  id: 'pref-fukuoka-v1', label: '福岡・実在校名115校の検証版', schoolCount: 115, realSchools: true,
  tiers: [{code:'1部',blocks:1},{code:'2部',blocks:1},{code:'3部',blocks:4}],
  leagueDates: [[4,11],[4,26],[5,9],[5,23],[6,3],[6,24],[7,4],[7,18],[8,1],[8,15],[8,29],[9,12],[9,19],[10,3],[10,31],[11,14],[11,28],[12,19]],
  cups: [
    { ...TEST_PROFILE.cups[0], name: '総体県予選', source: 'https://fukuoka-fa.jp/post-414/',
      stages: [{type:'blocks',n:16,rounds:3},{type:'seeded',rounds:5,direct:16}],
      stageNames: ['地区予選','県大会'],
      dates: [[4,18],[4,25],[4,29],[5,3],[5,10],[5,16],[5,24],[5,31]] },
    { ...TEST_PROFILE.cups[1], name: '選手権県予選', source: 'https://fukuoka-fa.jp/post-3041/',
      stages: [{type:'blocks',n:16,rounds:3},{type:'blocks',n:8,rounds:3,direct:24},{type:'seeded',rounds:4,direct:8}],
      stageNames: ['一次トーナメント','二次トーナメント','決勝トーナメント'],
      dates: [[6,13],[6,20],[6,27],[9,26],[10,4],[10,10],[10,17],[10,24],[11,1],[11,8]] },
    { ...TEST_PROFILE.cups[2], name: '新人戦・県', size: 64, source: 'https://fukuoka-fa.jp/post-1533/',
      dates: [[9,5],[9,13],[9,20],[11,15],[11,22],[12,6]] }
  ],
  leagueSource: 'https://fukuoka-fa.jp/wp-content/uploads/2025/11/②R8一次トーナメント要項.pdf',
  note: '検証用の日程・参加数・方式です。校名は実在校ですが、強さはイメージで、県の実際の組合せ・成績ではありません。'
};
// 東京（B92 N3）。選手権・総体は2代表: A・B の2ブロックに分け、自校のブロックだけ試合をする（cups[].blocks。分け方は年度ごとのゲーム内抽選）。
// 全国選手権へは自校のブロックの優勝校が出る（もう一方の代表は N4 の全国大会48校で扱う）。段・形式・日程は仮置き（未確認）。
const TOKYO_STAGES = {
  stages: [{type:'blocks',n:20,rounds:3},{type:'seeded',rounds:5,direct:12}],
  stageNames: ['1次予選','決勝トーナメント'], blocks: 2
};
export const TOKYO_REAL = {
  ...TEST_PROFILE,
  id: 'pref-tokyo-v1', label: '東京・実在校名294校の検証版', schoolCount: 294, realSchools: true,
  tiers: [{code:'T1',blocks:1},{code:'T2',blocks:2},{code:'T3',blocks:4},{code:'T4',blocks:8}],
  leagueDates: FUKUOKA_REAL.leagueDates,
  cups: [
    { ...TEST_PROFILE.cups[0], ...TOKYO_STAGES, name: '総体都予選', source: 'https://www.iezo.net/forum/soccer-h/145616/',
      dates: [[4,5],[4,12],[4,19],[4,29],[5,3],[5,10],[5,30],[6,14]] },
    { ...TEST_PROFILE.cups[1], ...TOKYO_STAGES, name: '選手権都予選', source: 'https://tokyosoccer-u18.com/SEN26/sen26_1j.pdf',
      dates: [[6,13],[6,20],[6,27],[9,26],[10,4],[10,24],[11,1],[11,8]] },
    { ...TEST_PROFILE.cups[2], name: '新人戦・都', size: 64, dates: [[9,5],[9,13],[9,20],[11,15],[11,22],[12,6]] }
  ],
  leagueSource: 'https://tokyosoccer-u18.com/',
  note: FUKUOKA_REAL.note
};
// 鳥取（B92 N3）。20校: 県リーグは 1部・2部の2段、総体・選手権は段なしのトーナメント。段の呼び名・形式・日程は仮置き（未確認）。
export const TOTTORI_REAL = {
  ...TEST_PROFILE,
  id: 'pref-tottori-v1', label: '鳥取・実在校名20校の検証版', schoolCount: 20, realSchools: true,
  tiers: [{code:'1部',blocks:1},{code:'2部',blocks:1}],
  leagueDates: FUKUOKA_REAL.leagueDates,
  cups: [
    { ...TEST_PROFILE.cups[0], size: 20, source: 'https://www.fa-tottori.com/?cat=3', dates: [[4,29],[5,3],[5,30],[6,7],[6,14]] },
    { ...TEST_PROFILE.cups[1], size: 20, source: 'https://www.fa-tottori.com/?cat=3', dates: [[10,17],[10,18],[10,24],[11,1],[11,8]] },
    { ...TEST_PROFILE.cups[2], name: '新人戦・県', size: 16, source: 'https://www.fa-tottori.com/?cat=3', dates: [[9,5],[9,13],[11,15],[12,6]] }
  ],
  leagueSource: 'https://www.fa-tottori.com/?cat=3',
  note: FUKUOKA_REAL.note
};
// B92 N6（埼玉・千葉・大阪・静岡・宮城）。L2＝共通の型＋県の数値。リーグの段・予選の段・日程は今の段の型に置き換えた仮置き（要項と未照合）。
const D=FUKUOKA_REAL.cups.map(c=>c.dates); // 日程は福岡の並び（大会どうし・県リーグと重ならない）から必要な日だけ使う
const without=(dates,...days)=>dates.filter(d=>!days.includes(d.join('/')));
const IH8=D[0],CH10=D[1],CH9=without(CH10,'10/10'),CH8=without(CH10,'10/10','11/1'),ROOKIE6=D[2];
const lg=(...blocks)=>blocks.map((n,i)=>({code:`${i+1}部`,blocks:n}));
const prefWord=code=>code==='osaka'||code==='kyoto'?'府':'県';
function n6Profile(code,name,schoolCount,tiers,interhigh,championship,rookie,source){
  const cup=(i,def,title)=>({...TEST_PROFILE.cups[i],size:schoolCount,...def,name:title,source});
  return {...TEST_PROFILE,id:`pref-${code}-v1`,label:`${name}・実在校名${schoolCount}校の検証版`,schoolCount,realSchools:true,tiers,
    leagueDates:FUKUOKA_REAL.leagueDates,leagueSource:source,note:FUKUOKA_REAL.note,
    cups:[cup(0,interhigh,prefWord(code)==='府'?'総体府予選':'総体県予選'),cup(1,championship,prefWord(code)==='府'?'選手権府予選':'選手権県予選'),
      cup(2,rookie,prefWord(code)==='府'?'新人戦・府':'新人戦・県')]};
}
const prelim=(n,direct)=>({stages:[{type:'blocks',n,rounds:3},{type:'seeded',rounds:5,direct}],stageNames:['地区予選','県大会'],dates:IH8});
const ENTRY_NAMES=['1次予選','2次予選','2次予選','決勝トーナメント'];
const entryCup=(n,d1,d2)=>({stages:[{type:'blocks',n,rounds:3},{type:'entry',rounds:1,direct:d1},{type:'entry',rounds:1,direct:d2},{type:'adjacent',rounds:4}],
  stageNames:ENTRY_NAMES,dates:CH9});
const rookie64={size:64,dates:ROOKIE6};
export const SAITAMA_REAL=n6Profile('saitama','埼玉',147,lg(1,2,4),prelim(24,8),entryCup(24,8,16),rookie64,'https://www.sfa2.jp/category/sensyuken-all/');
export const CHIBA_REAL=n6Profile('chiba','千葉',135,lg(1,1,4),prelim(16,16),
  {stages:[{type:'blocks',n:16,rounds:3},{type:'blocks',n:8,rounds:3,direct:24},{type:'seeded',rounds:4,direct:8}],
    stageNames:['1次トーナメント','2次トーナメント','決勝トーナメント'],dates:CH10},rookie64,'https://koko-soccer.com/score/4461');
export const OSAKA_REAL=n6Profile('osaka','大阪',175,lg(1,2,4),
  {...prelim(24,8),stageNames:['1次予選','中央大会']},entryCup(20,12,16),rookie64,'https://shineestate.com/blog/article.php?id=471');
export const SHIZUOKA_REAL=n6Profile('shizuoka','静岡',107,lg(1,1,4),
  {dates:without(IH8,'4/18')}, // 総体は要項どおり段なしのトーナメント
  {stages:[{type:'blocks',n:16,rounds:3},{type:'seeded',rounds:5,direct:16}],stageNames:['1次トーナメント','決勝トーナメント'],dates:CH8},
  rookie64,'https://www.shizuoka-fa.com/app/uploads/2026/05/49c54e561e3386e24b71e9281efb9b9a.pdf');
export const MIYAGI_REAL=n6Profile('miyagi','宮城',57,lg(1,1,2),
  {dates:without(IH8,'4/18','4/25')},{dates:without(CH10,'6/13','6/20','6/27','9/26')},
  {size:32,dates:without(ROOKIE6,'9/20')},'https://koko-soccer.com/score/4467');
// B92 N6 2回目（愛知・兵庫・京都・茨城）。段と日程は同じく仮置き。京都・茨城は段なしのトーナメント。
export const AICHI_REAL=n6Profile('aichi','愛知',169,lg(1,2,4),prelim(24,8),
  {stages:[{type:'blocks',n:24,rounds:3},{type:'seeded',rounds:6,direct:40}],stageNames:['地区予選','県大会'],dates:CH9},
  rookie64,'https://www.juniorsoccer-news.com/post-1941139');
export const HYOGO_REAL=n6Profile('hyogo','兵庫',141,lg(1,2,4),prelim(24,8),
  {...prelim(24,8),stageNames:['予選ラウンド','決勝ラウンド'],dates:CH8},rookie64,'https://www.juniorsoccer-news.com/post-1958116');
const open7={dates:without(IH8,'4/18')},open7ch={dates:without(CH10,'6/13','6/20','6/27')};
export const KYOTO_REAL=n6Profile('kyoto','京都',66,lg(1,1,2),open7,open7ch,
  {size:32,dates:without(ROOKIE6,'9/20')},'https://www.sposoku.com/koukousoccer-kyoto-026/'); // 新人戦は32: 冬の県予選に新人戦の外から4校要る
export const IBARAKI_REAL=n6Profile('ibaraki','茨城',82,lg(1,1,2),open7,open7ch,rookie64,'https://koko-soccer.com/score/4465');
// B92 N6 3回目（福島・栃木・群馬・新潟・広島）。段なしのトーナメントの仮置き。校数68未満の新人戦は32（校数-4以下）。
const open6={dates:without(IH8,'4/18','4/25')},open6ch={dates:without(CH10,'6/13','6/20','6/27','9/26')},rookie32={size:32,dates:without(ROOKIE6,'9/20')};
export const FUKUSHIMA_REAL=n6Profile('fukushima','福島',52,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4472');
export const TOCHIGI_REAL=n6Profile('tochigi','栃木',54,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4407');
export const GUNMA_REAL=n6Profile('gunma','群馬',52,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4406');
export const NIIGATA_REAL=n6Profile('niigata','新潟',57,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4399');
export const HIROSHIMA_REAL=n6Profile('hiroshima','広島',84,lg(1,1,2),open7,open7ch,rookie64,'https://koko-soccer.com/score/4383');
// B92 N6 4回目（山梨・長野・岐阜・三重・岡山）。段なしのトーナメントの仮置き。山梨（31校）は5回戦、新人戦は16（校数-4以下）。
const open5={dates:without(IH8,'4/18','4/25','4/29')},open5ch={dates:without(CH10,'6/13','6/20','6/27','9/26','10/4')},rookie16={size:16,dates:without(ROOKIE6,'9/13','9/20')};
export const YAMANASHI_REAL=n6Profile('yamanashi','山梨',31,lg(1,1,1),open5,open5ch,rookie16,'https://koko-soccer.com/score/4490');
export const NAGANO_REAL=n6Profile('nagano','長野',67,lg(1,1,2),open7,open7ch,rookie32,'https://koko-soccer.com/score/4395');
export const GIFU_REAL=n6Profile('gifu','岐阜',52,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4394');
export const MIE_REAL=n6Profile('mie','三重',46,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4448');
export const OKAYAMA_REAL=n6Profile('okayama','岡山',57,lg(1,1,2),open6,open6ch,rookie32,'https://koko-soccer.com/score/4438');
// B92 N6 5回目-a。新人戦は自校込みの校数から冬の県予選の4校を引いた範囲で組む。
export const AOMORI_REAL=n6Profile('aomori','青森',37,lg(1,1,1),open6,open6ch,rookie32,'https://kouryo-high-school.com/wp-content/uploads/2026/05/d78fb36958d56689f36dc7021a332b45.pdf');
export const IWATE_REAL=n6Profile('iwate','岩手',35,lg(1,1,1),open6,open6ch,rookie16,'https://www.fa-iwate.com/documents/26/26_ken_2_kousoutai_sche.pdf');
// B92 N6 5回目-b。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。
export const AKITA_REAL=n6Profile('akita','秋田',22,lg(1,1),open5,open5ch,rookie16,'https://fa-akita.net/wp/wp-content/uploads/2026/06/359bd0261020d973e507f678c09a9110.pdf');
export const YAMAGATA_REAL=n6Profile('yamagata','山形',25,lg(1,1),open5,open5ch,rookie16,'https://www.goalnote.net/detail-standings-tournament.php?tid=18989');
export const TOYAMA_REAL=n6Profile('toyama','富山',36,lg(1,1,1),open6,open6ch,rookie32,'https://toyfa.jp/file_upload/104440/_main/104440_02.pdf');
// B92 N6 6回目-a。県大会は段なしの仮設定。新人戦は県の校数-4以下。
export const ISHIKAWA_REAL=n6Profile('ishikawa','石川',35,lg(1,1,1),open6,open6ch,rookie16,'https://soccer-u18.ishikawa.jp/r08soutai/r08soutai.pdf');
export const FUKUI_REAL=n6Profile('fukui','福井',25,lg(1,1),open5,open5ch,rookie16,'https://www.fukui-fa.com/main/wp-content/uploads/2026/06/0607-kekka.pdf');
export const SHIGA_REAL=n6Profile('shiga','滋賀',49,lg(1,1,2),open6,open6ch,rookie32,'https://www.shigafa.com/kanri/wp-content/uploads/2026/04/2-2610.pdf');
// B92 N6 7回目（島根・山口・徳島）。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。
export const SHIMANE_REAL=n6Profile('shimane','島根',28,lg(1,1),open5,open5ch,rookie16,'https://www.nkt-tv.co.jp/tournament/tournament_view.php?id=73');
export const YAMAGUCHI_REAL=n6Profile('yamaguchi','山口',41,lg(1,1,1),open6,open6ch,rookie32,'https://yamaguchi-fa.com/archives/17786');
export const TOKUSHIMA_REAL=n6Profile('tokushima','徳島',24,lg(1,1),open5,open5ch,rookie16,'https://tokushima-fa.jp/post-91/');
// B92 N6 8回目（香川・愛媛・高知）。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。
// 同じ回で石川・福井・滋賀（#480）を全参加校の csv で作り直し、徳島に城ノ内中等を戻した（校数は自校込み）。
export const KAGAWA_REAL=n6Profile('kagawa','香川',34,lg(1,1,1),open6,open6ch,rookie16,'https://koko-soccer.com/news/5-koukousoccer/55995-takamatusho');
export const EHIME_REAL=n6Profile('ehime','愛媛',51,lg(1,1,2),open6,open6ch,rookie32,'https://efa.jp/meeting/46420.html');
export const KOCHI_REAL=n6Profile('kochi','高知',27,lg(1,1),open5,open5ch,rookie16,'https://www.kochi-fa.com/media-download/6603/52a52c5d82598412/');
// B92 N6 9回目（佐賀・長崎・熊本）。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。
export const SAGA_REAL=n6Profile('saga','佐賀',33,lg(1,1,1),open6,open6ch,rookie16,'https://saga-fa-2.com/championship2026/result');
export const NAGASAKI_REAL=n6Profile('nagasaki','長崎',47,lg(1,1,2),open6,open6ch,rookie32,'https://www.nfa.or.jp/kou_2/R8/sensyu26.pdf');
export const KUMAMOTO_REAL=n6Profile('kumamoto','熊本',55,lg(1,1,2),open6,open6ch,rookie32,'https://www.juniorsoccer-news.com/post-1959309');
// B92 N6 10回目（大分・宮崎・鹿児島・沖縄）。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。
export const OITA_REAL=n6Profile('oita','大分',37,lg(1,1,1),open6,open6ch,rookie32,'https://www.ofa.or.jp/wp-content/uploads/2026/08/2026sensyukenkumiawase3-1.pdf');
export const MIYAZAKI_REAL=n6Profile('miyazaki','宮崎',39,lg(1,1,1),open6,open6ch,rookie32,'https://miyazaki-fa.net/event/high-school/9321.html');
export const KAGOSHIMA_REAL=n6Profile('kagoshima','鹿児島',64,lg(1,1,2),open6,open6ch,rookie32,'https://www.kagoshima-fa.jp/nisyu/wp-content/uploads/sites/6/2026/11/e378b449e193a9a3e258654c24225cd4.pdf');
export const OKINAWA_REAL=n6Profile('okinawa','沖縄',51,lg(1,1,2),open6,open6ch,rookie32,'https://ros-cms-data.s3.ap-northeast-1.amazonaws.com/_file/7017/6d190427d7.pdf');
// B92 N6 11回目（北海道・奈良・和歌山）。県大会は段なしの仮設定。新人戦は各県の校数-4以下に収める。北海道は取れた地区の参加校だけ。
export const HOKKAIDO_REAL=n6Profile('hokkaido','北海道',121,lg(1,1,2),open7,open7ch,rookie64,'https://www.hfa-dream.or.jp/news/tournament/20260821-03/');
export const NARA_REAL=n6Profile('nara','奈良',33,lg(1,1,1),open6,open6ch,rookie16,'https://www.narafa.or.jp/relays/download/26/324/1230/14780/?file=/files/libs/15004/202611090930582853.pdf');
export const WAKAYAMA_REAL=n6Profile('wakayama','和歌山',28,lg(1,1),open5,open5ch,rookie16,'https://www.wfa.or.jp/files/libs/27404/202611152020567116.pdf');
export const PROFILES = [TEST_PROFILE, KANAGAWA_REAL, FUKUOKA_REAL, TOKYO_REAL, TOTTORI_REAL,
  SAITAMA_REAL, CHIBA_REAL, OSAKA_REAL, SHIZUOKA_REAL, MIYAGI_REAL,
  AICHI_REAL, HYOGO_REAL, KYOTO_REAL, IBARAKI_REAL,
  FUKUSHIMA_REAL, TOCHIGI_REAL, GUNMA_REAL, NIIGATA_REAL, HIROSHIMA_REAL,
  YAMANASHI_REAL, NAGANO_REAL, GIFU_REAL, MIE_REAL, OKAYAMA_REAL, AOMORI_REAL, IWATE_REAL,
  AKITA_REAL, YAMAGATA_REAL, TOYAMA_REAL, ISHIKAWA_REAL, FUKUI_REAL, SHIGA_REAL, SHIMANE_REAL, YAMAGUCHI_REAL, TOKUSHIMA_REAL,
  KAGAWA_REAL, EHIME_REAL, KOCHI_REAL, SAGA_REAL, NAGASAKI_REAL, KUMAMOTO_REAL, OITA_REAL, MIYAZAKI_REAL, KAGOSHIMA_REAL, OKINAWA_REAL,
  HOKKAIDO_REAL, NARA_REAL, WAKAYAMA_REAL];
export const isKnownProfile = id => PROFILES.some(p => p.id === id);
// 県の新規開始の構成（県データの profile の構成ID）
export function profileForPref(code) {
  const id = prefData(code).profile, profile = PROFILES.find(p => p.id === id);
  if (!profile) throw new Error(`大会の構成（${id}）がありません`);
  return profile;
}
// 進行中のゲームが使っている構成（大会に付いた構成IDから。無ければ既定）。
export const profileOfState = state => {
  const ids = Object.values(state.comps || {}).filter(c => c.profile && !['national','winterKanto','regional','interhighNational'].includes(c.code)).map(c => c.profile);
  return PROFILES.find(p => p.id === ids.at(-1)) || TEST_PROFILE;
};
