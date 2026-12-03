import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_v3 import SCREENS, ROOT, ic
meta = {n:(g,t,d) for g,n,fn,h,t,d in SCREENS}
rows = [
 ('Agents (hero)', ['v3-a1-agents-home','v3-a2-thread-live','v3-a3-thread-artifacts','v3-a4-changes-review','v3-a5-new-thread-sheet','v3-a6-thread-terminal-advanced']),
 ('Needs me · Today', ['v3-n1-needs-me','v3-n2-needs-me-detail','v3-n3-needs-me-clear','v3-t1-today']),
 ('Pages & Boards · Settings', ['v3-p1-pages-list','v3-p2-page-doc','v3-p3-board','v3-s1-avatar-sheet','v3-s2-settings']),
 ('More: Runs · Routines · Metrics · Weekly recap (optional)', ['v3-m0-more','v3-r1-runs','v3-ro1-routines','v3-ro2-routine-detail','v3-me1-metrics','v3-w1-weekly-recap']),
 ('Files (in v1): view-only viewer, native actions for PDF and Office', ['v3-f1-files','v3-f2-file-viewer-md','v3-f3-file-viewer-code','v3-f4-native-action-sheet']),
 ('Today · full scroll (web Today sections, phone layout)', ['v3-t1b-today-full-scroll']),
]
def card(n):
    g,t,d = meta[n]
    h = 1900 if 'full-scroll' in n else 852
    return f'<div class="c"><img src="../png/{n}.png" style="height:{h}px"><div class="l">{t}</div><div class="d">{d}</div></div>'
body = ''.join(f'<div class="rl">{l}</div><div class="row">{"".join(card(n) for n in ns)}</div>' for l,ns in rows)
tabs=[('Today','sun'),('Agents','agents'),('Node','node'),('Pages','pages'),('More','grid')]
bar=''.join(f'<div class="t {"on" if l=="Agents" else ""}">{ic(i,24,1.7)}<span>{l}</span></div>' for l,i in tabs)
html=f'''<!doctype html><html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{width:2900px;background:#26262a;font-family:-apple-system,BlinkMacSystemFont,Inter,"Helvetica Neue",Arial,sans-serif;color:#f4f4f5;padding:60px 64px 70px;-webkit-font-smoothing:antialiased}}
h1{{font-size:40px;font-weight:700;letter-spacing:-.02em}}
.sub{{color:#9a9aa2;font-size:18px;margin:8px 0 10px;line-height:1.5}}
.rl{{font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#a1a1a8;font-weight:600;margin:46px 0 18px}}
.row{{display:flex;gap:40px;align-items:flex-start}}
.c img{{width:393px;border-radius:52px;display:block;box-shadow:0 0 0 1.5px rgba(255,255,255,.14),0 30px 60px rgba(0,0,0,.45)}}
.l{{margin-top:18px;font-size:18px;font-weight:600}}.d{{margin-top:4px;color:#9a9aa2;font-size:14px;width:393px;line-height:1.4}}
.nav{{display:flex;gap:40px;align-items:center;margin-top:24px}}
.bar{{width:500px;background:rgba(28,28,31,1);border-radius:34px;padding:8px;display:flex;box-shadow:0 0 0 1.5px rgba(255,255,255,.14)}}
.t{{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;color:#6a6a72;font-weight:500;padding:8px 0;border-radius:28px}}.t.on{{color:#fff;background:rgba(255,255,255,.12)}}
.nt{{font-size:16px;color:#c9c9cd;line-height:1.6}}
</style></head><body>
<h1>Ensemble for iPhone · full app · v3</h1>
<div class="sub">iPhone 15 Pro · 393×852 pt @3x · MOCK DATA throughout · design only · references: Cursor, Orca, Grok Bot (floating glass controls, header capsule, file chips, view-only sheet, composer), Notion (Pages &amp; Boards). T3 Code dropped. Space left for a later Grok Bot pass.</div>
<div class="nav"><div class="bar">{bar}</div><div class="nt">5 tabs: Today · Agents · <b>Node (reserved, not designed)</b> · Pages &amp; Boards · More<br>Needs me: amber badge on Agents, “Needs you” group (opens Needs me) and Today banner · Settings: avatar sheet only · More: Runs, Routines, Metrics, Files, optional Weekly recap<br>No editing of code or agent output anywhere: view, share, save only. Editing only in Pages &amp; Boards.</div></div>
{body}
</body></html>'''
open(f'{ROOT}/html/v3-overview.html','w').write(html)
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':2900,'height':1200},device_scale_factor=1.5).new_page()
    pg.goto('file://'+ROOT+'/html/v3-overview.html'); pg.wait_for_timeout(600)
    pg.screenshot(path=ROOT+'/png/v3-00-overview.png',full_page=True); b.close()
print('ok')
