import {themeVars,themeBg,contrast} from '../../ui/theme.js';
import {THEME_TOKENS} from '../../ui/themeTokens.js';
import assert from 'node:assert/strict';
const kits={黄:'#f2c200',白:'#ffffff',黒:'#111111',紺:'#1b2a6b',赤:'#d62828',緑:'#1b8a3a',橙:'#ff8a00',紫:'#6a2c91',灰:'#888888'};
let worst=99;
for(const [name,main] of Object.entries(kits)){
  const v=themeVars(main);assert.equal(Object.keys(v).length,THEME_TOKENS.length,name);
  const bg=themeBg(main);
  for(const [n,orig,kind] of THEME_TOKENS){
    const c=v['--t'+n];assert.match(c,/^#[0-9a-f]{6}$/,name+n);
    if(kind==='accent'||(kind==='chrome'&&contrast(orig,'#0a1712')>=4.8)){const r=contrast(c,bg);worst=Math.min(worst,r);assert.ok(r>=4.5,`${name} t${n} ${c} on ${bg} = ${r.toFixed(2)}`);}
  }
}
assert.deepEqual(themeVars('bad'),{});
console.log('theme: ok, worst contrast',worst.toFixed(2));
