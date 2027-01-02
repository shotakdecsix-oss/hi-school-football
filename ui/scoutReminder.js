// 高校ホーム: 視察・勧誘の期間（10/1〜1/31）だけ、マネージャーの声かけと入り口を出す。期間と使えない条件は行動の画面と同じ。
import {html} from './vendor/preact-htm.js';
import {GuideMessage} from './guide.js';
import {LineIcon} from './lineIcon.js';
import {actionUsed,recruitingOpen,RECRUIT_LIMIT} from '../sim/recruiting.js';

export function ScoutReminder({state,onNavigate}) {
  if(!recruitingOpen(state))return null;
  const noSearch=actionUsed(state)||state.recruit.pool.length>=RECRUIT_LIMIT;
  return html`<section class="home-scout" aria-label="視察・候補探し"><${GuideMessage}><p>来春の部員、探しませんか？</p><//>
    <div class="home-scout-actions"><button type="button" class="home-act" onClick=${()=>onNavigate('勧誘')}><${LineIcon} name="target"/>視察</button><button type="button" class="home-act" disabled=${noSearch} onClick=${()=>onNavigate('候補探し')}>候補探し</button></div></section>`;
}
