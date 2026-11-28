# 一度だけ使う変換: ui/*.css の「暗い緑系の面・線・灰緑の文字」と「黄色の強調色」を var(--tN,#元の色) にする（元の色が既定値＝見た目は変わらない）。
# 校のユニ色への色相の置き換えは ui/theme.js が --tN を上書きして行う。ui/themeTokens.js に一覧を書く。
import re,glob,colorsys,json
tokens={}
def cls(h):
    r,g,b=[int(h[i:i+2],16)/255 for i in (1,3,5)];H,L,S=colorsys.rgb_to_hls(r,g,b);H*=360
    if 25<=H<=70 and S>.5 and L>.5: return 'accent'
    if 90<=H<=200 and ((L<=.30 and S<.6) or S<.3): return 'chrome'
    if 25<=H<=70 and S<=.5 and L<=.30: return 'chrome'
    return None
def sub(line):
    if 'gradient' in line: return line
    def f(m):
        h=m.group(0).lower();c=cls(h)
        if not c: return m.group(0)
        i=tokens.setdefault(h,len(tokens));return f'var(--t{i},{h})'
    return re.sub(r'(?<![,\w#-])#[0-9a-fA-F]{6}(?![0-9a-fA-F])',f,line)
for fn in sorted(glob.glob('ui/*.css')):
    s=open(fn).read();o='\n'.join(sub(l) for l in s.split('\n'))
    if o!=s:open(fn,'w').write(o)
# 既存の var(--tN,#hex) からも一覧を作る（再実行しても同じ）
for fn in glob.glob('ui/*.css'):
    for n,h in re.findall(r'var\(--t(\d+),(#[0-9a-f]{6})\)',open(fn).read()):tokens.setdefault(h,int(n))
items=sorted((n,h,cls(h)) for h,n in tokens.items())
open('ui/themeTokens.js','w').write('// tools/themeCss.py が書く。--tN の既定色と種類（chrome=面・線・灰緑の文字 / accent=強調色）\nexport const THEME_TOKENS = '+json.dumps([[n,h,c] for n,h,c in items],ensure_ascii=False)+';\n')
print(len(items),'tokens')
