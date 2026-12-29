// 場面 → 曲の対応表。音声は公開 repo に入れず Vercel Blob に置く（再配布不可。assets/audio/CREDITS.md）。
// base = Blob の公開 URL の土台（例 'https://xxxx.public.blob.vercel-storage.com'。末尾の / は無し）。
//        空の間は今までの bgm01〜09 のまま。
// matchMusic = true にすると試合中も match の曲を鳴らす（SHO 2026-12-29: 試合中は音楽なし）。
export const BGM={base:'https://798uxohmwsionhzz.public.blob.vercel-storage.com',matchMusic:false};
export const TRACKS={
 title:'reboot',     // タイトル・ホーム
 daily:'iihi',       // 日常・練習
 manage:'roulette',  // 編成・戦術・結果
 vs:'survive',       // 試合前（VS紹介）・大一番
 match:'speedrush',  // 試合中（matchMusic が true のときだけ）
 national:'toumei',  // 日本代表・全国大会
 sad:'komorebi',     // 敗退・卒業
};
const HS={'ホーム':'title','選手':'manage','戦術':'manage','大会':'manage','試合':'vs','練習':'daily','行動':'daily','勧誘':'daily','部':'daily'};
export function hsScene({match,sad,national,intro,animation,page}){
 if(match)return 'match';
 if(sad)return 'sad';
 if(intro)return 'title';
 if(animation)return 'daily';
 if(national&&(page==='ホーム'||page==='試合'))return 'national';
 return HS[page]??'daily';
}
export const SCREENS={
 success:{title:'title',create:'title',alumni:'manage',offers:'manage',week:'daily',camp:'daily',campReport:'daily',report:'manage',summary:'manage',
  pre:'vs',campPre:'vs',ntPre:'vs',ntcPre:'vs',cupPre:'vs',subPre:'vs',match:'match',offseason:'sad',career:'sad'},
 pro:{home:'title',setup:'manage',roster:'manage',tactics:'manage',table:'manage',records:'manage',cup:'manage',off:'manage',match:'match'},
 national:{start:'national',cycle:'national',schedule:'national',hall:'national',call:'national',players:'manage',tactics:'manage',prep:'vs',versus:'vs',match:'match'},
};
export const screenScene=(mode,screen)=>screen==='boot'?null:SCREENS[mode][screen]??'manage';
