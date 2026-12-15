// 顔の共通部品（ui/portrait.js の SVG と render/looks.js の3D用の顔テクスチャが同じ値を使う）。
// 種 seed から顔の特徴を決める。見た目の部品を足すときはここ（番号の割り当てを変えると全員の顔が変わる）。
// 自動生成の範囲は固定。追加パーツは描画時に番号で指定する。
export function faceFeatures(seed, overrides) {
  const part=n=>{let x=(seed^Math.imul(n+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x85ebca6b);return (x^(x>>>13))>>>0;};
  const f={shape:part(0)%5,hair:part(1)%9,eyes:part(2)%5,brow:part(3)%4,nose:part(4)%4,mouth:part(5)%4,skin:part(6)%5,spacing:part(7)%3,mark:part(8)%7,tone:part(9)%10};
  if (overrides == null) return f;
  for (const [key, max] of Object.entries(FACE_PART_MAX)) {
    const value = overrides[key];
    if (value === undefined) continue;
    if (!Number.isInteger(value) || value < 0 || value > max) throw new RangeError(`顔パーツ ${key} は 0〜${max} の整数`);
    f[key] = value;
  }
  return f;
}
const FACE_PART_MAX={shape:4,hair:17,eyes:4,brow:5,nose:3,mouth:3,skin:5,spacing:2,mark:6,tone:13,beard:4};
export const hairPaths=[
'M6 25 3 15 10 16 7 7 17 10 23 2 29 10 38 5 38 14 46 15 42 27 35 18 27 23 19 16 12 25Z',
'M5 27Q2 4 24 3Q46 4 43 29L36 19 29 32 27 18 18 28 17 16 10 25Z',
'M6 20Q7 4 24 4Q41 4 42 20L37 17Q24 11 11 18Z',
'M5 27Q1 5 22 3L24 7Q18 10 13 24ZM25 7 26 3Q47 3 43 28L35 21Z',
'M4 27Q2 4 25 3Q43 2 43 25L37 17 18 12 11 22 36 9 15 9Z',
'M5 24 7 9 13 6 36 6 42 12 43 26 35 20 35 14 13 14 13 22Z',
'M5 28Q0 23 4 17Q0 10 9 8Q9 1 17 5Q24-2 29 5Q39-1 41 10Q49 13 43 23L39 28 34 15 28 19 20 13 13 23Z',
'M5 27 7 16 5 12 14 13 12 6 21 9 25 0 31 10 40 6 39 15 46 15 41 29 34 16 23 19 15 17Z',
'M4 47Q1 25 5 11Q12 1 24 3Q43 0 44 21L46 47 37 45 38 21 30 13 23 22 15 14 10 30 11 48Z',
'M8 17Q7 3 24 2Q41 3 40 17L36 12 33 14 30 11 26 13 22 10 18 13 15 11 11 14Z',
'M7 19Q5 3 25 2Q43 3 41 17L38 12Q30 9 22 12Q15 15 12 21L10 17Z',
'M6 21Q6 4 24 4Q42 4 42 21L40 18 38 14 34 12 30 12.5 26 11.5 22 12.5 18 11.5 14 12.5 10 14 8 17Z',
'M4 30Q1 3 24 2Q47 3 44 30L41 31Q41 22 39 19Q34 21 28 20Q24 22 20 20Q14 21 9 19Q7 22 7 31Z',
'M6 22Q4 6 16 4Q24 1 32 4Q44 6 42 22L40 16Q38 11 33 10Q24 8 15 10Q10 11 8 16Z',
'M14 14Q15 5 24 1Q33 5 34 14L31 12 29 7 27 11 24 3 21 11 19 7 17 12Z',
'M15 10Q19 5 26 5.5Q20 7 16.5 11.5Z',
'M4 46Q0 38 3 30Q0 20 5 11Q12 1 24 3Q41 0 44 18Q48 26 45 32Q48 40 44 47L38 45Q40 38 37 32Q39 25 37 20L30 13 23 21 15 14 10 28Q8 36 11 46Z',
'M7 20Q6 5 24 4Q42 5 41 20L38 14Q30 10 24 11Q16 10 10 15ZM19 5Q18 0 24 0Q30 0 29 5Z'];
export const shavedSides=hair=>hair===9||hair===10||hair===11||hair===14;
export const FACE_SKIN=['#e9bd99','#c98f66','#edd0ae','#a97050','#d8a17b','#7d5038'], FACE_HAIR='#1b211e';
// 髪の色（部品番号9。黒 7割・こげ茶 2割・明るい茶 1割）。tone が無ければ黒
export const HAIR_TONES=[FACE_HAIR,'#3d291d','#68452a'];
const EXTRA_HAIR_TONES=['#d9b44a','#9a4a24','#a9a59c','#a0703e'];
export const hairColor=f=>EXTRA_HAIR_TONES[f.tone-10]??HAIR_TONES[f.tone>=9?2:f.tone>=7?1:0];
export const browColor=f=>f.tone===10||f.tone===12?'#7a6a45':FACE_HAIR;
export const EXTRA_BROWS=[
  'M13 23.4Q17 21.4 21 22.6L20.9 23.2Q17 22.3 13.2 24Z',
  'M12.3 21.9L21.6 21.5L21.8 24.2L12.4 24.5Z',
];
export const BEARD_PATHS=[null,
  'M12 35Q13 46 24 48.5Q35 46 36 35L34 36Q33 43 24 44.5Q15 43 14 36Z',
  'M19.5 38.6Q24 36.6 28.5 38.6L28 39.8Q24 38.4 20 39.8ZM21 43.4Q24 42.4 27 43.4L26.5 47.2Q24 48.6 21.5 47.2Z',
  'M20.5 43.6Q24 42.6 27.5 43.6L27 47.8Q24 49.2 21 47.8Z',
  'M8 30L10.5 30.5Q11 41 17.5 43.5Q24 40.5 30.5 43.5Q37 41 37.5 30.5L40 30Q41 44 33 49Q24 53 15 49Q7 44 8 30ZM19.5 38.8Q24 36.8 28.5 38.8L28 40Q24 38.6 20 40Z',
];
// 顔の形ごとの頭の横の半分の幅と、横の位置 x での頭の上の輪郭の高さ（ui/portrait.js の頭の道と同じ曲線。はみ出しの確認 tools/haircheck.js）
export const HEAD_W=[17,20,15,19,17];
export const HEAD_CHIN=[48,44,51,48,46];
// 刈り上げ下地は輪郭の幅に合わせ、頭頂の輪郭線まで覆う。
export function shavedBase(shape) {
  const w=HEAD_W[shape]+1,left=24-w,right=24+w;
  return `M${left} 22Q${left} 4.4 24 4.4Q${right} 4.4 ${right} 22L${right-2} 17Q24 10 ${left+2} 17Z`;
}
export function headPath(shape) {
  const w=HEAD_W[shape],chin=HEAD_CHIN[shape],left=24-w,right=24+w;
  const jaw=shape===3?`L${right-1} 40 ${right-7} 47Q24 ${chin+3} ${left+7} 47L${left+1} 40`:`Q${right} 44 24 ${chin}Q${left} 44 ${left} 30`;
  return `M${left} 20Q${left} 5 24 5Q${right} 5 ${right} 22L${right} 30${jaw}Z`;
}
// 頭のてっぺんを覆う下地の髪（頭の輪郭より一回り大きい。髪型の道の下に敷く。髪型の道だけだと束の間から頭がはみ出る）
export function hairBase(shape){const w=HEAD_W[shape],l=24-w-1,r=24+w+1;return `M${l} 19Q${l} 3.8 24 3.8Q${r} 3.8 ${r} 21L${r-3} 17Q${r-6} 11 24 11Q${l+6} 11 ${l+3} 17Z`;}
export function headTopY(shape,x){const w=HEAD_W[shape],dx=Math.min(1,Math.abs(x-24)/w),t=Math.sqrt(1-dx),u=1-t,end=x>24?22:20;return u*u*end+2*u*t*5+t*t*5;}
