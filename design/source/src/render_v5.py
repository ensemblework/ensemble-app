import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_v5 import SCREENS, ROOT
from playwright.sync_api import sync_playwright
only = sys.argv[1:]
os.makedirs(f'{ROOT}/png', exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for g,n,t,fn,h,d in SCREENS:
        if only and not any(o in n for o in only): continue
        ctx = b.new_context(viewport={'width':393,'height':h}, device_scale_factor=3)
        pg = ctx.new_page(); pg.goto(f'file://{ROOT}/html/{n}.html'); pg.wait_for_timeout(250)
        pg.screenshot(path=f'{ROOT}/png/{n}.png'); ctx.close()
    b.close()
print('rendered')
