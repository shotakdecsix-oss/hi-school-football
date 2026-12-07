// 顔の共通部品（ui/portrait.js の SVG と render/looks.js の3D用の顔テクスチャが同じ値を使う）。
// 種 seed から顔の特徴を決める。見た目の部品を足すときはここ（番号の割り当てを変えると全員の顔が変わる）。
export function faceFeatures(seed) {
  const part=n=>{let x=(seed^Math.imul(n+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x85ebca6b);return (x^(x>>>13))>>>0;};
  return {shape:part(0)%5,hair:part(1)%9,eyes:part(2)%5,brow:part(3)%4,nose:part(4)%4,mouth:part(5)%4,skin:part(6)%5,spacing:part(7)%3,mark:part(8)%7,tone:part(9)%10};
}
export const hairPaths=[
'M6 25 3 15 10 16 7 7 17 10 23 2 29 10 38 5 38 14 46 15 42 27 35 18 27 23 19 16 12 25Z',
'M5 27Q2 4 24 3Q46 4 43 29L36 19 29 32 27 18 18 28 17 16 10 25Z',
'M6 20Q7 4 24 4Q41 4 42 20L37 17Q24 11 11 18Z',
'M5 27Q1 5 22 3L24 7Q18 10 13 24ZM25 7 26 3Q47 3 43 28L35 21Z',
'M4 27Q2 4 25 3Q43 2 43 25L37 17 18 12 11 22 36 9 15 9Z',
'M5 24 7 9 13 6 36 6 42 12 43 26 35 20 35 14 13 14 13 22Z',
'M5 28Q0 23 4 17Q0 10 9 8Q9 1 17 5Q24-2 29 5Q39-1 41 10Q49 13 43 23L39 28 34 15 28 19 20 13 13 23Z',
'M5 27 7 16 5 12 14 13 12 6 21 9 25 0 31 10 40 6 39 15 46 15 41 29 34 16 23 19 15 17Z',
'M4 47Q1 25 5 11Q12 1 24 3Q43 0 44 21L46 47 37 45 38 21 30 13 23 22 15 14 10 30 11 48Z'];
export const FACE_SKIN=['#e9bd99','#c98f66','#edd0ae','#a97050','#d8a17b'], FACE_HAIR='#1b211e';
// 髪の色（部品番号9。黒 7割・こげ茶 2割・明るい茶 1割）。tone が無ければ黒
export const HAIR_TONES=[FACE_HAIR,'#3d291d','#68452a'];
export const hairColor=f=>HAIR_TONES[f.tone>=9?2:f.tone>=7?1:0];
// 顔の形ごとの頭の横の半分の幅と、横の位置 x での頭の上の輪郭の高さ（ui/portrait.js の頭の道と同じ曲線。はみ出しの確認 tools/haircheck.js）
export const HEAD_W=[17,20,15,19,17];
// 頭のてっぺんを覆う下地の髪（頭の輪郭より一回り大きい。髪型の道の下に敷く。髪型の道だけだと束の間から頭がはみ出る）
export function hairBase(shape){const w=HEAD_W[shape],l=24-w-1,r=24+w+1;return `M${l} 19Q${l} 3.8 24 3.8Q${r} 3.8 ${r} 21L${r-3} 17Q${r-6} 11 24 11Q${l+6} 11 ${l+3} 17Z`;}
export function headTopY(shape,x){const w=HEAD_W[shape],dx=Math.min(1,Math.abs(x-24)/w),t=Math.sqrt(1-dx),u=1-t,end=x>24?22:20;return u*u*end+2*u*t*5+t*t*5;}
