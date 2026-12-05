import {EV, SP, HL, PA_D, PA_HW, TICK_HZ} from '../engine/consts.js';
import {applyLineupEvent} from './lineup.js';
export const INJURY_KIND = ['', 'bruise', 'sprain', 'strain'];
export const INJURY_LABEL = ['', '打撲', '捻挫', '肉離れ'];

export const recordedChance = e => e[1] === EV.SHOT && e.length >= 8 && e[4] >= 0.20 && e[4] <= 1;

export const STORY_WINDOW = 10 * TICK_HZ;
const RESTART_LABEL = {[SP.FK]: '間接FK', [SP.DFK]: '直接FK', [SP.PEN]: 'PK'};
const CARD_LABEL = {1: '警告', 2: '退場', 3: '2枚目の警告で退場'};
export const infringement = type => type === EV.FOUL || type === EV.OFFSIDE;
export const disciplineEvent = e => infringement(e[1]) || e[1] === EV.CARD || e[1] === EV.RESTART && !!RESTART_LABEL[e[2]];
const foulCard = (foul, card) => foul?.[1] === EV.FOUL && card?.[1] === EV.CARD &&
  foul[0] === card[0] && foul[2] === card[2] && foul[3] === card[3] && !!CARD_LABEL[card[4]];
const restartFor = e => e[1] === EV.OFFSIDE ? SP.FK : e[7] === 1 ? SP.PEN : SP.DFK;
const teamLabel = team => team === 0 ? '自校' : '相手';

function infringementPlace(team, half, x, y) {
  if (!Number.isFinite(x) || (team !== 0 && team !== 1)) return '';
  const forward = x * ((team === 0) === (half % 2 === 1) ? 1 : -1);
  if (forward === 0) return '中央';
  const side = forward < 0 ? '自陣' : '敵陣';
  return Math.abs(forward) >= HL - PA_D && Number.isFinite(y) && Math.abs(y) <= PA_HW ? `${side}エリア付近` : side;
}

export function disciplineText(e, prev, next, half, name) {
  const [, type, team, slot] = e;
  if (infringement(type)) {
    const foul = type === EV.FOUL, restart = restartFor(e), pk = restart === SP.PEN;
    const place = pk ? '自陣エリア内' : infringementPlace(team, half, e[foul ? 5 : 4], e[foul ? 6 : 5]);
    const actor = `${teamLabel(team)}の${name(slot)}が${place ? place + 'で' : ''}`;
    if (!foul) return `${actor}オフサイド、攻撃が止まり${teamLabel(1 - team)}の間接FK`;
    const result = e[7] === 0 || pk ? RESTART_LABEL[restart] : 'FK';
    const card = foulCard(e, next) ? `・${CARD_LABEL[next[4]]}` : '';
    return `${actor}ファウル、${teamLabel(1 - team)}の${result}${card}`;
  }
  if (type === EV.CARD) return foulCard(prev, e) ? '' : `${name(slot)}：${CARD_LABEL[e[4]] ?? '退場'}`;
  return `${teamLabel(Math.floor(slot / 11))}の${name(slot)}が${RESTART_LABEL[team]}で再開`;
}

const eventKey = e => `${e[0]}:${e[1]}`;
const COUNT_FIELDS = [['ファウル', 'fouls', 29], ['オフサイド', 'offs', 28], ['警告', 'yel', 31], ['退場', 'red', 31]];

export function matchDiscipline(events, stats, engine) {
  const counts = [{fouls: 0, offs: 0, yel: 0, red: 0}, {fouls: 0, offs: 0, yel: 0, red: 0}];
  const important = new Set(), beforeGoal = new Set();
  let offence = null, restart = null;
  for (let i = 0; i < events.length; i++) {
    const e = events[i], [tick, type, team, slot, card] = e;
    if (infringement(type)) {
      if (counts[team]) counts[team][type === EV.FOUL ? 'fouls' : 'offs']++;
      if (restartFor(e) === SP.PEN) important.add(eventKey(e));
      offence = e;
      restart = null;
    } else if (type === EV.CARD) {
      if (counts[team] && CARD_LABEL[card]) counts[team][card === 1 ? 'yel' : 'red']++;
      if (card === 2 || card === 3) important.add(eventKey(foulCard(events[i - 1], e) ? events[i - 1] : e));
    } else if (type === EV.RESTART) {
      restart = offence && restartFor(offence) === team && Math.floor(slot / 11) === 1 - offence[2] ? tick : null;
      if (restart === null) {
        if (team === SP.PEN) important.add(eventKey(e));
        offence = null;
      }
    } else if (type === EV.GOAL) {
      if (restart !== null && team === 1 - offence[2] && tick - restart <= STORY_WINDOW) {
        const key = eventKey(offence);
        important.add(key);
        beforeGoal.add(key);
      }
      offence = restart = null;
    } else if ([EV.OUT, EV.HALF, EV.ET, EV.FULL, EV.PK].includes(type) || type === EV.SHOT && offence && team === offence[2]) {
      offence = restart = null;
    }
  }
  const rows = COUNT_FIELDS.map(([label, field, version]) => ({
    label, values: counts.map((team, k) => stats?.teams?.[k]?.s?.[field] ?? (engine >= version || team[field] > 0 ? team[field] : null)),
  })).filter(row => row.values.some(value => value !== null));
  return {rows, important, beforeGoal};
}

export const disciplineKey = ({t, type}) => `${t}:${type}`;

// スロットにその時点でいた人物へ帰属させる。交代なしの追記（離脱=2）は同じ怪我にまとめる。
export function matchInjuries(input, events, until = Infinity) {
  const teams=input.teams.map(t=>t.players.slice()), injuries=new Map();
  for(const e of events){
    if(e[0]>until)continue;
    if(e[1]===EV.INJURY){
      const p=teams[e[2]]?.[e[3]-e[2]*11];if(!p||!INJURY_KIND[e[4]])continue;
      const key=`${e[2]}:${p.id}`,old=injuries.get(key);
      injuries.set(key,{id:p.id,player:p,team:e[2],slot:e[3]-e[2]*11,kind:INJURY_KIND[e[4]],kindCode:e[4],t:old?.t??e[0],out:e[5],noSub:e[5]===2||!!old?.noSub});
    }else applyLineupEvent(teams,e,input);
  }
  return [...injuries.values()];
}

export function matchXg(events, engine) {
  return [0,1].map(team=>{
    const shots=events.filter(e=>e[1]===EV.SHOT&&e[2]===team);
    if(!shots.length)return engine>=40?0:null;
    if(shots.some(e=>e.length<8||!Number.isFinite(e[4])||e[4]<0||e[4]>1))return null;
    return shots.reduce((sum,e)=>sum+Math.round(e[4]*1000),0)/1000;
  });
}
