# B23 D-4 の画面確認。national.html を3つの画面サイズで撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: python3 -m http.server 8765 を repo の直下で起動してから  python3 tools/natShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/national.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/log/2026-12-12_B23-D4画面確認'
SIZES = [(844, 390), (667, 375), (390, 844)]
os.makedirs(OUT, exist_ok=True)
MEASURE = """() => {
  const vw = innerWidth, vh = innerHeight, bad = [], small = [];
  // 最初に見える文字: 画面の中にある文字だけ数える（スクロールの先は数えない）
  let text = ''; const walker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(), s = getComputedStyle(n.parentElement);
    if (b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw && s.visibility !== 'hidden' && s.display !== 'none') text += n.textContent.replace(/\\s+/g, ''); }
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  for (const e of document.querySelectorAll('button, input, label')) {
    if (!vis(e)) continue; const r = e.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1) bad.push(`${e.tagName}:${(e.innerText||e.ariaLabel||'').slice(0,8)} x=${Math.round(r.left)}-${Math.round(r.right)}`);
    if (r.top >= 0 && r.top < vh && r.bottom > vh + 1 && !e.closest('.nat-list, .sx-body')) bad.push(`下はみ出し ${e.tagName}:${(e.innerText||'').slice(0,8)}`);
    if (e.tagName !== 'LABEL' && (r.width < 32 || r.height < 32)) small.push(`${e.tagName}:${(e.innerText||e.ariaLabel||'').slice(0,8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // 重なり: ボタン同士
  const bs = [...document.querySelectorAll('button')].filter(vis).map((e) => [e, e.getBoundingClientRect()]), over = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i][1], b = bs[j][1];
    if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2 && !bs[i][0].contains(bs[j][0]) && !bs[j][0].contains(bs[i][0])) over.push(`${(bs[i][0].innerText||'').slice(0,6)}×${(bs[j][0].innerText||'').slice(0,6)}`); }
  return { chars: text.length, hscroll: document.documentElement.scrollWidth > vw + 1, bad, small, over };
}"""
report = []
def shot(page, tag, w, h):
    page.wait_for_timeout(400)
    m = page.evaluate(MEASURE)
    page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png')
    report.append((f'{tag} {w}x{h}', m)); print(tag, w, h, json.dumps(m, ensure_ascii=False))
def pick_until(page, n):
    """選べる行を押して n 人にする（GK 3人 → 各タブ）。"""
    tabs = page.locator('.nat-call .bar-scroll button'); 
    for t in range(4):
        tabs.nth(t).click(); page.wait_for_timeout(120)
        rows = page.locator('.nat-row'); i = 0
        while i < rows.count() and int(page.inner_text('.nat-count').split('/')[0].strip() or 0) < n:
            r = rows.nth(i); i += 1
            if r.get_attribute('aria-disabled') == 'true' or r.get_attribute('aria-pressed') == 'true': continue
            if t == 0 and page.locator('.nat-row[aria-pressed=true]').count() >= 3: break
            r.click()
def count(page): return int(page.inner_text('.nat-count').split('/')[0].strip())
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        if h > w:  # 縦向き: ほかのモードと同じく「横向きにしてください」を出す
            pg.goto(BASE + '?go=new'); pg.wait_for_timeout(1200); pg.screenshot(path=f'{OUT}/01_縦向き_{w}x{h}.png')
            vis = pg.evaluate("() => { const e = document.querySelector('.portrait'); const s = e && getComputedStyle(e); return !!e && s.display !== 'none' && e.getBoundingClientRect().height > 0; }")
            print('縦向き 案内表示', vis, 'JSエラー', errs[:3]); report.append((f'縦向き案内 {w}x{h}', vis)); ctx.close(); continue
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); shot(pg, '01_開始', w, h)
        pg.locator('.nat-pool').nth(0).click(force=True); shot(pg, '02_開始_サクセス不可', w, h)
        pg.locator('.nat-pool').nth(2).click()
        pg.click('button:has-text("開始")'); pg.wait_for_selector('.nat-row'); shot(pg, '03_招集_選択前', w, h)
        for i in range(3): pg.locator('.nat-row[aria-disabled=false][aria-pressed=false]').first.click()
        shot(pg, '04_招集_選択後', w, h)
        # 同じ人の別大会: GKタブで同名の行を探して1枚選び、残りが選べなくなる
        pg.locator('.nat-call .bar-scroll button').nth(0).click(); pg.wait_for_timeout(150)
        names = pg.locator('.nat-row span:nth-child(2)').all_inner_texts()
        dupname = next((n for n in names if names.count(n) > 1), None)
        if dupname:
            same = pg.locator('.nat-row', has=pg.locator(f'span:text-is("{dupname}")'))
            first = same.nth(0)
            if first.get_attribute('aria-pressed') != 'true': first.click()
            blocked = [same.nth(i).get_attribute('aria-disabled') for i in range(1, same.count())]
            print('同じ人', dupname, 'ブロック', blocked); report.append((f'同じ人 {w}x{h}', blocked))
            same.nth(1).scroll_into_view_if_needed(); shot(pg, '05_招集_同じ人', w, h)
        # 26人まで選び、27人目を押しても増えない
        pick_until(pg, 26); n26 = count(pg); print('26人まで', n26)
        extra = pg.locator('.nat-row[aria-disabled=true]'); 
        pg.locator('.nat-call .bar-scroll button').nth(2).click(); pg.wait_for_timeout(150)
        cand = pg.locator('.nat-row[aria-pressed=false]').first
        blocked27 = cand.get_attribute('aria-disabled'); cand.click(force=True); pg.wait_for_timeout(150)
        print('27人目 ブロック', blocked27, '人数', count(pg)); report.append((f'27人目 {w}x{h}', [blocked27, count(pg)]))
        shot(pg, '06_招集_27人目', w, h)
        # 確定 → 続きから・読み込み
        pg.click('button:has-text("確定")'); pg.wait_for_timeout(600); shot(pg, '07_招集_確定後', w, h)
        pg.goto(BASE + '?go=continue'); pg.wait_for_selector('.nat-row'); shot(pg, '08_続きから', w, h)
        print('続きから 人数', count(pg)); report.append((f'続きから人数 {w}x{h}', count(pg)))
        pg.goto(BASE + '?go=load'); pg.wait_for_selector('.sx-saves'); shot(pg, '09_読み込み', w, h)
        pg.goto(BASE + '?go=new'); pg.wait_for_selector('.nat-pool'); shot(pg, '10_開始_続きから有効', w, h)
        print('JSエラー', errs[:5]); report.append((f'JSエラー {w}x{h}', errs[:5])); ctx.close()
    b.close()
json.dump(report, open(f'{OUT}/結果.json', 'w'), ensure_ascii=False, indent=1)
