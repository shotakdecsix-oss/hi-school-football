# B23 代表の試合画面の確認（ウクライナ戦）と、高校モードの試合画面の比較。repo 直下で python3 -m http.server 8765 を起動してから
#   python3 tools/natMatchShots.py [出力フォルダ]
import sys, os
from playwright.sync_api import sync_playwright
ROOT = 'http://localhost:8765/'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/natmatch'
CHROME = '/usr/bin/google-chrome'
os.makedirs(OUT, exist_ok=True)
CSS = __import__('re').findall(r'href="(ui/[^"]+\.css)"', open('game.html', encoding='utf-8').read())
SAVE = """async () => {
  const S = await import('/sim/national/save.js'), C = await import('/sim/national/cycle.js'), Q = await import('/sim/national/squad.js');
  let s = S.newNational(39, { mode: 'history', managerName: '試験' });   // 種39 = 初戦がウクライナ
  s = C.beginCycle(S.setSquad(s, Q.autoCall(s.pool, 'friendly'), 'friendly'));
  await (await import('/sim/national/store.js')).createNationalStore().save(s);
}"""
# 高校の試合画面は部品を直接開く（game.html の日付を進めずに、同じ MatchScreen・同じ CSS で表示）
HIGH = """async () => {
  const { html, render } = await import('/ui/vendor/preact-htm.js');
  const { MatchScreen } = await import('/ui/matches.js');
  const { newSeasonState } = await import('/sim/session.js');
  const F = await import('/sim/friendly.js');
  const state = newSeasonState(1);
  const session = F.prepareFriendly(state, F.baseSetup(state, () => true));
  document.body.innerHTML = '<div id="h"></div>';
  render(html`<${MatchScreen} session=${session} persons=${state.persons} onClose=${() => {}} onFinish=${() => {}}/>`, document.getElementById('h'));
}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'], **({'executable_path': CHROME} if os.path.exists(CHROME) else {}))
    for (w, h) in [(844, 390), (667, 375)]:
        errs = []
        def page():
            pg = b.new_context(viewport={'width': w, 'height': h}, service_workers='block').new_page()
            pg.on('pageerror', lambda e: errs.append(str(e))); return pg
        shot = lambda pg, t: pg.screenshot(path=f'{OUT}/{t}_{w}x{h}.png')
        pg = page(); pg.goto(ROOT + 'blank'); pg.evaluate(SAVE); pg.goto(ROOT + 'national.html?go=continue'); pg.wait_for_selector('.nat-cycle')
        pg.click('.nat-next button:has-text("試合")'); pg.click('button:has-text("試合開始")'); pg.wait_for_selector('.pitch-max-bar', timeout=60000); pg.wait_for_timeout(2500)
        pg.click('.pitch-max-bar button:has-text("止める")'); pg.wait_for_timeout(1500); shot(pg, 'nat_bar')
        print('over', pg.evaluate("() => { const b=document.querySelector('.pitch-max-bar'); return [b.scrollWidth, b.clientWidth, b.innerText] }"))
        pg.click('.pitch-max-bar .coach-help-button'); shot(pg, 'nat_help'); pg.click('.coach-help-dialog[open] button:has-text("閉じる")')
        pg.click('.pitch-max-bar button[aria-label="指示"]'); pg.wait_for_timeout(500); shot(pg, 'nat_instr')
        pg.click('button:has-text("指示を適用")'); pg.wait_for_timeout(800); shot(pg, 'nat_instr_applied'); pg.click('.side-close')
        pg.click('.pitch-max-bar button:has-text("交代")'); pg.wait_for_selector('.substitution-panel'); shot(pg, 'nat_sub')
        pg.locator('.sub-roster-row:not([disabled])').nth(9).click(); pg.locator('.sub-roster-row:not([disabled])').nth(1).click(); shot(pg, 'nat_sub_pick')
        pg.click('.sub-reserve button.primary'); pg.wait_for_timeout(2500); shot(pg, 'nat_sub_after')
        pg.click('.pitch-max-bar .bar-finish'); shot(pg, 'nat_finish_confirm'); pg.click('.pitch-max-bar .bar-finish'); pg.wait_for_selector('.sx-fulltime', timeout=120000); shot(pg, 'nat_fulltime')
        pg.locator('.sx-fulltime button:has-text("次へ")').click(); pg.wait_for_selector('.nat-cycle'); shot(pg, 'nat_back')
        pg = page(); pg.goto(ROOT + 'blank'); pg.set_content(''.join(f'<link rel="stylesheet" href="/{c}">' for c in CSS)); pg.evaluate(HIGH); pg.wait_for_selector('.pitch-max-bar', timeout=60000); pg.wait_for_timeout(2500)
        if pg.locator('.pitch-max-bar button:has-text("止める")').count(): pg.click('.pitch-max-bar button:has-text("止める")')
        pg.wait_for_timeout(1500); shot(pg, 'high_bar')
        print(w, h, 'errors', errs)
    b.close()
