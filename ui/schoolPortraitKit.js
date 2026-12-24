// 高校の演出の絵に着せる自校のユニフォーム（GK はキーパーの色）。見た目だけ
import {schoolKit,teamKit} from '../data/kits.js';
import {primaryPosition} from '../sim/players.js';

export const schoolPortraitKit = (state, player) => teamKit(schoolKit(state.schools[state.ownSchool], state.ownSchool), primaryPosition(player) === 'GK');
