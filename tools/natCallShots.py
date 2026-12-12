# B23 招集の都度化の画面確認。開始→最初の招集（おまかせ入り）→周期→窓ごとの招集（戻る・おまかせ）→試合前の招集→W杯の26人を撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: repo 直下で python3 -m http.server 8765 を起動してから  python3 tools/natCallShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/log/2026-12-12_B23-call-each'
SIZES = [(844, 390), (667, 375)]
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(__file__), 'natShots.py'), encoding='utf-8').read()
MEASURE = src.split('MEASURE = """')[1].split('"""')[0]
def shot(page, tag, w, h):
    page.wait_for_timeout(500); m = page.evaluate(MEASURE); page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False)); return m
def count(page): return page.inner_text('.nat-count').split('/')[0].strip()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for (w, h) in SIZES:
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); pg.locator('.nat-pool').nth(1).click(); pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row')
        print('初回の人数', count(pg)); shot(pg, '01_最初の招集', w, h)
        pg.click('button:has-text("確定")'); pg.wait_for_selector('.nat-cycle'); shot(pg, '02_周期_招集済み', w, h)
        pg.click('button[aria-label="招集"]'); pg.wait_for_selector('.nat-row'); shot(pg, '03_窓の招集', w, h)
        pg.click('button[aria-label="おまかせ"]'); print('おまかせ後', count(pg)); pg.click('button[aria-label="全部はずす"]'); print('全部はずす後', count(pg))
        pg.click('button[aria-label="おまかせ"]'); pg.click('button[aria-label="戻る"]'); pg.wait_for_selector('.nat-cycle')
        for _ in range(2): pg.click('button[aria-label="この試合を簡易で"]'); pg.wait_for_timeout(300)
        print('窓のあと 招集ボタン', pg.locator('button[aria-label="招集"] svg').count(), 'disabled', pg.locator('button[aria-label="招集"]').is_disabled())
        pg.click('button:has-text("試合")'); pg.wait_for_selector('.nat-call'); print('試合前の招集', pg.inner_text('.nat-kind')); shot(pg, '04_試合前の招集', w, h)
        pg.click('button:has-text("確定")'); pg.wait_for_selector('.match-screen', timeout=30000); shot(pg, '05_試合', w, h)
        print('errors', errs)
    b.close()
