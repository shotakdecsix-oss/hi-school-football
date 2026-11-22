// 試合準備の任意設定。旧セーブは未設定＝自動のまま読む。
import {tabOk} from '../render/zoneedit.js';

const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function validSetPieces(x) {
  return x===undefined || object(x)&&Object.keys(x).every(k=>['ck','fk','pk','ckStyle','fkStyle'].includes(k))&&
    ['ck','fk','pk'].every(k=>x[k]===undefined||Number.isInteger(x[k])&&x[k]>=0&&x[k]<=10)&&
    (x.ckStyle===undefined||['auto','short','cross'].includes(x.ckStyle))&&
    (x.fkStyle===undefined||['auto','short','cross','shoot'].includes(x.fkStyle));
}
export function validTenZones(x) {
  return x===undefined || object(x)&&Object.entries(x).every(([k,z])=>/^(?:[1-9]|10)$/.test(k)&&tabOk(z)&&
    ['att','def'].every(m=>z[m].every(rows=>rows.every(c=>new Set(c.split(' ')).size===c.split(' ').length))));
}
export function matchPlanFields(setup) {
  return {...(setup.setp&&Object.keys(setup.setp).length?{setp:structuredClone(setup.setp)}:{}),
    ...(setup.zones10&&Object.keys(setup.zones10).length?{zones10:structuredClone(setup.zones10)}:{})};
}
