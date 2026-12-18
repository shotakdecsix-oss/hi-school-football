import {prefInfo} from '../data/prefs/index.js';
export const startingAbility={weak:0,standard:18,strong:36};
export const STANDING_ANCHOR={weak:0,standard:50,strong:100}; // 学校の格（standing.js）の開始値
export const startingShift={weak:38,standard:0,strong:0}; // 入学時の能力の下げ幅（弱小スタートは最低ランク側から。値は測定で決める）
export function validStart(start) {
  return prefInfo(start?.pref)?.detail===true&&['public','private'].includes(start.schoolKind)&&Object.hasOwn(startingAbility,start.level);
}
export function customSchoolName(value) {
  if(typeof value!=='string')throw new Error('校名を入力してください');
  const name=value.trim();
  if(name.length>24||/[\r\n\u0000-\u001f（）]/.test(name))throw new Error('校名は24文字以内で入力してください');
  return name&&!name.endsWith('高校')&&!name.endsWith('高等学校')?name+'高校':name;
}

export const ENTRY_DROP = 22;   // 新入部員（勧誘・一般入部とも）の能力の一律の下げ幅。開始時の部員（startConditions）は対象外。2026-12-19 SHO: 1年の A は「2年で S になってプロへ行く逸材」で標準校にはほぼ居ない
