// B66 選手層分析の画面。ピッチ図の各ポジションに厚さ（棒と段階）を出し、タップで選手一覧を見る。計算は sim/depth.js。
import {html,useState,useMemo} from './vendor/preact-htm.js';
import {squadDepth,DEPTH} from '../sim/depth.js';
import {abilityValueClass} from './abilityLabels.js';
import {PlayerLabel} from './playerLabel.js';
import {RegBadge} from './regBadge.js';

// ピッチ上の位置（左=0〜100、上=0〜100）。横長で、左が自陣ゴール・右が敵陣ゴール（戦術画面の「攻める向き →」と同じ）。
// 上下は戦術画面のピッチ図と同じ向き（左サイド=LB・LW が上、右サイド=RB・RW が下）。6列は 16% 間隔で、カードの幅（CSS）は 15% 以下
export const SPOTS={GK:[8,50],CB:[25,50],LB:[25,14],RB:[25,86],DM:[42,50],CM:[58,50],AM:[75,50],LW:[75,14],RW:[75,86],FW:[92,50]};
const NAMES={GK:'ゴールキーパー',CB:'センターバック',LB:'左サイドバック',RB:'右サイドバック',DM:'守備的MF',CM:'中盤',AM:'攻撃的MF',LW:'左ウイング',RW:'右ウイング',FW:'FW'};
const STAGE_CLASS={なし:'none',薄い:'thin',ふつう:'mid',厚い:'thick'};

function Spot({d,selected,onClick}) {
  const [x,y]=SPOTS[d.pos],width=Math.min(100,Math.max(4,d.score/20*100*1.6));
  return html`<button class=${`depth-spot depth-${STAGE_CLASS[d.stage]}`} style=${{left:`${x}%`,top:`${y}%`}} aria-pressed=${selected} onClick=${onClick}
    aria-label=${`${NAMES[d.pos]} ${d.stage} 適任${d.count}人 厚さ${d.score.toFixed(1)}`}>
    <b>${d.pos}</b><span class="depth-bar"><i style=${{width:`${width}%`}}/></span><small>${d.stage}</small><small>${d.count}人</small>
  </button>`;
}
const Row=({r,note,best})=>html`<li class=${r.out?'depth-out':''}><span class="depth-who"><${PlayerLabel} player=${r.player} number=${true} grade=${true}/> <${RegBadge} player=${r.player}/>${r.out?html` <em>離脱中</em>`:null}</span>
  <span>適性 <b>${r.apt}</b>/20</span><span>能力 <b class=${abilityValueClass(r.ability)}>${r.ability.toFixed(1)}</b></span><span>相対 <b>${best?Math.round((r.eff??r.ability*(.8+r.apt/100))/best*100):0}%</b></span>${note?html`<small>${note}</small>`:null}</li>`;

export function DepthScreen({state}) {
  const [pos,setPos]=useState('CB'),[wing,setWing]=useState(false);
  const depth=useMemo(()=>squadDepth(state),[state]);
  const d=depth[pos];
  const best=Math.max(0,...[...d.fit,...d.candidates].map(r=>r.eff??r.ability*(.8+r.apt/100)));
  return html`<section class="depth-screen">
    <p class="depth-lead">各ポジションの選手層（適性${DEPTH.APT_OK}以上の選手の能力と人数から算出）。タップで選手一覧。</p>
    <div class="depth-pitch" role="group" aria-label="ポジション別の選手層">
      <div class="pitch-markings"></div><span class="attack-direction">攻める向き →</span>
      ${Object.values(depth).map(x=>html`<${Spot} key=${x.pos} d=${x} selected=${x.pos===pos} onClick=${()=>{setPos(x.pos);setWing(false);}}/>`)}
    </div>
    <div class="depth-wing" role="group" aria-label="ウイングバックの参考表示">${[['LB','左WB'],['RB','右WB']].map(([p,label])=>html`<button aria-pressed=${wing&&pos===p} onClick=${()=>{setPos(p);setWing(true);}}>${label}</button>`)}</div>
    <div class="depth-detail">
      <h3>${wing?(pos==='LB'?'左WB（LB基準）':'右WB（RB基準）'):NAMES[pos]} <small>${d.stage} · 厚さ ${d.score.toFixed(1)} · 適任 ${d.count}人（先発${d.need}＋控え${DEPTH.BACKUP}）</small></h3>
      ${d.fit.length?html`<ol>${d.fit.map((r,i)=>html`<${Row} key=${r.id} r=${r} best=${best} note=${r.out?'':i<d.need?'先発候補':i<d.need+DEPTH.BACKUP?'控え':''}/>`)}</ol>`:html`<p class="depth-empty">適任の選手がいません。</p>`}
      <h4>コンバート候補 <small>適性は${DEPTH.APT_OK}未満だが能力が高い</small></h4>
      ${d.candidates.length?html`<ol>${d.candidates.map(r=>html`<${Row} key=${r.id} r=${r} best=${best}/>`)}</ol>`:html`<p class="depth-empty">候補はいません。</p>`}
    </div>
  </section>`;
}
