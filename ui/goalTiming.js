// ゴール直後はネットの動きを見せる。PK戦の結果表示は従来どおり。
export let GOAL_DELAY_MS = 900;
// 3D表示中は、選手の喜び・落胆（render/celebrate.js の CEL_S）を見せてから演出を出す
export const set3dGoalDelay = on => { GOAL_DELAY_MS = on ? 5000 : 900; };
