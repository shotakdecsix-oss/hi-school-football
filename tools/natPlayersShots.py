# B23 選手の画面の確認。repo 直下で python3 -m http.server 8765 を起動してから python3 tools/natPlayersShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/natshots'
CHROME = '/usr/bin/google-chrome'
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'natShots.py'), encoding='utf-8').read()
MEASURE = src.split('MEASURE = """')[1].split('"""')[0].replace('\\\\', '\\')
def shot(pg, tag, w, h):
    pg.wait_for_timeout(400); m = pg.evaluate(MEASURE); pg.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'], **({'executable_path': CHROME} if os.path.exists(CHROME) else {}))
    for (w, h) in [(844, 390), (667, 375)]:
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); pg.locator('.nat-pool').nth(1).click(); pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row')
        shot(pg, '01_招集', w, h)
        pg.locator('.nat-peek-btn').first.click(); pg.wait_for_selector('.nat-peek'); shot(pg, '02_招集から能力', w, h)
        pg.click('.nat-close'); pg.click('button:has-text("確定")'); pg.wait_for_timeout(500)
        if pg.locator('button:has-text("はい")').count(): pg.click('button:has-text("はい")')
        pg.wait_for_selector('.nat-cycle'); shot(pg, '03_周期', w, h)
        pg.click('.nat-side2 button:has-text("選手")'); pg.wait_for_selector('.nat-players')
        pg.click('.nat-list-side button:has-text("MF")'); shot(pg, '04_一覧', w, h)
        pg.click('.nat-captain button'); pg.wait_for_timeout(500); shot(pg, '04b_主将', w, h)
        pg.click('.nat-list-side button:has-text("戻る")'); pg.click('.nat-next button:has-text("試合")'); pg.wait_for_selector('.match-preparation'); shot(pg, '04c_試合戦術', w, h)
        pg.click('.nat-tactics .bar-head > button:first-child'); pg.click('.nat-side2 button:has-text("選手")'); pg.wait_for_selector('.nat-players'); pg.click('.nat-list-side button:has-text("MF")')
        if pg.locator('select[aria-label="比べる大会"]').count() == 0:
            for i in range(pg.locator('.nat-prow').count()):
                pg.locator('.nat-prow').nth(i).click()
                if pg.locator('select[aria-label="比べる大会"]').count(): break
        pg.select_option('select[aria-label="比べる大会"]', index=1); shot(pg, '05_比較', w, h)
        for t in ['個別', '適性', '特性']:
            pg.click(f'.nat-detail [role=tab]:has-text("{t}")'); shot(pg, f'06_{t}', w, h)
        print('errors', errs)
    b.close()
