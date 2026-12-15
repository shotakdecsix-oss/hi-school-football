# B23 H-4 の画面確認。殿堂のプールで開始→招集→選手の詳細を撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: python3 -m http.server 8765 を repo の直下で起動してから  python3 tools/hallLinkShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
exec(open(os.path.join(os.path.dirname(__file__), 'hallShots.py'), encoding='utf-8').read().split("SEED =")[0].split("MEASURE =")[0].replace("OUT = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != 'nogk' else 'docs/log/2026-12-15_B23-H3画面確認'", "OUT = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != 'nogk' else 'docs/log/2026-12-15_B23-H4画面確認' + ('_GK補充' if 'nogk' in sys.argv else '')"))
OUT = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != 'nogk' else 'docs/log/2026-12-15_B23-H4画面確認' + ('_GK補充' if 'nogk' in sys.argv else '')
MEASURE = open(os.path.join(os.path.dirname(__file__), 'hallShots.py'), encoding='utf-8').read().split('MEASURE = """')[1].split('"""')[0]
NGK = 0 if "nogk" in sys.argv else 3
SEED = """async () => {
  const { newNational, squadPool } = await import('/sim/national/save.js'); const { hallEntry } = await import('/sim/hall/save.js'); const { createHallStore } = await import('/sim/hall/store.js');
  const base = squadPool(newNational(5, { mode: 'history' })), gks = base.filter((p) => p.play.mainPosition === 'GK'), outs = base.filter((p) => p.play.mainPosition !== 'GK');
  const list = [...gks.slice(0, NGK), ...outs.slice(0, 25 - NGK)].map((p, i) => hallEntry({ ...p, id: `${i % 3 ? 'hs' : 'sx'}:${i}`, play: { ...p.play, no: 1 + i } },
    { from: i % 3 ? 'hs' : 'sx', school: i % 3 ? '横浜碧岳高校' : null, year: i % 3 ? 2030 + i : null, age: 24, at: i % 4 ? 'peak' : 'current' }));
  await createHallStore().add(list); return list.length;
}"""
SEED = SEED.replace("NGK", str(NGK))
os.makedirs(OUT, exist_ok=True)
def shot(page, tag, w, h):
    page.wait_for_timeout(350); m = page.evaluate(MEASURE); page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False))
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in [(844, 390), (667, 375)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto('http://localhost:8765/national.html?go=new'); pg.wait_for_selector('.nat-pool')
        shot(pg, '01_開始_殿堂なし', w, h)
        pg.locator('.nat-pool').nth(0).click(force=True); shot(pg, '02_殿堂なし_理由', w, h)
        print('seed', pg.evaluate(SEED))
        pg.goto('http://localhost:8765/national.html?go=new'); pg.wait_for_selector('.nat-pool'); pg.wait_for_timeout(500)
        pg.locator('.nat-pool').nth(0).click(); shot(pg, '03_開始_殿堂', w, h)
        pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row'); shot(pg, '04_招集', w, h)
        pg.locator('.nat-peek-btn').first.click(); pg.wait_for_selector('.nat-detail'); shot(pg, '05_詳細', w, h)
        print('詳細', pg.inner_text('.nat-detail header small')); print('JSエラー', errs[:3]); ctx.close()
    b.close()
