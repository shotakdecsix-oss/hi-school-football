def sub(f,a,b):
    s=open(f).read(); assert s.count(a)==1,(f,a); open(f,'w').write(s.replace(a,b))
RUN_OLD="running: menu('走り込み',10,{STM:100,WRK:80,AGG:40}),"
RUN_NEW="running: menu('走り込み',8,{STM:100,WRK:80,AGG:40,SPD:60,ACC:50,STR:40,BAL:30}),"
for v in 'AB': sub(f'/tmp/e/{v}/sim/training.js',RUN_OLD,RUN_NEW)
f='/tmp/e/B/sim/training.js'
# B: 1日ぶんの項目の合計が 500 に満たないメニューは 500 まで引き上げる
sub(f,"const specific=weightFor(keeper,e,k)*1.65;","const specific=weightFor(keeper,e,k)*1.65*menuScale(e.menu);")
sub(f,"const abilityKeys=Object.keys(AB),","const MENU_TOTAL=500,menuScale=id=>{const sum=Object.values(MENUS[id].weights).reduce((a,b)=>a+b,0);return sum>0?Math.max(1,MENU_TOTAL/sum):1;};\nconst abilityKeys=Object.keys(AB),")
sub(f,"export const GROW_K=7.5;","export const GROW_K=6.7;")
