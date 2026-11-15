import { html, useState } from './vendor/preact-htm.js';
import { MENUS, INTENSITIES, changeWeek, changeDay, savePattern, loadPattern, menuForDay, menuLabel,
  growthReports, markGrowthRead, sessions } from '../sim/training.js';
import { TrainingPicture } from './trainingPicture.js';
import { ownPlayers } from '../sim/players.js';
import { dateLabel } from '../sim/clock.js';
import { ABILITY_LABELS } from './players.js';
import { AB } from '../engine/abil.js';

const keys=Object.keys(AB);
function Entry({ entry, disabled, label, update }) {
  return html`<select aria-label=${`${label}のメニュー`} value=${entry.menu} disabled=${disabled} onChange=${e=>update({...entry,menu:e.currentTarget.value})}>
    ${entry.menu==='match' ? html`<option value="match">試合（自動）</option>` : null}${Object.entries(MENUS).map(([k,m])=>html`<option value=${k}>${m.name}</option>`)}</select>
    <select aria-label=${`${label}の強度`} value=${entry.intensity} disabled=${disabled||entry.menu==='rest'} onChange=${e=>update({...entry,intensity:e.currentTarget.value})}>
    ${entry.menu==='rest' ? html`<option value=${entry.intensity}>強度なし</option>` : Object.entries(INTENSITIES).map(([k,i])=>html`<option value=${k}>${i.name}</option>`)}</select>`;
}
function DayEntries({entry,disabled,label,update}) {
  const parts=sessions(entry);
  return html`<div class="two-sessions">${parts.map((part,i)=>html`<div class="session-entry"><b>${i?'午後':'午前'}</b><${TrainingPicture} menu=${part.menu}/><${Entry} entry=${part} disabled=${disabled} label=${`${label}${i?'午後':'午前'}`} update=${value=>update(i?{...entry,pm:value}:{...entry,menu:value.menu,intensity:value.intensity,pm:parts[1]})}/></div>`)}</div>`;
}
export function TrainingScreen({ state,busy,onChange }) {
  const [tab,setTab]=useState('週間予定'),[name,setName]=useState(''),[notice,setNotice]=useState('');
  const [selected,setSelected]=useState(''),[reportId,setReportId]=useState('');
  const t=state.club.training, players=ownPlayers(state), p=players.find(p=>p.id===selected)||players[0];
  const reports=growthReports(state), report=reports.find(r=>r.id===reportId)||reports[0];
  async function update(action,message='練習設定を保存しました') {if(await onChange(action))setNotice(message);}
  const progress=p.play.ab.map((n,k)=>({k,n,from:t.baseline[p.id][k],delta:(n-t.baseline[p.id][k])/10}));
  const maxFatigue=Math.max(...players.map(p=>p.play.cond.fatigue));
  return html`<section class="training-layout" aria-label="練習画面"><main class="training-main card">
    <div class="match-tabs">${['週間予定','日別変更','成長報告'].map(v=>html`<button aria-pressed=${tab===v} onClick=${()=>setTab(v)}>${v}</button>`)}</div>
    ${tab==='週間予定' ? html`<p class="muted">毎週繰り返す予定です。当日・日別の指定が優先され、試合日は自動で「試合」になります。</p>
      <p class="muted">午前・午後は各半日分。同じメニューなら従来の1日分の効果です。</p>${t.week.map((entry,i)=>html`<section class="daily-training"><h3>${'月火水木金土日'[i]}曜日</h3><${DayEntries} entry=${entry} disabled=${busy} label=${`${'月火水木金土日'[i]}曜日`} update=${value=>update(s=>{const w=s.club.training.week.slice();w[i]=value;return changeWeek(s,w);})} /></section>`)}
      <section class="training-patterns"><h3>週間パターン</h3><div class="pattern-input"><input aria-label="パターン名" maxlength="20" placeholder="例：パス強化" value=${name} onInput=${e=>setName(e.currentTarget.value)} /><button disabled=${busy||!name.trim()} onClick=${()=>update(s=>savePattern(s,name),'週間パターンを保存しました')}>保存</button></div>
        <p class="muted">同名は上書き。5パターンまで。</p>${t.patterns.map(pattern=>html`<div class="pattern-item"><span>${pattern.name}</span><button disabled=${busy} onClick=${()=>update(s=>loadPattern(s,pattern.name),'週間パターンを適用しました')}>適用</button></div>`)}</section>` : tab==='日別変更' ? html`
      <p class="muted">その日だけ変更します。「週間予定へ戻す」で個別指定を解除できます。</p>${Array.from({length:7},(_,i)=>state.clock.day+i).map(day=>{
        const entry=menuForDay(state,day), label=day===state.clock.day?'今日':day===state.clock.day+1?'明日':dateLabel(day);
        return html`<section class="daily-training"><h3>${day<=state.clock.day+1?`${label} · ${dateLabel(day)}`:dateLabel(day)}</h3><${DayEntries} entry=${entry} label=${label} disabled=${busy||entry.automatic} update=${entry=>update(s=>changeDay(s,day,entry))} />
          ${entry.automatic ? html`<p class="muted">試合日なので固定です。</p>` : html`<button disabled=${busy||!t.overrides[day]} onClick=${()=>update(s=>changeDay(s,day,null))}>週間予定へ戻す</button><span class="muted"> ${t.overrides[day]?'日別指定あり':'週間予定'}</span>`}</section>`;
      })}` : html`
      <div class="report-controls"><label>報告<select aria-label="成長報告を選ぶ" value=${report?.id||''} onChange=${e=>setReportId(e.currentTarget.value)}>${reports.map(r=>html`<option value=${r.id}>${dateLabel(r.day)} · ${r.params.changes.length}項目</option>`)}</select></label><button disabled=${busy||!reports.some(r=>!r.done)} onClick=${()=>update(markGrowthRead,'成長報告を既読にしました')}>報告を既読にする</button></div>
        ${report ? html`<h3>${dateLabel(report.day)}の成長報告</h3><p class="muted">${Object.entries(report.params.menus).map(([menu,count])=>`${menu==='match'?'試合':MENUS[menu]?.name||menu} ${count}日`).join(' ／ ')}</p>
        ${report.params.changes.length ? report.params.changes.map(([id,k,from,to])=>html`<div class="growth-row"><span>${state.persons[id]?.name.join(' ')||'選手'}<small>${ABILITY_LABELS[keys[k]]}</small></span><b>${(from/10).toFixed(1)} → ${(to/10).toFixed(1)} <em>＋${((to-from)/10).toFixed(1)}</em></b></div>`) : html`<p>この7日間では、表示できる数値の伸びはありません。練習の蓄積は次の判定へ引き継ぎます。</p>`}` : html`<p>最初の成長報告は、練習を7日進めると届きます。</p>`}`}
    <p role="status" class="notice">${notice}</p>
  </main><aside class="training-detail card"><h2>練習と成長</h2><p>今日：${menuLabel(menuForDay(state,state.clock.day))}</p><p class=${maxFatigue>=60?'error':'muted'}>部内の最大疲労：${maxFatigue}/100</p>
    <p class="muted">休養で疲労を回復します。疲れたまま強い練習を続けると、成長効率が落ちます。</p>
    <label>成長を見る選手<select aria-label="成長を見る選手" value=${p.id} onChange=${e=>setSelected(e.currentTarget.value)}>${players.map(p=>html`<option value=${p.id}>${p.play.no} ${p.name.join(' ')} · ${p.grade}年</option>`)}</select></label>
    <p>疲労 ${p.play.cond.fatigue}/100 · 調子 ${p.play.cond.form>0?'↑':p.play.cond.form<0?'↓':'→'}</p><p class="muted">${dateLabel(t.startedDay)}の練習開始時からの比較（1〜20）。</p>
    <div class="training-growth">${progress.map(v=>html`<div class="growth-row"><span>${ABILITY_LABELS[keys[v.k]]}<span class="growth-meter"><i style=${{width:`${v.n/2}%`}}></i></span></span><b>${(v.n/10).toFixed(1)} <em>${v.delta>0?`＋${v.delta.toFixed(1)}`:'±0.0'}</em></b></div>`)}</div>
    <p class="muted">成長速度はゲーム用の調整中です。重点能力が年間＋1〜2程度伸びることを目標にしています。</p>
  </aside></section>`;
}
