// 現在配布中の公開入力は10行。エンジンの5×6反映時はここを更新し、旧配置の移行を追加する。
export const ZONE_ROWS=10,ZONE_COLUMNS=5;
export function region(cells) {
  const points=cells.split(' ').map(c=>[+c[0],c.charCodeAt(1)-97]);
  return {r:points.reduce((s,p)=>s+p[0],0)/points.length,l:points.reduce((s,p)=>s+p[1],0)/points.length,
    r0:Math.min(...points.map(p=>p[0])),r1:Math.max(...points.map(p=>p[0])),l0:Math.min(...points.map(p=>p[1])),l1:Math.max(...points.map(p=>p[1]))};
}
export function zoneCoverage(phase,rows=ZONE_ROWS) {
  const counts=Array(rows*ZONE_COLUMNS).fill(0);
  for(const cells of phase){const g=region(cells);if(g.r0<0||g.r1>=rows||g.l0<0||g.l1>=ZONE_COLUMNS)throw new Error('配置のグリッド版が一致しません');
    for(let r=g.r0;r<=g.r1;r++)for(let l=g.l0;l<=g.l1;l++)counts[r*ZONE_COLUMNS+l]++;}
  return counts;
}
export function toggleZone(cells,code){const a=cells.split(' '),i=a.indexOf(code);if(i>=0){if(a.length>1)a.splice(i,1);}else{a.push(code);if(a.length>3)a.shift();}return a.join(' ');}
