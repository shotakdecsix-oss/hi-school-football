import {hash4,hashStr} from '../engine/core/rng.js';
import {PURPOSE} from './rng.js';
import {prefData} from './prefs.js';
import {PREF as KANAGAWA_PREF} from '../data/prefs/kanagawa.js';
// 2026-11-16: 県の公立一覧(2026-07-08)・私立名簿(2026-05-01)と完成名372件を照合、一致なし。
export const SCHOOL_AREAS=KANAGAWA_PREF.areas; // 神奈川の地域（県ごとの地域は県データ areas）
export const SCHOOL_STEMS=["蒼帆", "翠帆", "晴帆", "瑞帆", "風嶺", "光嶺", "碧嶺", "凪嶺", "蒼凪", "翠凪", "陽凪", "晴凪", "瑞岳", "晴岳", "光岳", "碧岳", "蒼陵", "晴陵", "瑞陵", "風杜", "碧杜", "晴杜", "瑞杜", "光汐", "翠汐", "蒼汐", "晴汐", "碧野", "瑞野", "光野", "晴野"];
export const isPlaceholderSchool=name=>/校名未設定|・試験\d+高校/.test(name);
export function nameSchool(state,school) {
  const areas=prefData(state).areas;
  const area=areas.includes(school.area)?school.area:areas.find(a=>school.name?.startsWith(a))||areas[0];
  const used=new Set(Object.values(state.schools).filter(s=>s.id!==school.id).map(s=>s.name)),start=hash4(state.meta.seed,PURPOSE.school,hashStr(school.id),1)%SCHOOL_STEMS.length;
  for(let i=0;i<SCHOOL_STEMS.length;i++){
    const name=area+SCHOOL_STEMS[(start+i)%SCHOOL_STEMS.length]+(school.kind==='private'?'学園高校':'高校');
    if(!used.has(name)){school.name=name;return;}
  }
  throw new Error('この地域の架空校名の候補が足りません');
}
export function upgradeSchoolNames(state){for(const school of Object.values(state.schools))if(isPlaceholderSchool(school.name))nameSchool(state,school);return state;}
