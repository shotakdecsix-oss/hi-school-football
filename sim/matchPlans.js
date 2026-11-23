// 試合準備の任意設定。旧セーブは未設定＝自動のまま読む。
import {tabOk} from '../render/zoneedit.js';

const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function validSetPieces(x) {
  return x===undefined || object(x)&&Object.keys(x).every(k=>['ck','fk','pk','ckStyle','fkStyle','ckPri','fkPri','pkPri'].includes(k))&&
    ['ckPri','fkPri','pkPri'].every(k=>x[k]===undefined||Array.isArray(x[k])&&x[k].length<=5&&x[k].every(id=>typeof id==='string')&&new Set(x[k]).size===x[k].length)&&
    ['ck','fk','pk'].every(k=>x[k]===undefined||Number.isInteger(x[k])&&x[k]>=0&&x[k]<=10)&&
    (x.ckStyle===undefined||['auto','short','cross'].includes(x.ckStyle))&&
    (x.fkStyle===undefined||['auto','short','cross','shoot'].includes(x.fkStyle));
}
export function validTenZones(x) {
  return x===undefined || object(x)&&Object.entries(x).every(([k,z])=>/^(?:[1-9]|10)$/.test(k)&&tabOk(z)&&
    ['att','def'].every(m=>z[m].every(rows=>rows.every(c=>new Set(c.split(' ')).size===c.split(' ').length))));
}
// キッカーは選手個人に優先順で指定する（ckPri/fkPri/pkPri＝選手idの配列）。エンジンへは、スタメンにいる最初の選手の持ち場番号（1〜10）に直して渡す。
// 優先順の選手が誰もピッチにいなければ自動。交代・退場で優先順の次の選手に替わることはエンジンに無いので、開始時のスタメンだけで決める。
export function engineSetPieces(setup) {
  const sp=setup.setp;
  if(!sp)return undefined;
  const o={};
  for(const [k,v] of Object.entries(sp)){if(!k.endsWith('Pri'))o[k]=v;}
  for(const k of ['ck','fk','pk']){
    const slot=(sp[k+'Pri']||[]).map(id=>setup.selection?.slice(1,11).indexOf(id)).find(i=>i>=0);
    if(slot!==undefined)o[k]=slot+1;
  }
  return Object.keys(o).length?o:undefined;
}
export function matchPlanFields(setup,engine=false) {
  const setp=engine?engineSetPieces(setup):setup.setp&&Object.keys(setup.setp).length?setup.setp:undefined;
  return {...(setp?{setp:structuredClone(setp)}:{}),
    ...(setup.zones10&&Object.keys(setup.zones10).length?{zones10:structuredClone(setup.zones10)}:{})};
}
