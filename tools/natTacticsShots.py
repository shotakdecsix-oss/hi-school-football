# B23 戦術設定の画面確認（周期の画面・ベース戦術・試合戦術・試合）。repo 直下で python3 -m http.server 8765 を起動してから
#   python3 tools/natTacticsShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/natshots'
CHROME = '/usr/bin/google-chrome'
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'natShots.py'), encoding='utf-8').read()
MEASURE = src.split('MEASURE = """')[1].split('"""')[0].replace('\\\\', '\\')
def shot(pg, tag, w, h):
    pg.wait_for_timeout(500); m = pg.evaluate(MEASURE); pg.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'], **({'executable_path': CHROME} if os.path.exists(CHROME) else {}))
    for (w, h) in [(844, 390), (667, 375)]:
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); pg.locator('.nat-pool').nth(1).click(); pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row')
        pg.click('button:has-text("確定")'); pg.wait_for_timeout(500)
        if pg.locator('button:has-text("はい")').count(): pg.click('button:has-text("はい")')
        pg.wait_for_selector('.nat-cycle'); shot(pg, '01_周期', w, h)
        pg.click('.nat-next button:has-text("戦術")'); pg.wait_for_selector('.tactics-screen'); shot(pg, '02_スタメン', w, h)
        print('scroll', pg.evaluate("() => { const e=document.querySelector('.tactics-screen .screen-body'); const before=[e.clientHeight,e.scrollHeight]; e.scrollTop=1e5; const r=[...before,e.scrollTop]; return r }"))
        shot(pg, '02b_下まで', w, h); pg.evaluate("() => { document.querySelector('.tactics-screen .screen-body').scrollTop=0 }")
        for i, t in enumerate(['スタイル', 'ポジショニング', 'セットプレー', '個人指示', 'プリセット']):
            pg.click(f'.tactics-screen .soft-tabs button:has-text("{t}")'); shot(pg, f'0{i+3}_{t}', w, h)
        pg.click('.tactics-screen .soft-tabs button:has-text("スタメン")'); pg.select_option('select[aria-label="フォメ"]', '4-3-3')
        pg.locator('.tactics-screen header > button').last.click(); pg.wait_for_timeout(600); shot(pg, '08_保存後', w, h)
        pg.click('.nat-tactics .bar-head > button:first-child'); pg.wait_for_selector('.nat-cycle')
        pg.click('.nat-next button:has-text("試合")'); pg.wait_for_selector('.match-preparation'); shot(pg, '09_試合戦術', w, h)
        for t in ['当日指示', 'セットプレー', '個人指示']:
            pg.click(f'.match-preparation .soft-tabs button:has-text("{t}")'); shot(pg, f'10_{t}', w, h)
        pg.click('button:has-text("試合開始")'); pg.wait_for_selector('.match-screen', timeout=60000); shot(pg, '11_試合', w, h)
        print('errors', errs)
    b.close()
