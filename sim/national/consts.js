// 代表の判定・試合・大会の数値（B65 N-5 で sim/success/consts.js から移した。値は変えていない）。
// サクセスの状態（hero・クラブ・セーブ）を知らない。B23（日本代表監督モード）と共有する。sim/success/consts.js はここから再 export する。
import { NATIONS } from '../../data/nations.js';

// careers.js の THRESH（非公開）の写し: その段階にいられる総合力の目安。ずれは試験が検出する。
export const THRESH = [0, 84, 98, 112, 126, 140, 154];

// ── 日本代表（B65 N-1・設計 docs/設計/B65_日本代表チーム活動.md）。数値は案（測定して決める）。保存は版7のまま（hero.nt は任意の項目）──
// 親善の窓: 第8・20・32節の週（windows は 0 始めの節）。カップ戦の週（CUPS の weeks）と重ならない（試験が検査）。招集の判定は窓の notice 週前（週の更新のあと）。
// 窓の週は、クラブの本戦・サブ組の試合に出ない（簡易モデル）。代表の試合は games 本（N-1 は簡易の結果。遊べる試合は N-2）。
// 招集率(%) = base + diffK×(総合力 − 代表の目安) + 活躍の補正 を rateMin〜rateMax に収めたもの。目安は U-20=THRESH[1]・U-23=THRESH[2]・A代表=careers.js の NT_MIN（ntCall.js の ntMin）。
// 活躍の補正（直近 recent 節。代表の週は除く）: 採点の平均−ratingBase に ratingK・出場割合−shareBase に shareK・(得点+アシスト)/節 に scoreK（それぞれ上下限あり）。
// 出番: 初招集（追加招集）はベンチから。2回目からは先発率 = startBase + startK×(総合力−目安)。評価: 初招集 +evalFirst・以後は招集ごと +evalNext・年1回まで・上限は立場の初期値 + SUB_EVAL.cap（下がらない）。
// 戻すとき: windows を [] にすると代表は出ない（保存済みの hero.nt は残るが効かない）。
export const NT = { windows: [7, 19, 31], notice: 2, games: 2, logMax: 24,
  base: 30, diffK: 1, rateMin: 10, rateMax: 90, margin: { u20: 20, u23: 15 }, // margin: 年代別の資格の総合力に足す上乗せ（目安 + margin 以上で候補。U-20=104・U-23=113。A代表は NT_MIN のまま）。SHO 2026-12-06: base 40→30・margin 0→15（N-1）、N-3 で U-20 margin 15→20・diffK 2→1
  recent: 8, ratingBase: 6, ratingK: 20, ratingLo: -20, ratingHi: 25, shareBase: 0.5, shareK: 40, shareLo: -20, shareHi: 20, scoreK: 30, scoreHi: 15,
  extraAppear: 50, extraMin: [5, 20], startBase: 35, startK: 3, startLo: 10, startHi: 90, startMin: [60, 90], subAppear: 70, subMin: [10, 35],
  evalFirst: 3, evalNext: 1 };
// 代表。age は年齢の範囲・level はクラブの段階（TIER）の下限。A代表は年齢の制限なし・J1 のみ
export const NT_TEAMS = { u20: { name: 'U-20日本代表', age: [18, 20], level: 1 }, u23: { name: 'U-23日本代表', age: [21, 23], level: 2 }, a: { name: '日本代表', age: [18, 99], level: 3 } };
export const NT_ORDER = ['a', 'u23', 'u20']; // 資格のある代表のうち、上から先に抽選する
// 対戦国（B65 N-2）: 国の強さ表 data/nations.js。a・u23・u20 は世代横断の絶対値（日本の A代表 = 50 の1つの物差し）。日本は id 'jpn' で表に入る（相手には出さない）。
// 相手の強さは表の値をそのまま使い、主人公のいる日本代表の強さは 'jpn' の同じカテゴリの値（無い表なら 50）。差 = (相手の値 − 日本の値) × NT_GAP_K を、代表チームの強さ（ntStrength）に足す。
// 0.25 は、N-1 の仮リスト（差 −5〜+10）と同じ幅に収まる換算の係数。
export const NT_JPN = NATIONS.find((n) => n.id === 'jpn') ?? null;
export const NT_NATIONS = NATIONS.filter((n) => n.id !== 'jpn');
export const NT_GAP_K = 0.25;
export const ntRef = (team) => NT_JPN?.[team] ?? 50;
export const NT_STRENGTH_ADD = 8; // 代表チームの強さ = 目安 + この値
// 試合の得点の目安（90分あたり）
export const NT_GOAL = { FW: 0.45, LW: 0.3, RW: 0.3, AM: 0.25, CM: 0.1, DM: 0.05, CB: 0.05, LB: 0.05, RB: 0.05, GK: 0 };

// ── 代表の大会（B65 N-3）。オフ（年度更新のあと・キャンプの前）に出る。数値は案 ──
// 大会の年は、終えた季 s の s % 4 で決まる（0=ワールドカップ・1=アジアカップ＋U-20W杯・2=U-23アジアカップ・3=U-20W杯）。招集の抽選はその大会の代表だけ、ntCall.js の招集率の式（活躍は終えた季）。同じ年に2つ呼ばれることはない（A→U-23→U-20 の順）。
// 出場国: quota（地域ごとの枠）を強さ（表の値 ± 6 の揺らぎ）の上位から取り、足りない分は残りの上位で埋める。日本は必ず入る。size 国を4か国ずつの組に分け（強さの順に4つのポット）、各組の上位2か国＋成績上位の3位 third か国が決勝トーナメント。
// 決勝トーナメントは強さではなく成績順の種（1位組→2位組→3位組）で、上の種と下の種が当たる（勝ち上がりごとに組み直し）。同点は延長・PK（天皇杯と同じ規定）、組の試合は90分で引き分けあり。
export const NT_CUPS = {
  wc: { name: 'ワールドカップ', team: 'a', size: 48, third: 8, quota: { UEFA: 16, AFC: 8, CAF: 9, CONMEBOL: 6, CONCACAF: 6, OFC: 1 } },
  ac: { name: 'アジアカップ', team: 'a', size: 24, third: 4, quota: { AFC: 24 } },
  u23ac: { name: 'U-23アジアカップ', team: 'u23', size: 16, third: 0, quota: { AFC: 16 } },
  u20wc: { name: 'U-20ワールドカップ', team: 'u20', size: 24, third: 4, quota: { AFC: 4, UEFA: 5, CAF: 4, CONMEBOL: 4, CONCACAF: 4, OFC: 1 } },
};
export const NT_CUP_CYCLE = [['wc'], ['ac', 'u20wc'], ['u23ac'], ['u20wc']];
export const NT_CUP_RESULT = ['グループ敗退', 'ラウンド32敗退', 'ラウンド16敗退', '準々決勝敗退', '準決勝敗退', '準優勝', '優勝']; // hero.nt.cups の r（0〜6）
export const NT_KO_NAMES = { 32: 'ラウンド32', 16: 'ラウンド16', 8: '準々決勝', 4: '準決勝', 2: '決勝' };
