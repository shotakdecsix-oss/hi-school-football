// 場面 → 曲の対応表。音声は公開 repo に入れず Vercel Blob に置く（再配布不可。assets/audio/CREDITS.md）。
// 原則（SHO 2026-12-30）: タブ移動・日送り（練習風景の演出も）では曲を変えない。変えるのはモードの切り替え・試合の出入り・特別な出来事だけ。
// base = Blob の公開 URL の土台（例 'https://xxxx.public.blob.vercel-storage.com'。末尾の / は無し）。
//        空の間は今までの bgm01〜09 のまま。
export const BGM={base:'https://798uxohmwsionhzz.public.blob.vercel-storage.com'};
export const TRACKS={
 title:'reboot',     // タイトル（モード選択）
 vs:'survive',       // 公式戦当日のVS紹介
 match:null,         // 試合中は無音
 national:'toumei',  // 日本代表・全国大会の当日
 sad:'komorebi',     // 引退・卒業・年度末の総括
};
// ふだんプール。3分以上鳴ったら曲の切れ目で次の曲へ（sound.js）。値は始める曲の位置。
export const POOL=['iihi','roulette','reboot'];
export const POOL_START={daily:0,club:1}; // daily=高校、club=サクセス・Jリーグ
export function hsScene({match,sad,national,intro}){
 if(match)return 'match';
 if(sad)return 'sad';
 if(intro)return 'title';
 return national?'national':'daily';
}
export const SCREENS={
 success:{title:'title',create:'title',alumni:'club',offers:'club',week:'club',camp:'club',campReport:'club',report:'club',summary:'club',
  pre:'club',campPre:'club',ntPre:'club',ntcPre:'club',cupPre:'club',subPre:'club',match:'match',offseason:'sad',career:'sad'},
 pro:{home:'club',setup:'club',roster:'club',tactics:'club',table:'club',records:'club',cup:'club',off:'sad',match:'match'},
 national:{start:'national',cycle:'national',schedule:'national',hall:'national',call:'national',players:'national',tactics:'national',prep:'national',versus:'vs',match:'match'},
};
export const screenScene=(mode,screen)=>screen==='boot'?null:SCREENS[mode][screen]??(mode==='national'?'national':'club');
