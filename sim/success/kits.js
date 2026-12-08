// 試合の画面に渡すユニフォーム [自クラブ, 相手]（見た目だけ。エンジンの入力・保存には入れない）
import { clubKit } from '../../data/clubColors.js';
import { schoolKit } from '../../data/kits.js';

export const clubKits = (state, opponent) => [clubKit(state.club.name) ?? schoolKit(null, 'success-own'), clubKit(opponent) ?? schoolKit(null, opponent)];
