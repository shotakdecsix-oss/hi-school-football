// クラブ名の旧名・旧表記 → 現在の名前（正本は data/proClubs.js の 2026/27 公式編成。B118）。依存なし（clubColors.js・proClubs.js から使う）。
// 古いセーブに残る名前は書き換えず、そのまま表示する。この表は色などの引き当てと名簿の照合に使う。
export const CLUB_RENAMES = { '大宮アルディージャ': 'RB大宮アルディージャ', 'レイラック滋賀': 'レイラック滋賀FC' };
// 2026/27 の名簿に無い名前（古いセーブにだけ残る。名簿の外のクラブとして、そのまま続く。色は clubColors.js に残してある）
export const RETIRED_CLUBS = ['いわてグルージャ盛岡', 'Y.S.C.C.横浜', 'アスルクラロ沼津'];
export const canonicalClub = (name) => (Object.hasOwn(CLUB_RENAMES, name) ? CLUB_RENAMES[name] : name);
