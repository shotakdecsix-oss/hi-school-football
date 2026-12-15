# B23 H-3 の画面確認。殿堂の画面を3サイズで撮影し、文字数・はみ出し・タップの大きさを調べる。
# 使い方: python3 -m http.server 8765 を repo の直下で起動してから  python3 tools/hallShots.py [出力フォルダ]
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/log/2026-12-15_B23-H3画面確認'
SIZES = [(844, 390), (667, 375), (390, 844)]
os.makedirs(OUT, exist_ok=True)
MEASURE = """() => {
  const vw = innerWidth, vh = innerHeight, bad = [], small = [];
  let text = ''; const walker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(), s = getComputedStyle(n.parentElement);
    if (b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw && s.visibility !== 'hidden' && s.display !== 'none') text += n.textContent.replace(/\\s+/g, ''); }
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  for (const e of document.querySelectorAll('button, input')) {
    if (!vis(e)) continue; const r = e.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1) bad.push(`${e.tagName}:${(e.innerText||e.ariaLabel||'').slice(0,8)} x=${Math.round(r.left)}-${Math.round(r.right)}`);
    if (r.width < 32 || r.height < 32) small.push(`${(e.innerText||e.ariaLabel||'').slice(0,8)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { chars: text.length, hscroll: document.documentElement.scrollWidth > vw + 1, bad, small };
}"""
SEED = """async () => {
  const { newGame } = await import('/sim/state.js'); const { ownPlayers } = await import('/sim/players.js'); const { createStore } = await import('/sim/store.js');
  const { newSuccess } = await import('/sim/success/state.js'); const { createSuccessStore } = await import('/sim/success/store.js');
  const school = newGame(63, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
  school.archive.alumni ??= {};
  ownPlayers(school).slice(0, 8).forEach((p, i) => { school.archive.alumni[p.id] = { grad: { year: 2026, score: 100, rank: 'S', role: 'professionalFootball', nr: 20 },
    cur: { age: 27, lv: 3, nt: 0, score: 110, role: 'professionalFootball', year: 2035 }, log: [[2026, 2, 0, 100, 'pro'], [2030, 3, 1, 130, 'nt']] };
    if (i % 2) school.archive.alumni[p.id].peak = { year: 2030, age: 22, score: 130, ab: p.play.ab.map((v) => Math.min(200, v + 20)) }; });
  await createStore().save(school, 'manual1');
  const { deserialize } = await import('/sim/success/save.js');
  const sx = deserialize(await (await fetch('/tools/_retired.json')).text()); await createSuccessStore().save(sx, 'manual1');
  const sx2 = newSuccess(9); await createSuccessStore().save(sx2, 'manual2');
  return 'ok';
}"""
report = []
def shot(page, tag, w, h):
    page.wait_for_timeout(350)
    m = page.evaluate(MEASURE)
    page.screenshot(path=f'{OUT}/{tag}_{w}x{h}.png')
    report.append((f'{tag} {w}x{h}', m)); print(tag, w, h, json.dumps(m, ensure_ascii=False))
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        if h > w:
            pg.goto(BASE + 'national.html?go=new'); pg.wait_for_timeout(800); print('縦向き', w, h, '(横向き案内の画面。撮影のみ)'); ctx.close(); continue
        pg.goto(BASE + 'national.html?go=new'); pg.wait_for_selector('.nat-pool'); print(pg.evaluate(SEED))
        shot(pg, '01_開始', w, h)
        pg.click('button:has-text("殿堂")'); pg.wait_for_selector('.hall-main'); shot(pg, '02_殿堂_空', w, h)
        pg.click('.hall-tools button:has-text("高校")'); pg.wait_for_selector('.hall-pick .sx-slot button:not([disabled])'); shot(pg, '03_高校_登録元', w, h)
        pg.click('.hall-pick .sx-slot button:not([disabled])'); pg.wait_for_selector('.hall-row'); shot(pg, '04_高校_選手', w, h)
        pg.click('.hall-pick header button:has-text("全員")'); shot(pg, '05_高校_全員', w, h)
        pg.click('button:has-text("登録")'); pg.wait_for_selector('.hall-main .hall-row'); shot(pg, '06_殿堂_高校登録後', w, h)
        pg.click('.hall-tools button:has-text("サクセス")'); pg.wait_for_selector('.hall-pick .sx-slot'); shot(pg, '07_サクセス_登録元', w, h)
        pg.click('.hall-pick .sx-slot button:not([disabled])'); pg.wait_for_selector('.hall-main .hall-row'); shot(pg, '08_殿堂_サクセス登録後', w, h)
        n = pg.locator('.hall-main .hall-row').count(); print('人数', n)
        with pg.expect_download() as d: pg.click('button[aria-label="ファイルへ書き出す"]')
        path = f'/tmp/hall_{w}.json.gz'; d.value.save_as(path); print('書き出し', os.path.getsize(path), 'bytes')
        pg.click('.hall-row:first-child button[aria-label="削除"]'); shot(pg, '09_削除確認', w, h)
        pg.click('.hall-row:first-child button[aria-label="削除"]'); pg.wait_for_timeout(300)
        n2 = pg.locator('.hall-main .hall-row').count(); print('削除後', n2)
        pg.set_input_files('input[type=file]', path); pg.wait_for_timeout(500)
        n3 = pg.locator('.hall-main .hall-row').count(); print('読み込み後', n3, pg.inner_text('[role=status]'))
        report.append((f'人数 {w}x{h}', [n, n2, n3]))
        pg.goto(BASE + 'national.html?go=new'); pg.wait_for_selector('.nat-pool'); pg.click('button:has-text("殿堂")'); pg.wait_for_selector('.hall-main .hall-row'); print('再読み込み後', pg.locator('.hall-main .hall-row').count())
        print('JSエラー', errs[:3]); ctx.close()
    b.close()
