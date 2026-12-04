"""Sign-in, sign-out and pair-a-computer mockups, and the shared Node tab icon.

The phone signs in with the device flow (ensemblework/ensemble#489): a short
code, approval on the web, then the app polls until a key with scopes
["mobile"] arrives. The web page does not redirect back.

Sign-out lists every paired computer. The API does not say which phone paired
one, so the sheet does not claim that. Unpair opens the web.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_v3 import ICONS, ic, page3, back, toprow, ROOT, NODE_TAB_ICON, NODE_TAB_DOT

ICONS['copy'] = '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A2 2 0 0013.5 4H6A2 2 0 004 6v7.5A2 2 0 006 15.5h2.5"/>'
ICONS['ext'] = '<path d="M14 5h5v5M18.5 5.5l-8 8"/><path d="M10 5H6.5A1.5 1.5 0 005 6.5v11A1.5 1.5 0 006.5 19h11a1.5 1.5 0 001.5-1.5V14"/>'

EXTRA = """
/* auth-screens */
.gate{position:absolute;top:132px;left:20px;right:20px}
.lead{font-size:16px;line-height:1.45;color:var(--tx2);margin-top:8px}
.go{height:52px;border-radius:26px;background:#f4f4f5;color:#0a0a0a;font-size:16.5px;font-weight:600;display:flex;align-items:center;justify-content:center;margin-top:28px}
.linkish{height:44px;margin-top:6px;display:flex;align-items:center;justify-content:center;color:var(--tx2);font-size:15.5px;font-weight:600}
.ccard{margin-top:26px;background:var(--s1);border:1px solid var(--line);border-radius:22px;padding:28px 16px 16px;display:flex;flex-direction:column;align-items:center;gap:18px}
.num{font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;font-size:32px;font-weight:700;letter-spacing:.03em;color:var(--tx)}
.ccard .pill{align-self:stretch;height:44px;border-radius:22px;justify-content:center;font-size:15.5px}
.weblink{margin-top:12px;min-height:52px;border-radius:16px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:12px;padding:0 16px;font-size:16px;font-weight:600}
.weblink span{flex:1}
.weblink .ic{color:var(--tx2)}
.cap13{font-size:13px;color:var(--mu);margin:8px 4px 0}
.wait{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:26px;color:var(--tx2);font-size:15px;font-weight:600}
.ring{width:18px;height:18px;border-radius:50%;border:2.5px solid #2a2a2e;border-top-color:#f4f4f5;box-sizing:border-box;flex:none}
.field{height:52px;margin-top:22px;border-radius:16px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;padding:0 16px;font-size:17px;color:var(--tx);font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace}
.mark{width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:16px}
.mark.ok{background:rgba(76,195,138,.16);color:var(--green)}
.mark.no{background:rgba(240,113,107,.14);color:var(--red)}
.who{display:flex;align-items:center;gap:14px;margin-top:22px;background:var(--s1);border:1px solid var(--line);border-radius:22px;padding:14px 16px}
.who .nm{font-size:17px;font-weight:600}
.who .em{font-size:13.5px;color:var(--mu);margin-top:2px}
.note{font-size:13.5px;line-height:1.45;color:var(--mu);margin-top:14px}
"""

OLD_NODE = re.compile(
    r'<svg class="ic" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1\.7" stroke-linecap="round" stroke-linejoin="round" ><circle cx="6" cy="6\.5" r="2\.5"/><circle cx="18" cy="8\.5" r="2\.5"/><circle cx="10\.5" cy="18" r="2\.5"/><path d="M8\.3 7l7\.3 1M7\.2 8\.7l2\.3 6\.9M16\.6 10\.7l-4\.4 5\.3"/></svg>'
)
NDOT_CSS = '.ndot{position:absolute;right:-1px;top:-1px;width:13px;height:13px;border-radius:50%;background:var(--amber);border:3px solid #000;box-sizing:content-box}'

def page(body):
    html = page3(body)
    return html.replace('</style>', EXTRA + '</style>', 1)

def patch_node_tabs():
    """Give every phone screen that still has a tab bar the Node icon from 04-node."""
    html_dir = os.path.join(ROOT, 'html')
    changed = []
    for name in sorted(os.listdir(html_dir)):
        if not name.endswith('.html'):
            continue
        path = os.path.join(html_dir, name)
        text = open(path).read()
        if 'class="tabbar"' not in text or not OLD_NODE.search(text):
            continue
        text = OLD_NODE.sub(NODE_TAB_ICON + NODE_TAB_DOT, text, count=1)
        if '.ndot{' not in text:
            text = text.replace('</style>', NDOT_CSS + '</style>', 1)
        open(path, 'w').write(text)
        changed.append(name)
    return changed

def copy_btn(label):
    return f'<div class="pill">{ic("copy", 16, 1.8)}{label}</div>'

def code(text):
    return f'<div class="num">{text}</div>'

def sign_in():
    return page(f'''
<div class="gate">
<h1>Ensemble</h1>
<p class="lead">Approve this phone on the web. This screen waits until you do.</p>
<div class="go">Sign in</div>
<div class="linkish">Paste a key instead</div>
</div>''')

def sign_in_waiting():
    return page(f'''
<div class="gate">
<h1>Approve this phone</h1>
<p class="lead">Confirm this code on the Ensemble web app. This screen waits until you approve it.</p>
<div class="ccard">{code("BCDF-GHJK")}{copy_btn("Copy code")}</div>
<div class="weblink">{ic("ext", 18, 1.8)}<span>Open Ensemble on the web</span>{ic("chev-r", 16, 2.2)}</div>
<div class="cap13">app.ensemblework.com/link</div>
<div class="wait"><span class="ring"></span>Waiting for approval</div>
<p class="note" style="text-align:center">This code lasts 10 minutes.</p>
<div class="linkish">Paste a key instead</div>
</div>''')

def sign_in_approved():
    return page(f'''
<div class="gate">
<div class="mark ok">{ic("check", 28, 2.2)}</div>
<h1>Signed in</h1>
<p class="lead">This phone now has its own key.</p>
<div class="who"><div class="avatar" style="width:52px;height:52px;font-size:20px">A</div><div><div class="nm">Akash Sharma</div><div class="em">akash@example.com</div></div></div>
</div>''')

def sign_in_expired():
    return page(f'''
<div class="gate">
<div class="mark no">{ic("x", 26, 2.2)}</div>
<h1>Code expired</h1>
<p class="lead">This code has expired. Ask for a new one.</p>
<div class="go">Try again</div>
<div class="linkish">Paste a key instead</div>
</div>''')

def sign_in_denied():
    return page(f'''
<div class="gate">
<div class="mark no">{ic("x", 26, 2.2)}</div>
<h1>Not approved</h1>
<p class="lead">This sign-in was declined.</p>
<div class="go">Try again</div>
<div class="linkish">Paste a key instead</div>
</div>''')

def sign_in_paste():
    return page(f'''
<div class="gate">
<h1>Paste a key</h1>
<p class="lead">From the web app: Settings, Editors, make a key. It stays on this phone.</p>
<div class="field">ens_••••••••••</div>
<div class="go">Sign in</div>
<div class="linkish">Use a code instead</div>
</div>''')

def pair():
    body = f'''{toprow(back(), '')}
<div class="hdr" style="top:110px"><h1>Pair a computer</h1></div>
<div class="content" style="top:186px">
<p class="lead" style="margin-top:0">On the computer, open Ensemble and enter this code. It lasts 10 minutes.</p>
<div class="ccard">{code("K7NP-4H2Q")}{copy_btn("Copy code")}</div>
<p class="note">This computer keeps its own key after the phone signs out.</p>
</div>'''
    return page(body)

def sign_out():
    """Confirmation over the account sheet. Lists computers without saying which phone paired them."""
    src = os.path.join(ROOT, 'html', 'v3-s1-avatar-sheet.html')
    html = open(src).read()
    row = (
        f'<div class="srow" style="height:68px">'
        f'{ic("cpu", 20, 1.8, "class=\'ic lead\'")}'
        f'<span class="k2" style="display:flex;flex-direction:column;gap:3px;line-height:1.15">'
        f'<span style="font-weight:600">Akash\u2019s-HomeServer</span>'
        f'<span style="font-size:13px;color:var(--mu);font-weight:500">Mac · Unpair on the web</span>'
        f'</span>{ic("chev-r", 16, 2.2)}'
        f'</div>'
    )
    sheet = f'''
<div class="dim" style="z-index:100;background:rgba(0,0,0,.5)"></div>
<div class="sheet" style="top:400px;z-index:110;background:#0b0b0c;padding:0 20px 36px">
<div class="grab"></div>
<h1 style="font-size:25px;margin:18px 2px 0">Sign out?</h1>
<p class="lead">Computers paired from this phone keep their own key. Signing out does not unpair them.</p>
<div class="sec3" style="margin-top:22px"><span>Paired computers</span></div>
<div class="card">{row}</div>
<p class="note">Opens Connected computers on the web.</p>
<div class="go" style="background:rgba(240,113,107,.16);color:var(--red)">Sign out</div>
<div class="go" style="margin-top:10px">Cancel</div>
</div>'''
    if '/* auth-screens */' not in html:
        html = html.replace('</style>', EXTRA + '</style>', 1)
    return html.replace('<div class="homeind">', sheet + '<div class="homeind">', 1)

SCREENS = [
    ('v6-s3-sign-out', sign_out),
    ('v6-s4-pair-computer', pair),
    ('v6-s5-sign-in', sign_in),
    ('v6-s6-sign-in-waiting', sign_in_waiting),
    ('v6-s7-sign-in-approved', sign_in_approved),
    ('v6-s8-sign-in-expired', sign_in_expired),
    ('v6-s9-sign-in-denied', sign_in_denied),
    ('v6-s10-sign-in-paste', sign_in_paste),
]

if __name__ == '__main__':
    changed = patch_node_tabs()
    print('tabs', changed)
    os.makedirs(os.path.join(ROOT, 'html'), exist_ok=True)
    for name, fn in SCREENS:
        open(os.path.join(ROOT, 'html', name + '.html'), 'w').write(fn())
    print('built', len(SCREENS))
