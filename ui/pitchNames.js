// 描画APIに渡す短い名札だけを作る。試合入力の名前・記録は変えない。
export function pitchNames(teams) {
  const players=(teams||[]).flat(),surnames=players.map(p=>String(p?.name||'').trim().split(/[\s　]+/)[0]);
  return players.map((p,i)=>{
    if(!p)return null;
    const full=String(p.name||'').trim().split(/[\s　]+/),same=surnames.filter(n=>n===surnames[i]).length>1;
    const label=same?full.join('·'):full[0],chars=Array.from(label);
    return {no:p.no,name:chars.length>8?chars.slice(0,7).join('')+'…':label};
  });
}
