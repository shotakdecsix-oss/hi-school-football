import { RULES } from '../data/rules.js';

export const NATIONAL_RULES=[
  {...RULES.sensyuken,et:0},
  {...RULES.sensyuken,half:45,et:0},
  {...RULES.sensyuken,half:45}
];
export const WINTER_CUPS={
  national:{name:'全国選手権（試験版）',dates:[[1,4],[1,9],[1,11]],rules:NATIONAL_RULES[0],
    roundRules:NATIONAL_RULES, source:'https://www.jfa.jp/news/00036941/'},
  winterKanto:{name:'冬の関東大会県予選（試験版）',dates:[[1,16],[1,30],[2,7]],rules:RULES.interhigh,maxGrade:2,
    source:'https://kanagawa-fa.gr.jp/wp-content/uploads/2026/04/r08_keikaku.pdf?20260406='}
};

// 動作確認用。実際の校数・地区配分・K1〜K6を表す設定ではない。
// 実規模化ではここを公式資料に基づく学校・チーム・大会定義へ置き換える。
export const TEST_PROFILE = {
  id: 'kanagawa-test32-v1', label: '32校の動作確認版', schoolCount: 32, leagueSize: 10,
  leagueDates: [[4,11],[4,25],[5,9],[5,23],[6,6],[6,20],[7,4],[7,18],[8,1],
    [8,15],[8,29],[9,12],[9,19],[10,3],[10,17],[11,14],[11,28],[12,19]],
  cups: [
    { code: 'interhigh', name: '総体県予選（試験版）', size: 32,
      dates: [[4,29],[5,10],[5,30],[6,14],[6,17]], rules: RULES.interhigh, finalRules: RULES.interhighFinal,
      source: 'https://www.kanagawa-fa.gr.jp/cms/h-school/2026/inter-high/' },
    { code: 'championship', name: '選手権県予選（試験版）', size: 32,
      dates: [[6,13],[6,27],[9,27],[10,24],[11,8]], rules: RULES.sensyuken,
      source: 'https://www.kanagawa-fa.gr.jp/cms/h-school/2026/alljpn-hs/' },
    { code: 'rookie', name: '新人戦・地区（試験版）', size: 8,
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
  id: 'kanagawa-real170-v1', label: '実在校名170校の検証版', schoolCount: 170, realSchools: true,
  // 県リーグの段（1組10校）。K1・K2 は1組、K3 以下は地区別の組。年度末に昇降格（sim/leagueTiers.js）。
  tiers: [{code:'K1',blocks:1},{code:'K2',blocks:1},{code:'K3',blocks:2},{code:'K4',blocks:3},{code:'K5',blocks:4},{code:'K6',blocks:6}],
  cups: [
    { ...TEST_PROFILE.cups[0], name: '総体県予選（検証版）', size: 170, dates: [[4,4],[4,12],[4,18],[4,29],[5,10],[5,30],[6,14],[6,17]] },
    { ...TEST_PROFILE.cups[1], name: '選手権県予選（検証版）', size: 170, dates: [[5,2],[5,4],[5,16],[6,13],[6,27],[9,27],[10,24],[11,8]] },
    { ...TEST_PROFILE.cups[2], name: '新人戦・県（検証版）', size: 64, dates: [[9,5],[9,13],[10,10],[10,31],[11,21],[12,6]] }
  ],
  note: '検証用の日程・参加数・方式です。校名は実在校ですが、強さはイメージで、県の実際の組合せ・成績ではありません。'
};
export const PROFILES = [TEST_PROFILE, KANAGAWA_REAL];
export const isKnownProfile = id => PROFILES.some(p => p.id === id);
// 進行中のゲームが使っている構成（大会に付いた構成IDから。無ければ既定）。
export const profileOfState = state => {
  const ids = Object.values(state.comps || {}).filter(c => c.profile && c.code !== 'national' && c.code !== 'winterKanto').map(c => c.profile);
  return PROFILES.find(p => p.id === ids.at(-1)) || TEST_PROFILE;
};
