// 大会タブの色分け。大会の種類ごとの色はここだけで決める（白い文字が読める濃さ。sim/test/competitionColors.js）。
// 色だけに頼らず、色を付ける場所には大会名も出す。
export const COMPETITION_COLORS={interhigh:'#b3261e',championship:'#1d4ed8',rookie:'#146c39',league:'#6d28d9',invitation:'#8a5300',friendly:'#475569'};
// 大会のコード → 種類。全国大会は予選と同じ色、冬の地域大会は新人戦の続きとして同じ色。
export const COMPETITION_KINDS={interhigh:'interhigh',interhighNational:'interhigh',championship:'championship',national:'championship',rookie:'rookie',winterKanto:'rookie',regional:'rookie',league:'league',invitation:'invitation',friendly:'friendly'};
export const competitionColor=code=>COMPETITION_COLORS[COMPETITION_KINDS[code]]||COMPETITION_COLORS.friendly;
export const competitionStyle=code=>`--comp:${competitionColor(code)}`;
