# B23 D-5 の画面確認。招集→周期の画面→簡易で進める→試合→予選表→成績→周期の終わりを撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: repo 直下で python3 -m http.server 8765 を起動してから  python3 tools/natCycleShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/log/2026-12-12_B23-D5画面確認'
SIZES = [(844, 390), (667, 375)]
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(os.path.dirname(__file__), 'natShots.py'), encoding='utf-8').read()
MEASURE = src.split('MEASURE = """')[1].split('"""')[0]
def shot(page, tag, w, h):
    page.wait_for_timeout(500); m = page.evaluate(MEASURE); page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png'); print(tag, w, h, json.dumps(m, ensure_ascii=False)); return m
def count(page): return int(page.inner_text('.nat-count').split('/')[0].strip())
def call(page):
    page.locator('.nat-pool').nth(1).click(); page.click('button:has-text("開始")'); page.wait_for_selector('.nat-row')
    tabs = page.locator('.nat-call .bar-scroll button')
    for t in range(4):
        tabs.nth(t).click(); page.wait_for_timeout(100); rows = page.locator('.nat-row'); i = 0
        while i < rows.count() and count(page) < 23:
            r = rows.nth(i); i += 1
            if r.get_attribute('aria-disabled') == 'true' or r.get_attribute('aria-pressed') == 'true': continue
            if t == 0 and page.locator('.nat-row[aria-pressed=true]').count() >= 3: break
            r.click()
    page.click('button:has-text("確定")'); page.wait_for_selector('.nat-cycle')
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); call(pg)
        shot(pg, '01_周期_予選', w, h)
        pg.click('button[aria-label="予選の順位表"]'); shot(pg, '02_予選表', w, h); pg.click('.nat-over button')
        pg.click('button[aria-label="この試合を簡易で"]'); shot(pg, '03_1試合後', w, h)
        pg.click('button[aria-label="この段を簡易で"]'); pg.wait_for_timeout(300); shot(pg, '04_段のあと_親善', w, h)
        for _ in range(8):
            if pg.locator('.nat-line i.now.ac').count(): break
            pg.click('button[aria-label="この段を簡易で"]'); pg.wait_for_timeout(300)
        shot(pg, '05_アジアカップ', w, h)
        pg.click('button[aria-label="大会の試合"]'); shot(pg, '06_大会の試合', w, h); pg.click('.nat-over button')
        pg.click('button[aria-label="成績"]'); shot(pg, '07_成績_空', w, h); pg.click('.nat-over button')
        pg.click('button[aria-label="周期の終わりまで簡易で"]'); pg.wait_for_selector('text=おわり', timeout=20000); shot(pg, '08_周期おわり', w, h)
        pg.click('button[aria-label="成績"]'); shot(pg, '09_成績', w, h); pg.click('.nat-over button')
        pg.click('button:has-text("次の周期")'); pg.wait_for_timeout(500); shot(pg, '10_第2周期', w, h)
        # 保存→読み込み: 続きから
        pg.goto(BASE + '?go=continue'); pg.wait_for_selector('.nat-cycle'); shot(pg, '11_続きから', w, h)
        # 遊べる試合
        pg.click('button:has-text("試合")'); pg.wait_for_selector('.match-screen', timeout=30000); shot(pg, '12_試合', w, h)
        pg.click('button[aria-label="操作メニュー"]'); pg.click('.bar-menu button:has-text("スキップして結果へ")'); pg.wait_for_selector('.nat-cycle', timeout=90000); shot(pg, '13_試合のあと', w, h)
        print('JSエラー', errs[:3]); ctx.close()
