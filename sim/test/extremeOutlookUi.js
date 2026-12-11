// T の見込みの画面の文字（E2）: 「？」の基準に NaN が出ない・XT_TIERS の値を変えると表示が追従する・次の段までのゲージ
import assert from 'node:assert/strict';
import {XT_TIERS} from '../../engine/extreme.js';
import {tierRuleLines,nextTierNeed,abilScaleLine} from '../../ui/extremeOutlook.js';
import {AB_ANCHOR} from '../../engine/abil.js';

const lines=tierRuleLines();
assert.equal(lines.length,XT_TIERS.length);
assert.ok(lines.every(l=>!/NaN|undefined/.test(l)),`NaN が出ない ${lines}`);
XT_TIERS.forEach((t,i)=>assert.ok(lines[XT_TIERS.length-1-i].includes(`${Math.round(t.link*100)}%`)&&lines[XT_TIERS.length-1-i].includes(t.abil.toFixed(1)),`段階${i+1}は XT_TIERS の値`));
// 値を変えると追従する（試験の中だけ書き換えて戻す）
// 能力の目盛りの説明（基準値と一番上の段から作る。NaN が出ない・追従する）
{const l=abilScaleLine();assert.ok(!/NaN|undefined/.test(l),l);assert.ok(l.includes(AB_ANCHOR.toFixed(1))&&l.includes(XT_TIERS.at(-1).abil.toFixed(1)),l);
const a=XT_TIERS.at(-1).abil;XT_TIERS.at(-1).abil=9.7;assert.ok(abilScaleLine().includes('9.7'));XT_TIERS.at(-1).abil=a;}
const keep=XT_TIERS.map(t=>({...t}));
XT_TIERS[0].link=0.61;XT_TIERS[0].abil=8.3;
assert.ok(tierRuleLines().at(-1).includes('61%')&&tierRuleLines().at(-1).includes('8.3'),'書き換えに追従');
XT_TIERS.forEach((t,i)=>Object.assign(t,keep[i]));
// 次の段までのゲージ
const [a,b,c]=XT_TIERS;
assert.equal(nextTierNeed({full:false}),null,'11人そろわない');
let n=nextTierNeed({full:true,link:a.link-0.1,abil:a.abil+1});
assert.ok(n.tier===1&&!n.link.ok&&n.abil.ok&&n.link.fill<1&&n.abil.fill===1,'連携だけ不足');
n=nextTierNeed({full:true,link:b.link,abil:a.abil});
assert.ok(n.tier===2&&n.link.ok&&!n.abil.ok&&n.abil.fill===0,'段階1の後、能力が不足（1つ下の境目から数える）');
n=nextTierNeed({full:true,link:1,abil:c.abil+1});assert.ok(n.top,'最高の段');
n=nextTierNeed({full:true,link:0,abil:0});assert.ok(n.tier===1&&!n.link.ok&&!n.abil.ok&&n.link.fill===0&&n.abil.fill===0);
// 段階1の能力のゲージの範囲は XT_TIERS から（段階1の境目 − 間隔×2 〜 段階1の境目）。境目を変えると変わる
const gap=b.abil-a.abil,mid=a.abil-gap;
assert.ok(Math.abs(nextTierNeed({full:true,link:0,abil:mid}).abil.fill-0.5)<1e-9,'能力の範囲の中ほどで半分');
const keep2=XT_TIERS.map(t=>({...t}));XT_TIERS[0].abil-=0.4;
assert.ok(nextTierNeed({full:true,link:0,abil:mid}).abil.fill>0.5,'境目を下げるとゲージが増える');
XT_TIERS.forEach((t,i)=>Object.assign(t,keep2[i]));
console.log('extremeOutlookUi OK');
