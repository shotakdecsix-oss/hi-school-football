// 2026年の歴代カードの顔（SHO 承認 2026-12-23 の値。docs/research/顔/ の CSV は旧値）。
// 公開前は Map の項目をすべて外す。省いた部品は顔の種で決まる。
const FACE_PARTS_BY_CARD_ID = new Map([
  ['wc2026-01', { shape: 3, hair: 6, tone: 13, skin: 3, eyes: 3, brow: 0, nose: 1, mouth: 3, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-02', { shape: 0, hair: 4, tone: 0, skin: 4, eyes: 1, brow: 5, nose: 1, mouth: 1, spacing: 0, mark: 4, beard: 2 }],
  ['wc2026-03', { shape: 3, hair: 4, tone: 0, skin: 0, eyes: 3, brow: 5, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-04', { shape: 2, hair: 3, tone: 13, skin: 2, eyes: 2, brow: 1, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-05', { shape: 3, hair: 11, tone: 13, skin: 1, eyes: 0, brow: 0, nose: 1, mouth: 2, spacing: 0, mark: 4, beard: 2 }],
  ['wc2026-06', { shape: 4, hair: 1, tone: 0, skin: 4, eyes: 4, brow: 5, nose: 0, mouth: 2, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-07', { shape: 2, hair: 6, tone: 13, skin: 4, eyes: 3, brow: 1, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-08', { shape: 1, hair: 1, tone: 0, skin: 4, eyes: 2, brow: 0, nose: 2, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-09', { shape: 2, hair: 3, tone: 13, skin: 0, eyes: 0, brow: 2, nose: 0, mouth: 2, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-10', { shape: 1, hair: 10, tone: 11, skin: 4, eyes: 4, brow: 2, nose: 2, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-11', { shape: 4, hair: 0, tone: 10, skin: 4, eyes: 0, brow: 1, nose: 2, mouth: 1, spacing: 0, mark: 4, beard: 2 }],
  ['wc2026-12', { shape: 4, hair: 1, tone: 13, skin: 2, eyes: 0, brow: 1, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-13', { shape: 2, hair: 10, tone: 0, skin: 0, eyes: 4, brow: 2, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-14', { shape: 4, hair: 1, tone: 13, skin: 4, eyes: 0, brow: 1, nose: 0, mouth: 2, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-15', { shape: 2, hair: 4, tone: 0, skin: 2, eyes: 1, brow: 1, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-16', { shape: 2, hair: 10, tone: 0, skin: 0, eyes: 1, brow: 2, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-17', { shape: 0, hair: 3, tone: 0, skin: 0, eyes: 1, brow: 2, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-18', { shape: 0, hair: 4, tone: 0, skin: 4, eyes: 4, brow: 5, nose: 0, mouth: 2, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-19', { shape: 3, hair: 3, tone: 13, skin: 4, eyes: 0, brow: 2, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-20', { shape: 2, hair: 16, tone: 13, skin: 4, eyes: 0, brow: 0, nose: 0, mouth: 0, spacing: 0, mark: 4, beard: 2 }],
  ['wc2026-21', { shape: 2, hair: 4, tone: 0, skin: 0, eyes: 1, brow: 2, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-22', { shape: 1, hair: 1, tone: 0, skin: 4, eyes: 0, brow: 0, nose: 1, mouth: 0, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-23', { shape: 2, hair: 9, tone: 0, skin: 4, eyes: 1, brow: 2, nose: 0, mouth: 1, spacing: 2, mark: 4, beard: 0 }],
  ['wc2026-24', { shape: 3, hair: 3, tone: 13, skin: 1, eyes: 0, brow: 2, nose: 1, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-25', { shape: 3, hair: 9, tone: 0, skin: 4, eyes: 0, brow: 5, nose: 0, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
  ['wc2026-26', { shape: 0, hair: 10, tone: 0, skin: 0, eyes: 1, brow: 3, nose: 1, mouth: 1, spacing: 0, mark: 4, beard: 0 }],
]);

export const japanWc2026FaceParts = (id) => FACE_PARTS_BY_CARD_ID.get(id);
