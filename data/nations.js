// 国の強さ表（B65 N-2 用）。見た目・試合の結果に直接は入らない。N-2 が NT_FOES の代わりに読む。
// a／u23／u20: 日本の代表（各カテゴリ）の強さを 50 としたときの相対値（0〜100）。
// color: 通常ユニフォームの色の見立て（シャツ主色・副色。#rrggbb）。ロゴ・紋章・実在のデザインは再現しない。
// 強さの印象は SHO が見て決める。国名は実名、選手・監督の個人名は入れない。
export const NATIONS = [
  // アジア
  { id: 'kor', name: '韓国', a: 53, u23: 56, u20: 52, color: ['#c60c30', '#ffffff'] },
  { id: 'aus', name: 'オーストラリア', a: 47, u23: 46, u20: 45, color: ['#f2c500', '#00843d'] },
  { id: 'ksa', name: 'サウジアラビア', a: 44, u23: 47, u20: 43, color: ['#006c35', '#ffffff'] },
  { id: 'irn', name: 'イラン', a: 52, u23: 46, u20: 46, color: ['#ffffff', '#239f40'] },
  { id: 'qat', name: 'カタール', a: 40, u23: 42, u20: 41, color: ['#8a1538', '#ffffff'] },
  { id: 'uzb', name: 'ウズベキスタン', a: 42, u23: 52, u20: 50, color: ['#ffffff', '#1eb53a'] },
  { id: 'chn', name: '中国', a: 32, u23: 35, u20: 33, color: ['#de2910', '#ffde00'] },
  // 欧州
  { id: 'fra', name: 'フランス', a: 90, u23: 82, u20: 80, color: ['#1f3a93', '#ffffff'] },
  { id: 'esp', name: 'スペイン', a: 89, u23: 86, u20: 84, color: ['#c60b1e', '#ffc400'] },
  { id: 'eng', name: 'イングランド', a: 86, u23: 80, u20: 82, color: ['#ffffff', '#1c2f6e'] },
  { id: 'ger', name: 'ドイツ', a: 80, u23: 75, u20: 74, color: ['#ffffff', '#1d1d1d'] },
  { id: 'por', name: 'ポルトガル', a: 82, u23: 77, u20: 74, color: ['#8c1d2f', '#006600'] },
  { id: 'ned', name: 'オランダ', a: 79, u23: 72, u20: 70, color: ['#f28c28', '#1f2d6b'] },
  { id: 'ita', name: 'イタリア', a: 74, u23: 70, u20: 72, color: ['#1f5fbf', '#ffffff'] },
  // 南米
  { id: 'bra', name: 'ブラジル', a: 88, u23: 84, u20: 86, color: ['#ffdc00', '#009c3b'] },
  { id: 'arg', name: 'アルゼンチン', a: 90, u23: 83, u20: 85, color: ['#75aadb', '#ffffff'] },
  { id: 'uru', name: 'ウルグアイ', a: 70, u23: 68, u20: 72, color: ['#6cb4ee', '#1d1d1d'] },
  { id: 'col', name: 'コロンビア', a: 66, u23: 63, u20: 66, color: ['#fcd116', '#003893'] },
  // 北中米
  { id: 'mex', name: 'メキシコ', a: 58, u23: 56, u20: 55, color: ['#006847', '#ffffff'] },
  { id: 'usa', name: 'アメリカ', a: 56, u23: 55, u20: 52, color: ['#ffffff', '#1f2d6b'] },
  // アフリカ
  { id: 'mar', name: 'モロッコ', a: 68, u23: 66, u20: 64, color: ['#c1272d', '#006233'] },
  { id: 'sen', name: 'セネガル', a: 63, u23: 58, u20: 60, color: ['#ffffff', '#00853f'] },
  { id: 'egy', name: 'エジプト', a: 50, u23: 46, u20: 44, color: ['#ce1126', '#ffffff'] },
  { id: 'nga', name: 'ナイジェリア', a: 55, u23: 58, u20: 62, color: ['#008751', '#ffffff'] },
];
