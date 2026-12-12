# B23 E-1 の画面確認。2次・3次の順位表、周期の画面、成績を撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: repo 直下で python3 -m http.server 8765 を起動してから  python3 tools/natQualShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/log/2026-12-12_B23-E1画面確認'
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(__file__), 'natShots.py'), encoding='utf-8').read()
MEASURE = src.split('MEASURE = """')[1].split('"""')[0].replace('\\\\', '\\')
def shot(page, tag, w, h):
    page.wait_for_timeout(400); m = page.evaluate(MEASURE)
    over = page.evaluate("() => { const e = document.querySelector('.nat-over-body'); return e ? [e.scrollHeight, e.clientHeight] : null }")
    page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False), '順位表の中身/枠の高さ', over)
def heading(page): return page.inner_text('.nat-next h2')
def step_until(page, text):
    for _ in range(16):
        if text in heading(page): return True
        page.click('button[aria-label="この段を簡易で"]'); page.wait_for_timeout(250)
    return False
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for (w, h) in [(844, 390), (667, 375)]:
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); pg.locator('.nat-pool').nth(1).click(); pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row')
        pg.click('button:has-text("確定")'); pg.wait_for_selector('.nat-cycle')
        if pg.locator('button:has-text("はい")').count(): pg.click('button:has-text("はい")')
        step_until(pg, 'W杯予選'); shot(pg, '01_2次の窓', w, h)
        pg.click('button[aria-label="この段を簡易で"]'); pg.wait_for_timeout(300)
        pg.click('button[aria-label="予選の順位表"]'); shot(pg, '02_2次の順位表', w, h); pg.click('.nat-over button:has-text("閉じる")')
        step_until(pg, '3次')
        for _ in range(2): pg.click('button[aria-label="この段を簡易で"]'); pg.wait_for_timeout(300)
        pg.click('button[aria-label="予選の順位表"]'); shot(pg, '03_3次の順位表', w, h)
        if pg.locator('.nat-qual button:has-text("2次")').count():
            pg.click('.nat-qual button:has-text("2次")'); shot(pg, '04_2次に切替', w, h)
        pg.click('.nat-over button:has-text("閉じる")')
        pg.click('button[aria-label="周期の終わりまで簡易で"]'); pg.wait_for_timeout(1500); shot(pg, '05_周期おわり', w, h)
        pg.click('button[aria-label="成績"]'); shot(pg, '06_成績', w, h); pg.click('.nat-over button:has-text("閉じる")')
        pg.click('button:has-text("次の周期")'); pg.wait_for_timeout(400)
        step_until(pg, 'W杯予選'); pg.click('button:has-text("試合")'); pg.wait_for_timeout(800)
        if pg.locator('.nat-call').count(): pg.click('button:has-text("確定")')
        pg.wait_for_selector('.match-screen', timeout=30000); shot(pg, '07_予選の試合', w, h)
        print('errors', errs)
    b.close()
