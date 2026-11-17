export const startingAbility={weak:0,standard:18,strong:36};
export function validStart(start) {
  return start?.pref==='kanagawa'&&['public','private'].includes(start.schoolKind)&&Object.hasOwn(startingAbility,start.level);
}
export function customSchoolName(value) {
  if(typeof value!=='string')throw new Error('校名を入力してください');
  const name=value.trim();
  if(name.length>24||/[\r\n\u0000-\u001f（）]/.test(name))throw new Error('校名は24文字以内で入力してください');
  return name&&!name.endsWith('高校')&&!name.endsWith('高等学校')?name+'高校':name;
}
