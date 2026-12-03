import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_v2 as B2
from build_v2 import ICONS, ic, CSS, CSS2, statusbar, ROOT, ring, REPO
ICONS.update({
 'lock':'<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
 'wave':'<path d="M5 10v4M9 7v10M13 4.5v15M17 8v8M21 11v2" />',
 'image':'<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.5-4.5 3.5 3.5 3-3 5 4.5"/>',
 'bell2':'<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
 'doc':'<path d="M7 3.5h7l4 4V19a1.5 1.5 0 01-1.5 1.5h-9.5A1.5 1.5 0 015.5 19V5A1.5 1.5 0 017 3.5z"/><path d="M13.5 3.5V8H18M8.5 13h7M8.5 16.5h5"/>',
 'shieldck':'<path d="M12 3.5l7 3v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6.5z"/><path d="M8.8 12l2.2 2.2L15.5 9.8"/>',
 'sq-stop':'<rect x="7.5" y="7.5" width="9" height="9" rx="2.2" fill="currentColor" stroke="none"/>',
})
ACC = '#ff7a3d'
CSS3 = """
:root{--acc:#ff7a3d;--glass:rgba(255,255,255,.085);--gline:rgba(255,255,255,.13)}
.rbtn,.avatar{width:44px;height:44px;background:var(--glass);border:1px solid var(--gline);backdrop-filter:blur(24px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 8px 22px rgba(0,0,0,.5);color:var(--tx)}
.avatar{background:linear-gradient(145deg,#f7a26e,#d4602a);color:#fff;border:1px solid rgba(255,255,255,.22);font-weight:700;font-size:16px}
.topfade{position:absolute;left:0;right:0;top:0;height:120px;background:linear-gradient(180deg,#000 0%,rgba(0,0,0,.92) 45%,rgba(0,0,0,0) 100%);z-index:15;pointer-events:none}
.cap{height:44px;padding:0 16px 0 7px;border-radius:22px;background:var(--glass);border:1px solid var(--gline);backdrop-filter:blur(24px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 8px 22px rgba(0,0,0,.5);display:flex;align-items:center;gap:9px;font-size:15.5px;font-weight:600;max-width:230px}
.cap .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cap .sd{width:7px;height:7px;border-radius:50%;flex:none}
.gseg{position:absolute;top:110px;left:50%;transform:translateX(-50%);height:36px;border-radius:18px;padding:3px;display:flex;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.09);z-index:20;backdrop-filter:blur(20px)}
.gseg div{padding:0 16px;border-radius:15px;display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--mu);white-space:nowrap}
.gseg div.on{background:rgba(255,255,255,.16);color:var(--tx)}
.gseg .adv{font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--acc);font-weight:700}
/* floating tab capsule */
.tabbar{left:14px;right:14px;bottom:24px;height:66px;border-radius:33px;background:rgba(28,28,31,.72);backdrop-filter:blur(30px) saturate(1.6);border:1px solid var(--gline);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 14px 40px rgba(0,0,0,.65);padding:6px;gap:2px}
.tab{border-radius:27px;justify-content:center;gap:2px;font-size:10px}
.tab.on{background:rgba(255,255,255,.12)}
.tab .badge{top:2px;left:calc(50% + 4px);border:2px solid #1c1c1f}
.ndot{position:absolute;right:-1px;top:-1px;width:13px;height:13px;border-radius:50%;background:var(--amber);border:3px solid #000;box-sizing:content-box}
.composer{bottom:104px;left:14px;right:14px;height:54px;background:rgba(32,32,35,.78);border:1px solid var(--gline);backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 10px 34px rgba(0,0,0,.6);padding:0 7px 0 7px}
.composer.low{bottom:34px}
.composer .b{background:rgba(255,255,255,.1);width:40px;height:40px}
.composer .b.send{background:var(--acc);color:#1a0a00}
.composer .ph{padding-left:2px}
.composer .mic{color:var(--tx2);width:34px;display:flex;align-items:center;justify-content:center}
.fade{background:linear-gradient(180deg,rgba(0,0,0,0),#000 70%)}
/* agent rows */
.arow{display:flex;align-items:center;gap:14px;height:70px;padding:0 2px}
.av{position:relative;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;letter-spacing:-.02em}
.av .sb{position:absolute;right:-1px;bottom:-1px;width:15px;height:15px;border-radius:50%;border:3px solid #000;box-sizing:content-box}
.arow .tx{flex:1;min-width:0}
.arow .n{font-size:16.5px;font-weight:700;display:flex;align-items:center;gap:7px;white-space:nowrap}
.arow .n .nm{overflow:hidden;text-overflow:ellipsis}
.arow .p{font-size:14px;color:var(--mu);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.arow .p.am{color:#d9a24a}
.arow .d{font-size:12.5px;color:var(--mu2);align-self:flex-start;margin-top:13px;flex:none}
.arow .act{flex:none}
/* bubbles & chips */
.bub{background:#1b1b1e;border-radius:22px;padding:12px 16px;font-size:16px;line-height:1.42;max-width:94%;width:max-content}
.bub.me{margin-left:auto;background:#2a2a2e;border-bottom-right-radius:8px}
.bub.ag{border-bottom-left-radius:8px}
.ik{font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;font-size:13.5px;background:rgba(255,255,255,.09);padding:1px 6px;border-radius:6px;letter-spacing:0}
.fchip{display:flex;align-items:center;gap:9px;background:#1b1b1e;border-radius:18px;padding:8px 10px 8px 8px;min-width:0}
.fchip .fi{width:36px;height:36px;border-radius:12px;background:#2a2a2e;display:flex;align-items:center;justify-content:center;color:var(--tx2);flex:none}
.fchip .fn{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fchip .fm{font-size:12px;color:var(--mu);margin-top:2px;white-space:nowrap}
.stack{position:relative;width:200px;height:170px;margin:4px 0 0 12px}
.stack .im{position:absolute;width:118px;height:150px;border-radius:18px;border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 26px rgba(0,0,0,.6);overflow:hidden;padding:12px 10px}
.stack .im i{display:block;height:7px;border-radius:4px;background:rgba(255,255,255,.22);margin-bottom:7px}
.stack .im b{display:block;height:34px;border-radius:9px;background:rgba(255,255,255,.12);margin:8px 0}
.stlabel{position:absolute;left:214px;top:62px;font-size:13.5px;color:var(--tx2);font-weight:600;white-space:nowrap}
.stlabel small{display:block;color:var(--mu);font-weight:500;font-size:12px;margin-top:2px}
.thumbs{display:flex;gap:10px;margin-top:10px}
.thumbs .th{position:relative;width:54px;height:54px;border-radius:14px;border:1px solid rgba(255,255,255,.14);overflow:hidden}
.thumbs .x{position:absolute;top:3px;right:3px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;color:#fff}
/* needs me */
.nmc{background:#121214;border:1px solid var(--line);border-radius:26px;padding:16px;margin-bottom:12px}
.nmc.am{border-color:rgba(245,165,36,.22)}
.nmc .hd{display:flex;gap:12px;align-items:center}
.nmc .t{font-size:16.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nmc .s{font-size:12.5px;color:var(--mu);margin-top:2px;white-space:nowrap}
.nmc .ask{padding:0;border:none;box-shadow:none;background:none;font-size:15px;color:var(--tx2);margin:13px 0 0}
.nmc .cmd{background:#0a0a0b;border:1px solid var(--line);border-radius:14px;padding:11px 13px;font-size:12.8px;margin-top:10px;line-height:1.45}
.nmc .btns{margin-top:13px}
.nmc .btns .pill{flex:1;height:42px;border-radius:21px;font-size:15px}
.nmc .link{text-align:center;font-size:13px;color:var(--mu);margin-top:11px}
.chips{display:flex;gap:8px;margin-top:12px}
.chips span{height:34px;padding:0 15px;border-radius:17px;background:var(--s2);font-size:14px;font-weight:600;display:flex;align-items:center}
.reply{height:44px;border-radius:22px;background:rgba(255,255,255,.07);border:1px solid var(--line);margin-top:12px;display:flex;align-items:center;padding:0 5px 0 16px;font-size:15px;color:var(--mu2)}
.reply .s{margin-left:auto;width:34px;height:34px;border-radius:50%;background:var(--acc);color:#1a0a00;display:flex;align-items:center;justify-content:center}
.pr2{display:flex;align-items:center;min-height:46px;font-size:14.5px;gap:10px}
.pr2 .k{width:96px;color:var(--mu);flex:none}
.pr2 .v{color:var(--tx);flex:1;min-width:0}
/* file viewer sheet */
.vs{position:absolute;left:0;right:0;bottom:0;top:58px;background:#0b0b0c;border-radius:36px 36px 0 0;border-top:1px solid rgba(255,255,255,.12);z-index:90;overflow:hidden}
.vs .grab{margin-top:8px}
.vs .vh{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 0}
.vs .vt{text-align:center;min-width:0;flex:1;padding:0 10px}
.vs .vt .a{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vs .vt .b{font-size:12px;color:var(--mu);margin-top:2px;display:flex;gap:5px;align-items:center;justify-content:center}
.vs .vb{padding:26px 24px;overflow:hidden;position:absolute;top:84px;bottom:0;left:0;right:0}
.md h1{font-size:27px;font-weight:700;letter-spacing:-.025em;margin-bottom:12px;line-height:1.2}
.md h2{font-size:19px;font-weight:700;letter-spacing:-.015em;margin:22px 0 8px}
.md p{font-size:16px;line-height:1.55;color:var(--tx2);margin-bottom:10px}
.md ul{list-style:none;margin:2px 0 6px}
.md li{font-size:16px;line-height:1.5;color:var(--tx2);padding-left:20px;position:relative;margin-bottom:6px}
.md li:before{content:"";position:absolute;left:5px;top:10px;width:5px;height:5px;border-radius:50%;background:var(--mu)}
.md .blk{background:#151517;border-radius:14px;padding:12px 14px;font-size:12.5px;line-height:1.55;margin:8px 0 14px;font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;letter-spacing:0;color:var(--tx2);white-space:pre}
.pycode .l{display:flex;font-size:12px;line-height:21px;white-space:pre;font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;letter-spacing:0}
.pycode .l span.n{width:30px;text-align:right;color:var(--mu2);padding-right:14px;flex:none}
.ro{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--mu);background:rgba(255,255,255,.07);padding:2px 8px 2px 6px;border-radius:9px;font-weight:600;letter-spacing:.02em}
.frow3{display:flex;align-items:center;gap:13px;height:64px}
.frow3 .fi{width:46px;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;flex:none;letter-spacing:.02em}
.frow3 .tx{flex:1;min-width:0}
.frow3 .n{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.frow3 .p{font-size:13px;color:var(--mu);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;gap:5px;align-items:center}
.usage{padding:16px;margin-bottom:10px}
.usage .hd{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.usage .t{font-size:16px;font-weight:700}
.usage .s{font-size:12.5px;color:var(--mu);margin-top:1px}
.urow{display:flex;align-items:center;gap:12px;height:32px;font-size:13.5px}
.urow .k{width:62px;color:var(--tx2)}
.urow .bar{height:6px}
.urow .pc{width:34px;text-align:right;font-weight:600;font-size:13px}
.urow .rs{width:78px;text-align:right;color:var(--mu2);font-size:12px}
.glance{display:flex;gap:8px;overflow:hidden;margin:2px -20px 0 0}
.gl{height:36px;padding:0 14px;border-radius:18px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:6px;font-size:13.5px;color:var(--mu);white-space:nowrap;flex:none}
.gl b{color:var(--tx);font-size:15px}
.pin{width:132px;height:84px;border-radius:20px;background:var(--s1);border:1px solid var(--line);padding:12px;flex:none;display:flex;flex-direction:column;justify-content:space-between}
.pin .nm{font-size:13.5px;font-weight:600;line-height:1.25}
.fk{display:flex;align-items:center;gap:12px;min-height:52px}
.fk .cir{width:24px;height:24px;border-radius:50%;border:1.8px solid var(--s3);flex:none}
.fk .t{font-size:15.5px;font-weight:500}
.fk .s{font-size:12.5px;color:var(--mu);margin-top:1px}
.sec3{display:flex;justify-content:space-between;align-items:center;margin:26px 2px 10px;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--mu);font-weight:600}
.sec3 .n{color:var(--mu2);letter-spacing:.02em;font-weight:500;text-transform:none;font-size:13px;display:flex;align-items:center;gap:3px}
.sec3.am{color:var(--amber)}
.sec3.am .n{color:rgba(245,165,36,.75)}
"""

def page3(body, h=852, top=True):
    tf = '<div class="topfade"></div>' if top else ''
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{CSS2}{CSS3}body{{height:{h}px}}.screen{{height:{h}px}}</style></head>'
            f'<body><div class="screen">{tf}{statusbar()}{body}<div class="homeind"></div></div></body></html>')

# Same coral spark the Node screens use (04-node). Amber dot is the tab's attention mark.
NODE_TAB_ICON = (
    '<svg class="bl" width="27" height="27" viewBox="0 0 100 100" style="flex:none">'
    '<defs><linearGradient id="gNodeTab" x1=".15" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">'
    '<stop offset="0" stop-color="#ecad9c"/><stop offset=".55" stop-color="#E07A5F"/><stop offset="1" stop-color="#9d5542"/>'
    '</linearGradient></defs>'
    '<path d="M50 4l11 24 25-6-14 22 20 18-26 3 2 26-18-18-18 18 2-26-26-3 20-18-14-22 25 6z" fill="url(#gNodeTab)" stroke="#703d30" stroke-width="2.2" stroke-linejoin="round"/>'
    '<ellipse cx="42" cy="50" rx="3.4" ry="4.4" fill="rgba(40,22,22,.88)"/>'
    '<ellipse cx="58" cy="50" rx="3.4" ry="4.4" fill="rgba(40,22,22,.88)"/>'
    '</svg>'
)
NODE_TAB_DOT = '<span class="ndot" style="top:2px;right:calc(50% - 20px);width:8px;height:8px;border-width:2px;border-color:#1c1c1f"></span>'

def tabbar3(active):
    tabs=[('today','Today','sun'),('agents','Agents','agents'),('node','Node',None),('pages','Pages','pages'),('more','More','grid')]
    out=''
    for k,l,i in tabs:
        if k=='agents': b='<span class="badge">3</span>'
        elif k=='node': b=NODE_TAB_DOT
        else: b=''
        icon = NODE_TAB_ICON if k=='node' else ic(i,24,1.7)
        out+=f'<div class="tab {"on" if k==active else ""}">{icon}{b}<span>{l}</span></div>'
    return f'<div class="tabbar">{out}</div>'
B2.page2 = page3
B2.tabbar2 = tabbar3

AGC = {'Codex':('linear-gradient(145deg,#ffffff,#b4b4bd)','#0a0a0a','Cx'),
       'Claude Code':('linear-gradient(145deg,#f2a47d,#c4592f)','#fff','CC'),
       'Cursor':('linear-gradient(145deg,#55555e,#222226)','#fff','Cu'),
       'Copilot':('linear-gradient(145deg,#ad92fb,#6d4fe0)','#fff','Co'),
       'Gemini CLI':('linear-gradient(145deg,#74a8ff,#2f62d9)','#fff','Ge'),
       'Routine':('linear-gradient(145deg,#3a3a40,#1d1d21)','#f4f4f5','')}
ST = {'amber':'#f5a524','blue':'#6aa7ff','purple':'#a78bfa','green':'#4cc38a','grey':'#5d5d64'}
def av(a, size=50, status=None):
    bg,fg,t = AGC[a]
    inner = t if t else ic('clock',size*0.46,2)
    sb = f'<span class="sb" style="background:{ST[status]}"></span>' if status else ''
    return f'<span class="av" style="width:{size}px;height:{size}px;background:{bg};color:{fg};font-size:{size*0.34:.0f}px">{inner}{sb}</span>'

def arow(agent, name, preview, date='', status='blue', chip='', right='', am=False):
    c = f'<span class="prc">{chip}</span>' if chip else ''
    r = right or f'<span class="d">{date}</span>'
    return f'<div class="arow">{av(agent,50,status)}<div class="tx"><div class="n"><span class="nm">{name}</span>{c}</div><div class="p {"am" if am else ""}">{preview}</div></div>{r}</div>'

def cmp(ph, low=False, stop=False, extra=''):
    right = f'<div class="b send">{ic("sq-stop",20,2)}</div>' if stop else f'<span class="mic">{ic("mic",20,1.8)}</span><div class="b send">{ic("wave",19,2.2)}</div>'
    return f'<div class="composer {"low" if low else ""}"><div class="b">{ic("plus",19,2)}</div><div class="ph">{ph}</div>{right}</div>'

def toprow(l, r, c=''):
    return f'<div class="toprow">{l}{c}<div class="rr">{r}</div></div>'
def rb(i, s=19): return f'<div class="rbtn">{ic(i,s,1.9)}</div>'
av_btn = '<div class="avatar">A</div>'
def back(): return f'<div class="rbtn">{ic("chev-l",20,2)}</div>'

# ============ AGENTS ============
def agents_home():
    c = f'''
<div class="sec3 am" style="margin-top:2px"><span>Needs you</span><span class="n">3 {ic('chev-r',12,2.4)}</span></div>
{arow('Claude Code','Test reply working','Wants to run a command','',status='amber',right='<span class="pill w sm act">Allow</span>',am=True)}
{arow('Codex','Agent’s own cloud','Asks which branch','',status='amber',chip='#265',right='<span class="pill sm act">Reply</span>',am=True)}
{arow('Routine','Morning brief','Move 3 cards to Done','',status='amber',right='<span class="pill sm act">Apply</span>',am=True)}
<div class="sec3"><span>Pinned</span><span class="n">2</span></div>
{arow('Codex','Summarise repo','ensemble · Reading docs/16_CODE_TAB.md','now','blue')}
{arow('Cursor','Board columns swipe','Checks passed · +312 −48','1h','purple','#271')}
<div class="sec3"><span>Active</span><span class="n">3</span></div>
{arow('Copilot','Settings grouped list','ensemble · feat/settings-list','3h','purple','#268')}
{arow('Cursor','Peek tap feedback','ensemble · fix/peek-feedback','4m','blue')}
'''
    body = f'''
{toprow(av_btn, rb('search')+rb('plus',20))}
<div class="titlerow" style="top:110px"><h1>Agents</h1><div class="chip"><span class="dot"></span>Akash’s-HomeServer{ic('chev-d',14,2)}</div></div>
<div class="content" style="top:168px;bottom:178px">{c}</div>
<div class="fade" style="height:100px;bottom:178px"></div>
{cmp('Ask an agent…')}
{tabbar3('agents')}'''
    return page3(body)

def thr_head(agent, title, status, tabs):
    seg = ''.join(f'<div class="{"on" if on else ""}">{t}</div>' for t,on in tabs)
    return f'''{toprow(back(), rb('more',20), f'<div class="cap">{av(agent,30)}<span class="nm">{title}</span><span class="sd" style="background:{ST[status]}"></span></div>')}
<div class="gseg">{seg}</div>'''

def thread_live():
    body = thr_head('Codex','Summarise repo','blue',[('Chat',True),('Changes',False)]) + f'''
<div class="body" style="top:164px;padding:4px 20px">
<div class="bub me">Summarise repo</div>
<div class="muted-line" style="margin-top:16px;margin-left:4px">Thought 4s {ic('chev-r',12,2)}</div>
<div class="steps" style="margin-top:10px;border-radius:22px;background:#121214">
 <div class="h">{ic('steps',17)}<span>6 steps</span><span class="mu">Read 5 files · Searched 2</span>{ic('chev-d',15,2)}</div>
 <div class="cur"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="7.5" stroke="#6aa7ff" opacity=".25"/><path d="M10 2.5a7.5 7.5 0 017.5 7.5" stroke="#6aa7ff"/></svg><span class="shimmer">Reading docs/16_CODE_TAB.md</span></div>
</div>
<div class="bub ag" style="margin-top:14px"><b>Ensemble</b> is an AI notes app and workspace for tasks, pages and files. It runs your coding agents on a paired computer. Threads live in the <span class="ik">Code</span> tab<span class="caret" style="height:15px;width:7px"></span></div>
<div class="ask" style="position:absolute;left:14px;right:14px;bottom:112px;border-radius:28px;background:#121214">
 <div class="h"><span style="color:var(--amber)">{ic('bolt',17,2)}</span>Allow Codex to run a command?</div>
 <div class="cmd mono"><span class="p">$ </span>pnpm install --frozen-lockfile</div>
 <div class="wd">in ~/code/ensemble</div>
 <div class="btns"><span class="pill">Don’t allow</span><span class="pill w">Allow</span></div>
 <div class="always">Allow for this session</div>
</div></div>
<div class="fade" style="height:140px"></div>
{cmp('Steer Codex…', low=True, stop=True)}'''
    return page3(body)

def img(c1,c2,rot,left,top,z):
    return f'<div class="im" style="background:linear-gradient(160deg,{c1},{c2});transform:rotate({rot}deg);left:{left}px;top:{top}px;z-index:{z}"><i style="width:55%"></i><i style="width:80%"></i><b></b><i style="width:65%"></i></div>'

def thread_done():
    body = thr_head('Codex','Board columns','green',[('Chat',True),('Changes',False)]) + f'''
<div class="body" style="top:160px;padding:4px 20px">
<div class="bub me" style="max-width:82%">Make board columns snap one per swipe, then screenshot it.</div>
<div class="bub ag" style="margin-top:14px">Done. Columns now snap one per swipe via <span class="ik">useColumnSnap</span>. Notes and a test are attached.</div>
<div style="display:flex;gap:10px;margin-top:10px">
 <div class="fchip" style="flex:1"><div class="fi">{ic('doc',20,1.7)}</div><div style="min-width:0"><div class="fn">SUMMARY.md</div><div class="fm">MD · 2.2 KB</div></div></div>
 <div class="fchip" style="flex:1"><div class="fi">{ic('doc',20,1.7)}</div><div style="min-width:0"><div class="fn">snap_test.py</div><div class="fm">PY · 1.4 KB</div></div></div>
</div>
<div class="stack" style="margin-top:14px">{img('#2b3a55','#10151f',-9,2,10,1)}{img('#3a2b55','#14101f',0,32,4,2)}{img('#2b5544','#0f1a15',9,62,10,3)}
 <div class="stlabel">4 images<small>Screenshots · Codex</small></div></div>
<div class="card" style="margin-top:6px;padding:0;border-radius:22px;background:#121214"><div class="crow" style="padding:13px 16px"><div class="ibox" style="background:var(--s2)">{ic('pr',18,1.8)}</div><div class="tx"><div class="t" style="font-size:15.5px">Changes <span style="color:var(--mu)">5</span></div><div class="s"><span class="g">+312</span> <span class="rd">−48</span> · review only</div></div><span class="pill w sm">View PR</span></div></div>
<div class="cimsg" style="margin:14px 0 0">CI success on dca4b19</div>
</div>
<div class="fade" style="height:140px"></div>
{cmp('Ask Codex', low=True)}'''
    return page3(body)

TERM = '''<span class="p">›</span> <span class="b">Summarise repo</span>

<span class="bl">●</span> Read docs/00_PROJECT_OVERVIEW.md
<span class="bl">●</span> Read docs/16_CODE_TAB.md
<span class="bl">●</span> Search "Needs me" <span class="d">· 14 hits</span>

<span class="b">Ensemble</span> is one account across 4 surfaces:
  <span class="d">1.</span> Hub web app     <span class="d">apps/web</span>
  <span class="d">2.</span> Desktop app     <span class="d">apps/desktop</span>
  <span class="d">3.</span> CLI             <span class="d">packages/cli</span>
  <span class="d">4.</span> Editor bridge   <span class="d">packages/bridge</span>

<span class="y">✻</span> <span class="d">Cogitated for 1m 19s</span>
<span class="p">›</span> <span style="display:inline-block;width:8px;height:15px;background:#f4f4f5;vertical-align:-3px"></span>'''
def thread_terminal():
    body = thr_head('Codex','Summarise repo','blue',[('Chat',False),('Changes',False),('Terminal <span class="adv">Adv</span>',True)]) + f'''
<div class="body" style="top:164px;padding:4px 20px"><div class="term">{TERM}</div></div>
<div class="statusline"><span style="color:var(--green)">●</span><span>gpt-6.1-sol</span><span>·</span><span>ensemble</span><span>·</span><span>main</span><span style="margin-left:auto">ctx 42%</span></div>
<div class="keys"><div class="key">Esc</div><div class="key">Tab</div><div class="key">←</div><div class="key">↑</div><div class="key">↓</div><div class="key">→</div><div class="key" style="flex:1.6">Ctrl+C</div></div>
<div class="composer low"><div class="ph mono" style="font-size:14px;padding-left:12px">Type a command…</div><div class="b send">{ic('send',19,2.4)}</div></div>'''
    return page3(body)

def changes():
    s = B2.changes_modal()
    s = s.replace('5 files · <span class="g">','5 files · read-only · <span class="g">')
    return s

def new_thread():
    base = agents_home().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    th = lambda a,b: f'<div class="th" style="background:linear-gradient(160deg,{a},{b})"><div class="x">{ic("x",10,3)}</div></div>'
    sheet = f'''
<div class="dim"></div>
<div class="sheet" style="top:64px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:18px">
<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">New thread</div><div style="font-size:14px;color:var(--mu);margin-top:4px">Start an agent on Akash’s-HomeServer.</div></div>
<div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div class="fld" style="margin-top:20px"><div class="lbl">Prompt</div><div class="prompt" style="height:122px;font-size:16px;background:#141416"><span class="cr"></span>What should the agent do?
 <div class="thumbs" style="position:absolute;left:14px;bottom:12px;margin:0">{th('#2b3a55','#10151f')}{th('#3a2b55','#14101f')}</div>
 <div class="b send" style="position:absolute;right:10px;bottom:10px;width:38px;height:38px;border-radius:50%;background:var(--acc);color:#1a0a00;display:flex;align-items:center;justify-content:center">{ic('arrow-up',19,2.4)}</div></div></div>
<div class="fld"><div class="lbl">Repository</div><div class="sel">{REPO}ensemble<span style="color:var(--mu2);font-weight:400;font-size:14px">~/code/ensemble</span><span class="r">{ic('chev-ud',15,2)}</span></div></div>
<div class="fld"><div class="lbl">Thread name <span class="o">Optional</span></div><div class="sel"><span class="ph">Auto from prompt</span></div></div>
<div class="fld"><div class="lbl">Agent</div><div class="sel">{av('Codex',26)}Codex<span style="color:var(--mu2);font-weight:400;font-size:14px">gpt-6.1-sol</span><span class="r">{ic('chev-ud',15,2)}</span></div></div>
<div class="fld"><div class="lbl">Run mode</div><div class="seg" style="height:42px"><div class="on">Ask</div><div>Review only</div><div>Unattended</div></div></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:18px;font-size:15px;color:var(--tx2);font-weight:500">{ic('chev-r',14,2.2)}Advanced<span style="color:var(--mu2);font-weight:400;font-size:13.5px;margin-left:4px">branch, worktree, cloud run</span></div>
<div class="start">Start thread</div>
</div>'''
    return page3(base+sheet)

# ============ NEEDS ME ============
def nm_head(sub):
    return f'''{toprow(back(), rb('filter',18))}
<div class="hdr" style="top:110px"><h1>Needs me</h1><div class="sub">{sub}</div></div>'''

def needs_list():
    c = f'''
<div class="tbpills" style="margin:0 0 14px"><span class="tp on">All 3</span><span class="tp">Approvals 1</span><span class="tp">Replies 1</span><span class="tp">Apply 1</span></div>
<div class="nmc am">
 <div class="hd">{av('Claude Code',40)}<div style="min-width:0;flex:1"><div class="t">Test reply working</div><div class="s">Claude Code · ensemble · 2m</div></div></div>
 <div class="ask">Wants to run a command</div>
 <div class="cmd mono"><span style="color:var(--mu2)">$ </span>pnpm test --filter web</div>
 <div class="btns"><span class="pill">Deny</span><span class="pill w">Allow</span></div>
 <div class="link">Allow for this session</div>
</div>
<div class="nmc am">
 <div class="hd">{av('Codex',40)}<div style="min-width:0;flex:1"><div class="t">Agent’s own cloud <span class="prc" style="vertical-align:2px">#265</span></div><div class="s">Codex cloud · ensemble · 9m</div></div></div>
 <div class="ask">Which branch should I target?</div>
 <div class="chips"><span>main</span><span>release/1.4</span></div>
 <div class="reply">Reply…<div class="s">{ic('arrow-up',17,2.4)}</div></div>
</div>
<div class="nmc am">
 <div class="hd">{av('Routine',40)}<div style="min-width:0;flex:1"><div class="t">Morning brief</div><div class="s">Waiting for Apply · Ensemble board</div></div></div>
 <div class="ask">Move 3 cards to Done</div>
 <div class="btns"><span class="pill">Dismiss</span><span class="pill w">Apply</span></div>
</div>
<div class="sec3" style="margin-top:6px"><span>Only someone else can answer</span></div>
'''
    body = nm_head('3 waiting on you · mock data') + f'''
<div class="content" style="top:196px">{c}</div>
<div class="fade" style="height:120px"></div>'''
    return page3(body)

def needs_detail():
    body = f'''{toprow(back(), rb('more',20), '<div class="cap"><span class="sd" style="background:var(--amber)"></span><span class="nm">Needs you · 1 of 3</span></div>')}
<div style="position:absolute;top:118px;left:20px;right:20px">
<div style="display:flex;align-items:center;gap:14px">{av('Claude Code',56,'amber')}<div><div style="font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2">Wants to run a command</div><div style="font-size:14px;color:var(--mu);margin-top:3px">Test reply working · 2m ago</div></div></div>
<div class="lab" style="margin-top:26px">Command</div>
<div class="nmc" style="padding:14px;border-radius:20px;margin:0"><div class="cmd mono" style="margin:0;background:#0a0a0b"><span style="color:var(--mu2)">$ </span>pnpm test --filter web</div></div>
<div class="lab">Details</div>
<div class="card" style="padding:4px 16px;border-radius:22px">
 <div class="pr2"><span class="k">Tool</span><span class="v">Run a command</span></div>
 <div class="pr2" style="border-top:1px solid var(--line)"><span class="k">Agent</span><span class="v">Claude Code</span></div>
 <div class="pr2" style="border-top:1px solid var(--line)"><span class="k">Folder</span><span class="v mono" style="font-size:13px">~/code/ensemble</span></div>
 <div class="pr2" style="border-top:1px solid var(--line)"><span class="k">Computer</span><span class="v"><span class="dot" style="display:inline-block;margin-right:8px"></span>Akash’s-HomeServer</span></div>
 <div class="pr2" style="border-top:1px solid var(--line)"><span class="k">Time left</span><span class="v">23 h</span></div>
</div>
<div style="text-align:center;margin-top:18px;font-size:14px;color:var(--tx2);font-weight:500;display:flex;gap:6px;justify-content:center;align-items:center">Open thread {ic('chev-r',13,2.2)}</div>
</div>
<div class="fade" style="height:200px"></div>
<div style="position:absolute;left:20px;right:20px;bottom:40px;z-index:30">
 <div class="btns"><span class="pill lg" style="flex:1;height:52px;border-radius:26px">Deny</span><span class="pill w lg" style="flex:1;height:52px;border-radius:26px">Allow</span></div>
 <div class="link" style="text-align:center;font-size:14px;color:var(--mu);margin-top:14px">Allow for this session</div>
</div>'''
    return page3(body)

def needs_clear():
    body = f'''{toprow(back(), '')}
<div class="hdr" style="top:110px"><h1>Needs me</h1></div>
<div style="position:absolute;left:0;right:0;top:300px;text-align:center;padding:0 40px">
 <div style="width:96px;height:96px;border-radius:50%;margin:0 auto;border:2px solid rgba(76,195,138,.5);background:rgba(76,195,138,.08);display:flex;align-items:center;justify-content:center;color:var(--green)">{ic('check',44,2)}</div>
 <div style="font-size:26px;font-weight:700;letter-spacing:-.02em;margin-top:26px">All clear</div>
 <div style="font-size:15.5px;color:var(--mu);line-height:1.5;margin-top:10px">Your agents are working without you. We’ll tell you here, and with a notification, when one needs an answer.</div>
 <div class="pill w lg" style="margin-top:28px;height:48px;padding:0 28px">View agents</div>
</div>'''
    return page3(body)

# ============ TODAY ============
def today(h=852):
    def sec(t, n='', am=False, link=False):
        l = ic('chev-r',12,2.4) if link else ''
        return f'<div class="sec3 {"am" if am else ""}"><span>{t}</span><span class="n">{n}{l}</span></div>'
    c = f'''
<div class="glance"><span class="gl"><b>12</b>open</span><span class="gl"><b>4</b>due today</span><span class="gl" style="color:#f0716b"><b style="color:#f0716b">1</b>overdue</span><span class="gl"><b>2</b>agents working</span></div>
<div class="card crow" style="margin-top:14px;border-color:rgba(245,165,36,.22)"><span class="rdot" style="background:var(--amber);width:9px;height:9px"></span><div class="tx"><div class="t">3 waiting on you</div><div class="s">Allow, reply or apply</div></div>{ic('chev-r',16,2.2,'class="ic chev"')}</div>
{sec('Pinned','Pin to Today')}
<div style="display:flex;gap:10px;margin-right:-20px;overflow:hidden">
 <div class="pin"><span class="emj" style="color:var(--mu)">{ic('target',20,1.8)}</span><span class="nm">Q1 goals</span></div>
 <div class="pin"><span class="emj" style="color:var(--mu)">{ic('phone',20,1.8)}</span><span class="nm">iPhone app research</span></div>
 <div class="pin"><span class="emj" style="color:var(--mu)">{ic('puzzle',20,1.8)}</span><span class="nm">Peek tap feedback</span></div>
</div>
{sec('Morning brief','08:00')}
<div class="card" style="padding:15px 16px;font-size:14.5px;line-height:1.55;color:var(--tx2)">4 tasks due today on Ensemble board. Codex opened #271 and checks passed. 2 pinned tasks still in To do.</div>
{sec('Focus now','Next 3')}
<div class="card" style="padding:4px 16px">
 <div class="fk"><span class="cir"></span><div style="flex:1"><div class="t">Board columns swipe</div><div class="s">Due Fri · High</div></div></div>
 <div class="fk" style="border-top:1px solid var(--line)"><span class="cir"></span><div style="flex:1"><div class="t">Tap feedback on card peek</div><div class="s">Due Fri</div></div></div>
 <div class="fk" style="border-top:1px solid var(--line)"><span class="cir"></span><div style="flex:1"><div class="t">Review #268 settings list</div><div class="s">Overdue · 1d</div></div></div>
</div>
{sec('Triage','3 proposed')}
<div class="card" style="padding:14px 16px"><div style="font-size:15.5px;font-weight:600">Dark-mode toggle for routines</div><div style="font-size:12.5px;color:var(--mu);margin-top:2px">Proposed by Morning brief</div><div class="btns" style="margin-top:12px"><span class="pill w sm">Add to board</span><span class="pill sm">Later</span></div></div>
{sec('Reminders','2')}
<div class="card" style="padding:4px 16px">
 <div class="fk"><span style="color:var(--mu)">{ic('clock',19,1.8)}</span><div style="flex:1"><div class="t">Follow up on #268 review</div><div class="s">Today · 5:00 pm</div></div></div>
 <div class="fk" style="border-top:1px solid var(--line)"><span style="color:var(--mu)">{ic('clock',19,1.8)}</span><div style="flex:1"><div class="t">Inbox digest has gone quiet</div><div class="s">Paused since 28 Nov</div></div></div>
</div>
{sec('Agents at work','Runs',link=True)}
<div class="card" style="padding:14px 16px"><div style="display:flex;gap:10px"><div style="flex:1"><div style="font-size:24px;font-weight:700">2</div><div style="font-size:12px;color:var(--mu)">Running</div></div><div style="flex:1"><div style="font-size:24px;font-weight:700">1</div><div style="font-size:12px;color:var(--mu)">Queued</div></div><div style="flex:1"><div style="font-size:24px;font-weight:700;color:var(--amber)">3</div><div style="font-size:12px;color:var(--mu)">Need you</div></div></div>
<div style="display:flex;gap:-4px;margin-top:14px;align-items:center">{av('Codex',28)}<span style="margin-left:-6px">{av('Cursor',28)}</span><span style="margin-left:-6px">{av('Claude Code',28)}</span><span style="margin-left:10px;font-size:13px;color:var(--mu)">on Akash’s-HomeServer</span></div></div>
{sec('Your week','Recap',link=True)}
<div class="card" style="padding:14px 16px"><div class="bars" style="height:64px;gap:8px">{''.join(f'<div class="{"hi" if i==6 else ""}" style="height:{x}%"></div>' for i,x in enumerate([40,62,30,70,55,85,48]))}</div><div class="bxl" style="gap:8px"><span>F</span><span>S</span><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span></div><div style="font-size:13px;color:var(--mu);margin-top:10px">23 tasks finished · 5-day streak</div></div>
'''
    body = f'''
{toprow(av_btn, rb('bell'))}
<div class="hdr" style="top:110px"><h1>Good evening</h1><div class="sub">Thursday, 3 December</div></div>
<div class="content" style="top:184px">{c}</div>
{'<div class="fade" style="height:200px"></div>' if h==852 else ''}
{tabbar3('today')}'''
    return page3(body, h)

# ============ PAGES / BOARD ============
def board():
    def card(t, tag, foot):
        return f'<div class="kcard"><div class="t">{t}</div><div class="lbs">{tag}</div><div class="ft2">{foot}</div></div>'
    def lb(x,b,f): return f'<span class="lbl2" style="background:{b};color:{f}">{x}</span>'
    MOB=lb('mobile','rgba(167,139,250,.16)','#c4b5fd'); BRD=lb('board','rgba(76,195,138,.14)','#86e0b3'); AGT=lb('agents','rgba(106,167,255,.16)','#9cc3ff')
    g = lambda a: av(a,20)
    col=''.join([
      card('Board columns swipe one at a time',MOB,f'{g("Codex")}<span class="shimmer" style="font-weight:500">Codex is working</span><span style="margin-left:auto">Fri</span>'),
      card('Settings as a grouped list',MOB,f'{g("Copilot")}<span>Copilot · PR #268</span><span style="margin-left:auto">Mon</span>'),
      card('Peek tap feedback',BRD,f'{g("Cursor")}<span>Cursor</span><span style="margin-left:auto">Today</span>'),
      card('Needs me badge counts reminders',AGT,'<span class="avatar" style="width:20px;height:20px;font-size:9px;box-shadow:none;backdrop-filter:none">A</span><span>Akash</span>'),
    ])
    body = f'''
{toprow(av_btn, rb('filter',18)+rb('plus',20))}
<div class="hdr" style="top:110px;display:flex;align-items:center;gap:8px"><h1>Ensemble board</h1><span style="color:var(--mu)">{ic('chev-d',18,2.2)}</span></div>
<div style="position:absolute;top:166px;left:20px;right:0;display:flex;gap:8px;z-index:20;overflow:hidden">
<span class="tp">Proposed <span style="color:var(--mu2)">9</span></span><span class="tp">To do <span style="color:var(--mu2)">12</span></span><span class="tp on">In progress <span style="opacity:.55">7</span></span><span class="tp">Done <span style="color:var(--mu2)">19</span></span></div>
<div class="content" style="top:218px;padding:0 0 0 20px;display:flex;gap:12px">
<div style="width:325px;flex:none">{col}</div>
<div style="width:325px;flex:none;opacity:.45">{card('Morning brief at 07:30',lb('routines','rgba(245,165,36,.14)','#f5c26b'),'Done')}{card('Fix composer overlap',MOB,'Done')}</div>
</div>
<div style="position:absolute;bottom:106px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:31"><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i><i style="width:18px;height:6px;border-radius:3px;background:var(--tx)"></i><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i></div>
<div class="fade" style="height:220px"></div>
{tabbar3('pages')}'''
    return page3(body)

# ============ MORE & friends ============
def more():
    def r(i, t, s, opt=False, badge=''):
        o = '<span class="prc" style="margin-left:6px">Optional</span>' if opt else ''
        return f'<div class="crow"><div class="ibox">{ic(i,19,1.8)}</div><div class="tx"><div class="t" style="display:flex;align-items:center">{t}{o}</div><div class="s">{s}</div></div>{ic("chev-r",16,2.2,"class=\'ic chev\'")}</div>'
    c = f'''
<div class="card" style="margin-top:6px">{r('play','Runs','3 today · 1 stopped')}{r('clock','Routines','4 routines · next 08:00')}{r('chart','Metrics','Agent limits and usage')}{r('files','Files','128 files · view only for code')}</div>
<div class="sec3"><span>Optional</span></div>
<div class="card">{r('recap','Weekly recap','Week 49 is ready')}</div>'''
    body = f'''{toprow(av_btn,'')}
<div class="hdr" style="top:110px"><h1>More</h1></div>
<div class="content" style="top:176px">{c}</div>
{tabbar3('more')}'''
    return page3(body)

def metrics():
    def u(a, plan, rows):
        rs=''
        for k,p,rst,col in rows:
            rs+=f'<div class="urow"><span class="k">{k}</span><div class="bar"><i style="width:{p}%;background:{col}"></i></div><span class="pc">{p}%</span><span class="rs">{rst}</span></div>'
        return f'<div class="card usage" style="padding:14px 16px;margin-bottom:10px"><div class="hd" style="margin-bottom:8px">{av(a,34)}<div><div class="t">{a}</div><div class="s">{plan}</div></div></div>{rs}</div>'
    def m(a, plan, p, rst):
        return f'<div class="urow" style="height:44px">{av(a,28)}<div style="width:70px;font-size:13.5px;font-weight:600">{a}</div><div class="bar"><i style="width:{p}%;background:var(--green)"></i></div><span class="pc">{p}%</span><span class="rs">{rst}</span></div>'
    G='var(--green)';A='var(--amber)'
    c = f"""
{u('Codex','ChatGPT Pro plan',[('5-hour',86,'resets 1h 05m',A),('Weekly',41,'resets Sun',G)])}
{u('Claude Code','Max plan',[('5-hour',6,'resets 3h 12m',G),('Weekly',2,'resets Mon',G)])}
<div class="card" style="padding:6px 16px;margin-bottom:10px">{m('Cursor','Pro',62,'resets 1 Jan')}<div style="border-top:1px solid var(--line)"></div>{m('Copilot','Pro+',34,'resets 1 Jan')}<div style="border-top:1px solid var(--line)"></div><div class="urow" style="height:44px">{av('Gemini CLI',28)}<div style="font-size:13.5px;font-weight:600;width:96px">Gemini CLI</div><span style="color:var(--mu2);font-size:13px">Plan usage not reported</span></div></div>
<div class="sec3" style="margin-top:18px"><span>Credits per day</span><span class="n">7 days</span></div>
<div class="card" style="padding:12px 14px 8px"><div class="bars" style="height:50px;gap:10px">{''.join(f'<div class="{"hi" if i==6 else ""}" style="height:{x}%"></div>' for i,x in enumerate([40,58,34,66,48,82,52]))}</div><div class="bxl" style="gap:10px"><span>F</span><span>S</span><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span></div></div>
"""
    body = f'''{toprow(back(),'')}
<div class="hdr" style="top:110px"><h1>Metrics</h1><div class="sub">Agent limits and usage · mock data</div></div>
<div class="content" style="top:190px">{c}</div>'''
    return page3(body)

def settings():
    def r(i,t,v=''):
        return f'<div class="srow">{ic(i,20,1.8,"class=\'ic lead\'")}<span class="k2">{t}</span><span class="v">{v}{ic("chev-r",14,2.2)}</span></div>'
    tg = f'<div class="srow">{ic("term",20,1.8,"class=\'ic lead\'")}<span class="k2">Show terminal in threads</span><div class="tog off"></div></div>'
    c = f'''
<div class="searchf" style="margin-top:2px">{ic('search',16,2)}Search settings</div>
<div class="sec3"><span>Personal</span></div>
<div class="card">{r('person','Account','Akash Sharma')}{r('moon','Appearance','Dark')}{r('bell','Notifications','Quiet 23:00–07:00')}</div>
<div class="sec3"><span>AI</span></div>
<div class="card">{r('sparkle','Assistant','gpt-6.1-sol')}{r('agents','Agents','Ask before run')}{tg}</div>
<div style="font-size:12.5px;color:var(--mu);margin:8px 6px 0;line-height:1.4">Advanced. Adds a Terminal tab to agent threads. Off by default.</div>
<div class="sec3"><span>Workspace</span></div>
<div class="card">{r('cpu','Computers','HomeServer')}{r('link','Connections','GitHub, Google')}{r('user2','Spaces & sharing')}</div>
'''
    body = f'''{toprow(back(),'')}
<div class="hdr" style="top:110px"><h1>Settings</h1></div>
<div class="content" style="top:176px">{c}</div>
<div class="fade" style="height:100px"></div>'''
    return page3(body)

def avatar_sheet():
    base = today().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    def r(i,t,v='',red=False):
        col = 'color:var(--red)' if red else ''
        return f'<div class="srow" style="{col}">{ic(i,20,1.8,"class=\'ic lead\'" if not red else "")}<span class="k2">{t}</span><span class="v">{v}{"" if red else ic("chev-r",14,2.2)}</span></div>'
    sheet = f'''
<div class="dim"></div>
<div class="sheet" style="top:290px;padding:0 18px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;align-items:center;gap:14px;margin:20px 2px 18px"><div class="avatar" style="width:56px;height:56px;font-size:22px;box-shadow:none">A</div><div><div style="font-size:19px;font-weight:700">Akash Sharma</div><div style="font-size:13.5px;color:var(--mu);margin-top:2px">Pro · akash@example.com</div></div></div>
<div class="card">{r('gear','Settings')}{r('cpu','Pair a computer','1 paired')}{r('bell','Notifications','Agents, routines')}</div>
<div class="card" style="margin-top:12px">{r('help','Help & feedback')}{r('logout','Sign out',red=True)}</div>
</div>'''
    return page3(base+sheet)

# ============ FILES ============
def fbox(ext):
    m={'PDF':'#f0716b','PPTX':'#f59e42','PNG':'#6aa7ff','CSV':'#4cc38a','MD':'#c9c9cd','PY':'#7fb7ff','PATCH':'#a78bfa'}
    c=m[ext]
    return f'<span class="fi" style="background:{c}22;color:{c}">{ext}</span>'
def frow(ext,n,meta,lock=False):
    l = f'<span style="color:var(--mu2)">{ic("lock",13,2)}</span>' if lock else ''
    return f'<div class="frow3">{fbox(ext)}<div class="tx"><div class="n">{n}</div><div class="p">{meta}</div></div>{l}</div>'
def files_list(sheet=False):
    c = f'''
<div class="searchf" style="margin-top:2px">{ic('search',16,2)}Search files</div>
<div class="tbpills" style="margin:14px 0 0"><span class="tp on">All</span><span class="tp">Documents</span><span class="tp">From agents</span></div>
<div class="sec3"><span>Documents</span></div>
{frow('PDF','Q4-roadmap.pdf','2.4 MB · Ensemble board · today')}
{frow('PPTX','Investor-update.pptx','8.1 MB · yesterday')}
{frow('CSV','agent-usage-nov.csv','48 KB · 28 Nov')}
<div class="sec3"><span>From agents · view only</span></div>
{frow('MD','SUMMARY.md','MD · 2.2 KB · Codex',True)}
{frow('PY','snap_test.py','PY · 1.4 KB · Codex',True)}
{frow('PATCH','board-columns.patch','12 KB · Cursor',True)}
'''
    sh=''
    if sheet:
        sh = f'''<div class="dim" style="background:rgba(0,0,0,.55)"></div>
<div class="asheet"><div class="grp">
<div class="hd"><span class="fi" style="width:42px;height:42px;border-radius:12px;background:#f0716b22;color:#f0716b;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800">PDF</span><div><div style="font-size:15px;font-weight:600">Q4-roadmap.pdf</div><div style="font-size:13px;color:#a1a1a8;margin-top:2px">PDF · 2.4 MB</div></div></div>
<div class="it">Quick Look{ic('eye',22,1.8)}</div>
<div class="it">Open in Files{ic('folder',22,1.8)}</div>
<div class="it">Save to Files{ic('download',22,1.8)}</div>
<div class="it">Share…{ic('share',22,1.8)}</div>
</div><div class="cancel">Cancel</div></div>'''
    body = f'''{toprow(back(), rb('filter',18))}
<div class="hdr" style="top:110px"><h1>Files</h1></div>
<div class="content" style="top:176px">{c}</div>{sh}'''
    return page3(body)

def vsheet(inner, name, meta, over):
    base = files_list().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    return page3(base + f'''<div class="dim" style="background:rgba(0,0,0,.5)"></div>
<div class="vs"><div class="grab"></div>
<div class="vh">{rb('x',18)}<div class="vt"><div class="a">{name}</div><div class="b">{meta}<span class="ro">{ic('lock',11,2.2)}View only</span></div></div>{rb('share',18)}</div>
<div class="vb">{inner}</div></div>''')

def view_md():
    inner = '''<div class="md"><h1>Summary: Ensemble repo</h1>
<p>Ensemble is an AI notes app and workspace. Agents run on a paired computer and the hub never holds provider logins.</p>
<h2>Surfaces</h2>
<ul><li>Hub web app at <span class="ik">apps/web</span></li><li>Desktop app and CLI</li><li>Editor bridge for your IDE</li></ul>
<h2>Agents tab</h2>
<p>Threads stream a turn, ask for permission, and end in a review you accept or reject.</p>
<div class="blk">pnpm install
pnpm --filter web dev</div>
<h2>Open questions</h2>
<ul><li>Which branch do cloud runs target?</li><li>Should Needs me count reminders?</li></ul></div>'''
    return vsheet(inner,'SUMMARY.md','MD · 2.2 KB',False)

def view_py():
    K=lambda s:f'<span class="k">{s}</span>'; F=lambda s:f'<span class="f">{s}</span>'; S=lambda s:f'<span class="s2">{s}</span>'
    lines=[ (1,f'{K("import")} pytest'),(2,f'{K("from")} board {K("import")} snap_index'),(3,''),
     (4,f'{K("def")} {F("test_snap_one_column")}():'),(5,f'    cols = [{S(chr(34)+"todo"+chr(34))}, {S(chr(34)+"doing"+chr(34))}, {S(chr(34)+"done"+chr(34))}]'),
     (6,f'    {K("assert")} snap_index(x=120, w=325) == 0'),(7,f'    {K("assert")} snap_index(x=330, w=325) == 1'),(8,''),
     (9,f'{K("def")} {F("test_clamps_at_last")}():'),(10,f'    {K("assert")} snap_index(x=9999, w=325, n=4) == 3'),(11,''),
     (12,f'{K("def")} {F("test_empty_column")}():'),(13,f'    {K("assert")} snap_index(x=0, w=325, n=0) == 0')]
    html=''.join(f'<div class="l"><span class="n">{n}</span><span class="cd">{t}</span></div>' for n,t in lines)
    inner=f'<div class="pycode" style="margin:0 -8px">{html}</div>'
    return vsheet(inner,'snap_test.py','PY · 1.4 KB',False)

SCREENS = [
 ('agents','v3-a1-agents-home', agents_home, 852, 'Agents home', 'Logo avatars, status dot, Needs you group opens Needs me.'),
 ('agents','v3-a2-thread-live', thread_live, 852, 'Thread · live', 'Header capsule, Chat/Changes only, bubbles, Allow card, Steer + Stop.'),
 ('agents','v3-a3-thread-artifacts', thread_done, 852, 'Thread · finished', 'File chips (view only), 4-image stack, Changes card, CI line.'),
 ('agents','v3-a4-changes-review', changes, 852, 'Changes review', 'Review only: read-only diff, Accept / Reject, Commit & push.'),
 ('agents','v3-a5-new-thread-sheet', new_thread, 852, 'New thread sheet', 'Image thumbs with X badges, orange send, run mode.'),
 ('agents','v3-a6-thread-terminal-advanced', thread_terminal, 852, 'Terminal (advanced)', 'Only shown when Settings → Show terminal is on.'),
 ('needs','v3-n1-needs-me', needs_list, 852, 'Needs me', 'Approvals, replies and Apply queue with inline actions.'),
 ('needs','v3-n2-needs-me-detail', needs_detail, 852, 'Needs me · detail', 'Full command, labelled details, Allow / Deny.'),
 ('needs','v3-n3-needs-me-clear', needs_clear, 852, 'Needs me · all clear', 'Empty state.'),
 ('today','v3-t1-today', today, 852, 'Today', 'Glance chips, Needs you banner, Pinned, brief, Focus now.'),
 ('today','v3-t1b-today-full-scroll', lambda: today(1900), 1900, 'Today (full scroll)', 'Adds Triage, Reminders, Agents at work, Your week.'),
 ('pages','v3-p1-pages-list', B2.pages_list, 852, 'Pages', 'Notion-style tree, line icons, favourites.'),
 ('pages','v3-p2-page-doc', B2.page_doc, 852, 'Page (editable)', 'Properties, blocks, hand off to an agent.'),
 ('pages','v3-p3-board', board, 852, 'Board', 'Exactly one tag per card.'),
 ('more','v3-m0-more', more, 852, 'More', 'Files is a main row; Weekly recap optional.'),
 ('more','v3-r1-runs', B2.runs, 852, 'Runs', 'Glass controls, same list.'),
 ('more','v3-ro1-routines', B2.routines, 852, 'Routines', 'Same cards, refined spacing.'),
 ('more','v3-ro2-routine-detail', B2.routine_detail, 852, 'Routine detail', 'Run now, Apply queue, latest result.'),
 ('more','v3-me1-metrics', metrics, 852, 'Metrics', 'Per-agent limits, usage bars, reset times, one chart.'),
 ('more','v3-w1-weekly-recap', B2.recap, 852, 'Weekly recap', 'Optional.'),
 ('files','v3-f1-files', files_list, 852, 'Files', 'Documents and view-only agent output.'),
 ('files','v3-f2-file-viewer-md', view_md, 852, 'File viewer · markdown', 'Read-only sheet, share only.'),
 ('files','v3-f3-file-viewer-code', view_py, 852, 'File viewer · code', 'Read-only, no edit.'),
 ('files','v3-f4-native-action-sheet', lambda: files_list(True), 852, 'Native file actions', 'PDF and Office: Quick Look, Files, Save, Share.'),
 ('settings','v3-s1-avatar-sheet', avatar_sheet, 852, 'Avatar sheet', 'Only way into Settings; no gear icon.'),
 ('settings','v3-s2-settings', settings, 852, 'Settings', 'Includes “Show terminal in threads” toggle (off).'),
]
if __name__ == '__main__':
    os.makedirs(f'{ROOT}/html', exist_ok=True)
    for g,n,fn,h,t,d in SCREENS:
        open(f'{ROOT}/html/{n}.html','w').write(fn())
    print('built', len(SCREENS))
