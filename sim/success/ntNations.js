// 国の強さ表（仮。B65 N-2）。国名は実名・選手名は架空（名簿は createTeammates で作る）。
// data/nations.js（ChatGPT 製の本表）が main に入ったら、ここの NATIONS をその表から作る（形を合わせるのはこのファイルだけ）。
// gap: その代表チームの強さ（ntCall.js の ntStrength）との差（N-1 の仮リストと同じ値）。style: 戦い方（std・hold・direct）。kit: シャツの色（見た目だけ）。
export const NATIONS = {
  kor: { name: '韓国', gap: 2, style: 'direct', kit: { main: '#d6202c', alt: '#ffffff' } },
  aus: { name: 'オーストラリア', gap: 0, style: 'direct', kit: { main: '#f2c418', alt: '#0b6b3a' } },
  ksa: { name: 'サウジアラビア', gap: -3, style: 'std', kit: { main: '#0e7a3d', alt: '#ffffff' } },
  irn: { name: 'イラン', gap: 1, style: 'hold', kit: { main: '#ffffff', alt: '#c9232d' } },
  qat: { name: 'カタール', gap: -5, style: 'hold', kit: { main: '#7a1b3c', alt: '#ffffff' } },
  uzb: { name: 'ウズベキスタン', gap: -4, style: 'std', kit: { main: '#2f7fd1', alt: '#ffffff' } },
  bra: { name: 'ブラジル', gap: 10, style: 'hold', kit: { main: '#f5d90a', alt: '#1d4fa8' } },
  ger: { name: 'ドイツ', gap: 10, style: 'std', kit: { main: '#ffffff', alt: '#1d1d1d' } },
  mex: { name: 'メキシコ', gap: 4, style: 'direct', kit: { main: '#12803f', alt: '#ffffff' } },
};
