# tools/test.js の4つの効きの試験を「落とさず値を出す」形にして、種を増やす（測定用の一時ファイル）
import sys
p=sys.argv[1]+'/tools/test.js'; L=open(p).read().split('\n')
keys=["test('transition: 切り替え（","test('tactics: 攻撃の指示（","test('tactics: 後ろからつなぐ陣形"]
for key in keys:
    i=next(i for i,l in enumerate(L) if key in l); j=i+1
    while not L[j].startswith('});'): j+=1
    for k in range(i,j):
        L[k]=L[k].replace('assert.ok(','soft(').replace('length: 40 }, (_, i) => i + 1); // v32','length: 120 }, (_, i) => i + 1); // v32').replace('const S30 = Array.from({ length: 40 }','const S30 = Array.from({ length: 120 }')
s='\n'.join(L).replace("await test(","const soft=(c,m)=>console.log((c?'pass ':'MISS ')+m);\nawait test(",1)
open(p,'w').write(s)
