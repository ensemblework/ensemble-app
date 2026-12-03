# v5 Node tab. Does not modify v4 sources or PNGs.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_v4 as B4
from build_v4 import (
    ICONS, ic, CSS, CSS2, CSS3, CSS4, statusbar, ROOT,
    toprow, rb, back, av_btn, blob, nb, NODE, COLS, TEMPL,
    cmp4, chat_head, fchip, lk, FILES, tabbar4,
)

ICONS.update({
    'tasks': '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><path d="M8 12.2l2.4 2.4L16.2 9"/>',
    'crown': '<path d="M4 16.5l1.6-8 4.2 3.6L12 5.5l2.2 6.6 4.2-3.6 1.6 8z"/><path d="M5 18.5h14"/>',
    'userx': '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0111 0M16 10l5 5M21 10l-5 5"/>',
})

HANDLES = {
    'browse-amazon': ('@browse-amazon', 'marketplace'),
    'Flight-booking': ('@flight-booking', 'flight-booking helper'),
    'TechLead': ('@techlead', 'techlead'),
    'SWE-1': ('@swe-1', 'swe-1'),
    'SWE-2': ('@swe-2', 'swe-2'),
    'Docs': ('@docs', 'docs'),
    'issue-maintainer': ('@issue-maintainer', 'issue-maintainer'),
    'Researcher': ('@researcher', 'researcher'),
    'steam-buy': ('@steam-buy', 'steam-buy'),
}
YOUR_NODES = ['browse-amazon','Flight-booking','TechLead','SWE-1','SWE-2','Docs','issue-maintainer','Researcher','steam-buy']
CREW = ['TechLead','SWE-1','SWE-2','Docs','issue-maintainer']
NOT_IN = ['browse-amazon','Flight-booking','Researcher','steam-buy']

CSS5 = """
.cl{position:relative;flex:none}
.cl svg{display:block}
.mch{display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,.10);border-radius:10px;padding:1px 8px 1px 3px;font-size:13.5px;font-weight:600;vertical-align:2px;color:var(--tx)}
.apill{display:flex;align-items:flex-start;gap:8px;background:rgba(76,195,138,.10);border:1px solid rgba(76,195,138,.22);border-radius:16px;padding:8px 10px;margin-bottom:8px}
.apill .tick{width:22px;height:22px;border-radius:50%;background:#30d158;color:#062;display:flex;align-items:center;justify-content:center;flex:none;margin-top:1px}
.apill .tx{flex:1;min-width:0;font-size:13.5px;line-height:1.35;color:var(--tx2)}
.apill .tx b{color:var(--tx);font-weight:600}
.apill .end{display:flex;align-items:center;gap:4px;color:var(--mu);flex:none;margin-top:2px}
.sys{text-align:center;font-size:13px;color:var(--mu);margin:10px 8px 4px;line-height:1.35}
.fail{color:#ff6b61;font-weight:600;flex:none}
.codeb{background:#0e0e10;border-radius:12px;padding:10px 12px;margin:8px 0 2px;font-family:ui-monospace,SFMono-Regular,Menlo,DejaVu Sans Mono,monospace;font-size:12.5px;line-height:1.5;color:#d8d8de;overflow:hidden}
.editp{display:inline-flex;align-items:center;height:30px;padding:0 14px;border-radius:15px;background:rgba(255,255,255,.10);color:var(--tx2);font-size:14px;font-weight:600}
.prow{display:flex;align-items:center;gap:12px;min-height:52px;padding:0 16px;font-size:16px}
.prow+.prow{border-top:1px solid var(--line)}
.prow .icw{width:22px;color:var(--mu);display:flex;align-items:center;justify-content:center}
.prow .k{flex:1}
.prow .v{color:var(--mu);font-size:15px;display:flex;align-items:center;gap:4px}
.leadb{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:11px;background:rgba(215,181,111,.18);color:#e8c98a;font-size:11.5px;font-weight:700;vertical-align:2px;margin-left:6px}
.ck{width:22px;height:22px;border-radius:6px;border:1.6px solid rgba(255,255,255,.28);flex:none;background:transparent}
.ck.on{background:var(--acc);border-color:var(--acc);color:#1a0a00;display:flex;align-items:center;justify-content:center}
.nrow{display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 12px;border:1px solid var(--line);border-radius:18px;background:var(--s1);margin-bottom:8px}
.nrow .tx{flex:1;min-width:0}
.nrow .n{font-size:15.5px;font-weight:700;display:flex;align-items:center;flex-wrap:wrap}
.nrow .h{font-family:ui-monospace,SFMono-Regular,Menlo,DejaVu Sans Mono,monospace;font-weight:500;color:var(--mu);font-size:12.5px;margin-left:6px}
.nrow .r{font-size:13px;color:var(--mu);margin-top:1px}
.nrow .act{font-size:14px;color:var(--mu);white-space:nowrap}
.nrow .add{color:var(--tx2);font-weight:600}
.nrow .in{color:#30d158;font-weight:600}
.sugp{display:flex;flex-wrap:wrap;gap:8px}
.sugp span{height:40px;padding:0 14px 0 8px;border-radius:20px;background:var(--s1);border:1px solid var(--line);display:inline-flex;align-items:center;gap:8px;font-size:14.5px;font-weight:600}
.sugp span.on{background:rgba(255,255,255,.14)}
.pbtn{height:40px;padding:0 14px;border-radius:20px;background:var(--s1);border:1px solid var(--line);display:inline-flex;align-items:center;gap:6px;font-size:14.5px;font-weight:600}
.save{height:40px;padding:0 16px;border-radius:14px;background:rgba(255,255,255,.12);font-size:15px;font-weight:600;display:flex;align-items:center}
.foot2{display:flex;gap:10px;margin-top:18px}
.foot2 .ex,.foot2 .del{flex:1;height:48px;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15.5px;font-weight:600;background:var(--s1);border:1px solid var(--line)}
.foot2 .ex,.foot2 .del{white-space:nowrap;font-size:14.5px;padding:0 10px}
.foot2 .del{color:#ff6b61;border-color:rgba(255,107,97,.25);background:rgba(255,107,97,.08)}
.sticky{position:absolute;left:0;right:0;bottom:0;padding:12px 20px 36px;background:linear-gradient(180deg,rgba(11,11,12,0),#0b0b0c 28%);z-index:40}
.sticky .start{position:static;width:100%;margin:0}
.sticky .h{font-size:12.5px;color:var(--mu2);margin-top:8px;line-height:1.35;text-align:left}
"""

def page5(body, h=852, top=True):
    tf = '<div class="topfade"></div>' if top else ''
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{CSS2}{CSS3}{CSS4}{CSS5}body{{height:{h}px}}.screen{{height:{h}px}}</style></head>'
            f'<body><div class="screen">{tf}{statusbar()}{body}<div class="homeind"></div></div></body></html>')

B4.page4 = page5
page4 = page5

def cluster(names, box=56, face=34, ring=True):
    names = names[:4]
    gap = box - face
    coords = [(0,0),(gap,0),(0,gap),(gap,gap)][:len(names)]
    ringc = 'filter:drop-shadow(0 0 0 2px #000);' if ring else ''
    bits = []
    for (x,y),n in zip(coords, names):
        bits.append(f'<div style="position:absolute;left:{x}px;top:{y}px;{ringc}">{nb(n,face)}</div>')
    return f'<div class="cl" style="width:{box}px;height:{box}px">{"".join(bits)}</div>'

def mini_stack(specs, face=18):
    # specs: list of (shape,color,eyes)
    w = face + (len(specs)-1)*int(face*0.55)
    bits = []
    for i,sp in enumerate(specs):
        bits.append(f'<div style="position:absolute;left:{i*int(face*0.55)}px;top:0;filter:drop-shadow(0 0 0 2px #0b0b0c)">{blob(*sp, face)}</div>')
    return f'<div class="cl" style="width:{w}px;height:{face}px">{"".join(bits)}</div>'

def mch(name):
    return f'<span class="mch">{nb(name,16)}{HANDLES[name][0][1:]}</span>'

# ---------- Chats list (no hero; + opens Create) ----------
def chats_list():
    def row(n, prev, date='', unread=0, need=False, empty=False, crew=False, lock=False):
        face = cluster(CREW, 54, 36) if crew else nb(n, 52)
        dot = '<span class="ndot"></span>' if need else ''
        if need:
            right = '<span class="d" style="color:var(--amber);font-weight:600">Needs you</span>'
        elif unread:
            right = f'<span class="unr" style="align-self:flex-start;margin-top:12px">{unread}</span>'
        else:
            right = f'<span class="d">{date}</span>'
        locki = ic('lockc',12,2)+' ' if lock else ''
        pv = '<div class="p mu2">Start a conversation</div>' if empty else f'<div class="p">{locki}{prev}</div>'
        return f'<div class="arow"><div class="avw">{face}{dot}</div><div class="tx"><div class="n">{n}</div>{pv}</div>{right}</div>'
    rows = ''.join([
        row('steam-buy','I checked: only the Hades store tab is open…','3d'),
        row('Flight-booking','Cheapest Air India or IndiGo nonstops, one…','',need=True),
        row('Researcher','Done — I fetched PDFs for the core items I…','3d',unread=2),
        row('EnsembleWork','Stopped 4 plans. What was already done stays.','Nov 26',crew=True,lock=True),
        row('browse-amazon','Approvals are in. Capturing price screensh…','Nov 22'),
        row('SWE-1','','',empty=True), row('SWE-2','','',empty=True), row('Docs','','',empty=True),
        row('issue-maintainer','','',empty=True), row('TechLead','','',empty=True),
    ])
    body = f'''{toprow(av_btn, rb('plus',20))}
<div class="titlerow" style="top:110px"><h1>Chats</h1></div>
<div style="position:absolute;top:166px;left:20px;display:flex;gap:8px;z-index:20"><span class="tp on">All</span><span class="tp">Unread <span style="color:var(--mu2)">1</span></span><span class="tp">Groups</span></div>
<div class="content nlist" style="top:216px;bottom:172px">{rows}</div>
<div class="fade" style="height:90px;bottom:172px"></div>
<div class="searchcap">{ic('search',18,2)}Search chats</div>
{tabbar4('node')}'''
    return page5(body)

B4.chats_list = chats_list

def search():
    base = chats_list().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    hit = lambda n,t,s: f'<div class="hit">{nb(n,40)}<div class="tx"><div class="t">{n}<span>{t}</span></div><div class="s">{s}</div></div></div>'
    ov = f'''<div class="blur" style="background:rgba(0,0,0,.72)"></div>
<div class="glasscard" style="position:absolute;left:14px;right:14px;top:62px;z-index:90;padding:16px 16px 10px">
 <div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:18px;font-weight:700">Search</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
 <div style="display:flex;gap:10px;align-items:center;margin-top:14px"><div class="sinput">{ic('search',17,2)}papers<span style="margin-left:auto;color:var(--mu)">{ic('x2',15,2)}</span></div></div>
 <div class="seg3" style="margin-top:12px;width:max-content"><div class="on">All</div><div>People</div><div>Nodes</div></div>
 <div style="margin-top:8px">{hit('Researcher','Mon 30 Nov','…the <mark>papers</mark> related to the knowledge base usage for coding agents? — its a ML research…')}
 <div style="height:1px;background:var(--line)"></div>
 {hit('Researcher','Mon 30 Nov','Done — I fetched PDFs for the core items I listed… Each saved file link is below.')}
 <div style="height:1px;background:var(--line)"></div>
 {hit('browse-amazon','Nov 22','Approvals are in. Capturing price screenshots for the <mark>papers</mark>…')}</div>
</div>'''
    return page5(base+ov)

def pdf_actions():
    base = B4.node_chat_b().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    sh = f'''<div class="dim" style="background:rgba(0,0,0,.55)"></div>
<div class="asheet"><div class="grp">
<div class="hd"><span class="fi" style="width:42px;height:42px;border-radius:12px;background:#f0716b22;color:#f0716b;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800">PDF</span>
<div><div style="font-size:15px;font-weight:600">Lewis_et_al_2020_Retrieval-Aug…</div><div style="font-size:13px;color:#a1a1a8;margin-top:2px">PDF · 375 KB</div></div></div>
<div class="it">Quick Look{ic('eye',22,1.8)}</div>
<div class="it">Open in Files{ic('folder',22,1.8)}</div>
<div class="it">Save to Files{ic('download',22,1.8)}</div>
<div class="it">Share…{ic('share',22,1.8)}</div>
</div><div class="cancel">Cancel</div></div>'''
    return page5(base+sh)

# ---------- Create node: Node / Crew only, no Room ----------
def seg_create(which):
    n = 'on' if which=='node' else ''
    c = 'on' if which=='crew' else ''
    return (f'<div class="seg3" style="height:40px;width:max-content">'
            f'<div class="{n}" style="padding:0 16px">{ic("sparkles",15,1.9)}&nbsp;Node</div>'
            f'<div class="{c}" style="padding:0 16px">{ic("users",15,1.9)}&nbsp;Crew</div></div>')

def create_a():
    t=''.join(f'<div>{blob(s,c,e,30)}{n}</div>' for n,s,c,e in TEMPL)
    body = f'''<div class="dim"></div><div class="sheet" style="top:64px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 14px"><div style="font-size:26px;font-weight:700;letter-spacing:-.02em">Create</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
{seg_create('node')}
<div style="font-size:14.5px;color:var(--mu);line-height:1.45;margin-top:14px">A node is a teammate with a role and instructions. Start from scratch or from a template; you can change everything later. Every node gets its own direct chat.</div>
<div class="tmpl"><div class="on" style="grid-column:span 1"><span class="pl">{ic('plus',16,2)}</span>Start from scratch</div>{t}</div>
</div>'''
    return page5(body)

# ---------- Node profile (pattern aligned with Crew; fields still inferred) ----------
def node_profile():
    rows = ''.join([
        f'<div class="prow"><span class="icw">{ic("clock",20,1.8)}</span><span class="k">Routines</span><span class="v">2{ic("chev-r",14,2.2)}</span></div>',
        f'<div class="prow"><span class="icw">{ic("folder",20,1.8)}</span><span class="k">Library</span><span class="v">{ic("chev-r",14,2.2)}</span></div>',
        f'<div class="prow"><span class="icw">{ic("doc" if "doc" in ICONS else "files",20,1.8)}</span><span class="k">Instructions</span><span class="v">Investigates…{ic("chev-r",14,2.2)}</span></div>',
        f'<div class="prow"><span class="icw">{ic("sparkle",20,1.8)}</span><span class="k">Model</span><span class="v">GPT-5 mini{ic("chev-r",14,2.2)}</span></div>',
    ])
    body = f'''{toprow(back(), rb('more',20), '<span class="tag">Inferred layout</span>')}
<div class="content" style="top:112px;padding-bottom:40px">
 <div style="text-align:center;margin-top:8px">
  <div style="display:flex;justify-content:center">{nb('Researcher',104)}</div>
  <div style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:14px">Researcher</div>
  <div style="font-size:14px;color:var(--mu);margin-top:3px">@researcher · researcher</div>
  <div style="margin-top:14px"><span class="editp">Edit</span></div>
 </div>
 <div class="sblock" style="margin-top:28px">{rows}</div>
</div>'''
    return page5(body)

# ---------- Crew chat ----------
def crew_head():
    cap = (f'<div class="cap2" style="max-width:230px;padding-right:14px">{cluster(CREW,40,24)}'
           f'<div style="min-width:0"><div class="a">EnsembleWork</div>'
           f'<div class="b">5 nodes · TechLead leads</div></div></div>')
    right = f'<div style="display:flex;gap:8px">{rb("tasks",18)}{rb("more",20)}</div>'
    return toprow(back(), right, cap)

def crew_chat():
    ul = ('<ul style="margin:4px 0 8px">'
          f'<li><b>Issues:</b> done. {mch("issue-maintainer")} opened <u>#334</u> and <u>#335</u>.</li>'
          '<li><b>SWE-2 (#322):</b> Copilot session running on Akash’s-HomeServer. No PR yet.</li>'
          '<li><b>SWE-1 (#334):</b> retry starts when this turn ends.</li>'
          f'<li><b>My reviews and</b> {mch("Docs")}: waiting on the two builds.</li>'
          '</ul>')
    body = crew_head() + f'''
<div class="cbody" style="bottom:100px;justify-content:flex-start;padding-top:4px">
<div class="dpill">Thursday 26 November</div>
<div class="nname" style="margin-top:4px">TechLead <span>2:30 PM</span></div>
<div class="nbub">
<div class="apill"><div class="tick">{ic('check',13,3)}</div>
<div class="tx">Allowed {mch('TechLead')} to use <b>list_issues</b> from io.github.github/github-mcp-server · Once</div>
<div class="end">{ic('lockc',14,2)}{ic('chev-d',14,2.2)}</div></div>
{ul}
<p style="margin-bottom:0">Should I stop the old SWE-1 job still queued on #334?</p>
</div>
<div style="display:flex;align-items:center;gap:10px;margin-top:10px">{nb('TechLead',32)}
 <div class="tools">{ic('wrench',14,1.8)}<b>Used 5 tools</b><span class="ls">· List agent options, List activity, Plan revi…</span><span class="fail">· 1 failed</span>{ic('chev-d',14,2.2)}</div>
</div>
<div class="ubub" style="margin-top:10px;padding:10px 16px">Stop everything</div>
<div class="tm">2:44 PM</div>
<div class="sys">Stopped 4 plans. What was already done stays.</div>
</div>
<div class="fade" style="height:90px"></div>
{cmp4('Message your crew', dim=True)}'''
    return page5(body)


# ---------- Crew profile + members ----------
def crew_profile():
    rows = ''.join([
        f'<div class="prow"><span class="icw">{ic("clock",20,1.8)}</span><span class="k">Routines</span><span class="v">0 on{ic("chev-r",14,2.2)}</span></div>',
        f'<div class="prow"><span class="icw">{ic("folder",20,1.8)}</span><span class="k">Library</span><span class="v">{ic("chev-r",14,2.2)}</span></div>',
        f'<div class="prow"><span class="icw">{ic("users",20,1.8)}</span><span class="k">Members</span><span class="v">5{ic("chev-r",14,2.2)}</span></div>',
    ])
    body = f'''{toprow(back(), rb('more',20))}
<div class="content" style="top:112px">
 <div style="text-align:center;margin-top:20px">
  <div style="display:flex;justify-content:center">{cluster(CREW,120,68)}</div>
  <div style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:18px">EnsembleWork</div>
  <div style="font-size:14px;color:var(--mu);margin-top:4px">5 nodes · TechLead leads</div>
  <div style="margin-top:14px"><span class="editp">Edit</span></div>
 </div>
 <div class="sblock" style="margin-top:32px">{rows}</div>
</div>'''
    return page5(body)

def crew_edit():
    # Confirmed fields: Name + Save, Group answers
    base = crew_profile().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    sheet = f'''<div class="dim"></div>
<div class="sheet" style="top:280px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0 14px"><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">Edit crew</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div class="fi4" style="margin-top:0"><div class="lbl">Name</div>
 <div style="display:flex;gap:10px;align-items:center"><div class="in" style="flex:1;color:var(--tx)">EnsembleWork</div><div class="save">Save</div></div>
</div>
<div class="fi4"><div class="lbl">Group answers</div>
 <div class="seg3" style="height:40px;width:max-content"><div class="on">Coordinated</div><div>Independent</div></div>
 <div class="h">When a message names several nodes.</div>
</div>
</div>'''
    return page5(base+sheet)

def _member_row(n, in_crew=True, lead=False, menu=False):
    h, role = HANDLES[n]
    badge = f'<span class="leadb">{ic("crown",12,2.2)}Lead</span>' if lead else ''
    more = f'<span style="color:var(--mu);padding:4px">{ic("more",18,2)}</span>' if in_crew else ''
    if not in_crew:
        right = '<span class="act add">+ Add</span>'
    elif lead:
        right = more
    else:
        right = more
    return f'<div class="nrow">{nb(n,40)}<div class="tx"><div class="n">{n}{badge}</div><div class="r">{h} · {role}</div></div>{right}</div>'

def _your_row(n, in_crew):
    h,_ = HANDLES[n]
    right = '<span class="act in">✓ In the crew</span>' if in_crew else '<span class="act add">+ Add</span>'
    return f'<div class="nrow" style="min-height:54px;padding:6px 12px">{nb(n,36)}<div class="tx"><div class="n">{n}<span class="h">{h}</span></div></div>{right}</div>'

def crew_members(h=852, menu=False, scroll=False):
    crew_rows = _member_row('TechLead', lead=True) + ''.join(_member_row(n) for n in CREW[1:])
    your = ''.join(_your_row(n, n in CREW) for n in YOUR_NODES)
    inner = f'''
<div class="fi4" style="margin-top:0"><div class="lbl">Name</div>
 <div style="display:flex;gap:10px;align-items:center"><div class="in" style="flex:1;color:var(--tx)">EnsembleWork</div><div class="save">Save</div></div>
</div>
<div class="fi4"><div class="lbl">Group answers</div>
 <div class="seg3" style="height:40px;width:max-content"><div class="on">Coordinated</div><div>Independent</div></div>
 <div class="h">When a message names several nodes.</div>
</div>
<div style="font-size:16px;font-weight:700;margin:20px 0 6px">Nodes in this crew (5)</div>
<div style="font-size:13.5px;color:var(--mu);line-height:1.4;margin-bottom:12px">The lead takes every message nobody is @mentioned in, plans, and hands out work.</div>
{crew_rows}
<div style="font-size:16px;font-weight:700;margin:18px 0 6px">Your nodes</div>
<div style="font-size:13.5px;color:var(--mu);line-height:1.4;margin-bottom:12px">A crew holds up to 24 nodes. Make a new node from New.</div>
{your}
<div class="foot2"><div class="ex">{ic('download',18,1.8)}Export as Markdown</div><div class="del">{ic('trash',18,1.8)}Delete crew</div></div>
'''
    body = f'''{toprow(back(), rb('x',16), '<div style="font-size:17px;font-weight:700">Members</div>')}
<div class="content" style="top:112px;padding-bottom:40px">{inner}</div>'''
    return page5(body, h)

def member_actions():
    raised = _member_row('SWE-1')
    body = f'''{toprow(back(), rb('x',16), '<div style="font-size:17px;font-weight:700">Members</div>')}
<div class="content" style="top:112px">
<div style="font-size:16px;font-weight:700;margin:0 0 6px">Nodes in this crew (5)</div>
<div style="font-size:13.5px;color:var(--mu);line-height:1.4;margin-bottom:12px">The lead takes every message nobody is @mentioned in, plans, and hands out work.</div>
{_member_row('TechLead', lead=True)}{_member_row('SWE-1')}{_member_row('SWE-2')}{_member_row('Docs')}{_member_row('issue-maintainer')}
</div>
<div class="blur"></div>
<div style="position:absolute;z-index:95;left:20px;right:20px;top:268px">{raised}</div>
<div class="menu4" style="right:20px;top:344px;width:220px">
 <div class="it" style="justify-content:flex-start;gap:12px">{ic('crown',18,1.8)}Make lead</div>
 <div class="it del" style="justify-content:flex-start;gap:12px">{ic('userx',18,1.8)}Remove</div>
</div>'''
    return page5(body)


# ---------- Create crew ----------
SW_SPECS = [('compass','sand','dot'),('square','blue','sleepy'),('hex','coral','dot'),('leaf','sage','sleepy')]
RD_SPECS = [('spark','lavender','dot'),('leaf','lavender','dot'),('orb','gold','dot')]

def create_crew(h=852, view='top', menu=False):
    nodes = ''
    for n in YOUR_NODES:
        hnd, role = HANDLES[n]
        nodes += (f'<div class="nrow"><div class="ck"></div>{nb(n,40)}'
                  f'<div class="tx"><div class="n">{n}<span class="h">{hnd}</span></div>'
                  f'<div class="r">{role}</div></div></div>')
    form = f'''
{seg_create('crew')}
<div style="font-size:14.5px;color:var(--mu);line-height:1.45;margin-top:14px">A crew is you and nodes you pick: one lead plans and hands out the work. Start from a suggestion or from scratch, rename anything, and bring nodes you already have.</div>
<div class="fi4"><div class="lbl">Crew name</div><div class="in">Software team</div></div>
<div class="fi4"><div class="lbl">Start from a suggestion</div>
 <div class="sugp"><span>{mini_stack(SW_SPECS,18)}Software team</span>
 <span>{mini_stack(RD_SPECS,18)}Research desk</span>
 <span class="on">Start empty</span></div>
</div>
<div class="fi4"><div style="display:flex;justify-content:space-between;align-items:baseline"><div class="lbl" style="margin:0">New nodes</div><div class="h" style="margin:0">Each gets its own direct chat too.</div></div>
 <div style="font-size:14px;color:var(--mu);margin:8px 0 10px;line-height:1.4">None. Add one, pick a suggestion, or bring only nodes you already have.</div>
 <div style="display:flex;flex-wrap:wrap;gap:8px"><span class="pbtn">{ic('plus',15,2)}Add a node</span><span class="pbtn">Add from a template…{ic('chev-d',14,2.2)}</span></div>
</div>
<div class="fi4"><div class="lbl">Your nodes</div>{nodes}</div>
'''
    sticky = f'''<div class="sticky"><div class="start" style="position:static">Create crew</div>
<div class="h">A crew holds up to 24 nodes; an account has up to 24 nodes (15 more).</div></div>'''
    # view=top: natural sheet from the top, sticky button. view=full: taller page showing all.
    if view=='full':
        sheet_top = 48
        pad_bot = 130
        body = f'''<div class="dim"></div><div class="sheet" style="top:{sheet_top}px;padding:0 20px {pad_bot}px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 14px"><div style="font-size:26px;font-weight:700;letter-spacing:-.02em">Create</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
{form}{sticky}</div>'''
        html = page5(body, h)
    else:
        # 852 sheet. For 'bottom' we offset content so Your nodes + footer are in view.
        shift = 'margin-top:-520px;' if view=='bottom' else ''
        body = f'''<div class="dim"></div><div class="sheet" style="top:64px;padding:0 20px 130px;background:#0b0b0c;overflow:hidden"><div class="grab"></div>
<div style="{shift}">
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 14px"><div style="font-size:26px;font-weight:700;letter-spacing:-.02em">Create</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
{form}</div>{sticky}</div>'''
        html = page5(body, h)
    if not menu:
        return html
    base = html.split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    items = ''.join(f'<div class="it" style="height:52px;display:flex;align-items:center;gap:12px;padding:0 16px;font-size:16px;font-weight:600;border-top:1px solid rgba(255,255,255,.08)">{blob(s,c,e,28)}{n}</div>' for n,s,c,e in TEMPL)
    menu_html = f'''<div class="blur" style="background:rgba(0,0,0,.45)"></div>
<div class="sheet" style="top:200px;padding:0 0 56px;background:#141416;z-index:96"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:8px 20px 10px"><div style="font-size:18px;font-weight:700">Add from a template</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
{items}
</div>'''
    return page5(base+menu_html, h)

# ---------- Screens list ----------
SCREENS = [
    ('node','v5-node-n1-chats','Chats (Node root)', chats_list, 852, 'List is the root. + opens Create. Tapping a row opens that chat.'),
    ('node','v5-node-n2-search','Search', search, 852, 'Search every conversation, All / People / Nodes.'),
    ('node','v5-node-n3a-chat-researcher','Node chat', B4.node_chat_a, 852, 'Date pill, pink user bubble, link chips, scroll-down.'),
    ('node','v5-node-n3b-chat-files','Chat · files + tools', B4.node_chat_b, 852, 'PDF file chips, collapsed “Used 16 tools”.'),
    ('node','v5-node-n3c-chat-tools-expanded','Chat · tools expanded', B4.node_chat_tools, 852, 'Expanded tool rows.'),
    ('node','v5-node-n3d-menu-node-message','Long-press (node message)', lambda: B4.menu_screen(False), 852, 'React, Reply, Copy, Pin, Trace.'),
    ('node','v5-node-n3e-menu-own-message','Long-press (own message)', lambda: B4.menu_screen(True), 852, 'Adds Delete, own messages only.'),
    ('node','v5-node-n3f-reply','Reply with quote', B4.reply_state, 852, 'Quoted-reply chip above the composer.'),
    ('node','v5-node-n3g-native-actions','PDF · native actions', pdf_actions, 852, 'No in-app opener. Quick Look, Files, Save, Share.'),
    ('node','v5-node-n4-empty-chat','New node chat', B4.empty_chat, 852, '“Say hi to TechLead” + four suggestions.'),
    ('node','v5-node-n6a-create-templates','Create · Node templates', create_a, 852, 'Node / Crew only. No Room.'),
    ('node','v5-node-n6b-create-appearance','Create · name & look', B4.create_b, 852, 'Name, handle, role, appearance picker.'),
    ('node','v5-node-n6c-create-instructions','Create · instructions', B4.create_c, 852, 'Instructions, chat model, Create node.'),
    ('node','v5-node-n7-node-profile','Node profile (inferred)', node_profile, 852, 'Aligned with Crew profile. Fields still inferred.'),
    ('node','v5-node-n8-crew-chat','Crew chat', crew_chat, 852, 'EnsembleWork. Mentions, approval, tools, stop.'),
    ('node','v5-node-n9a-crew-profile','Crew profile', crew_profile, 852, 'Cluster, Edit, Routines / Library / Members.'),
    ('node','v5-node-n9b-crew-edit','Crew · edit', crew_edit, 852, 'Name, Save, Group answers. Confirmed fields.'),
    ('node','v5-node-n9c-crew-members','Crew members', lambda: crew_members(852), 852, 'Name, group answers, members, your nodes.'),
    ('node','v5-node-n9d-crew-members-full','Crew members, full', lambda: crew_members(1500), 1500, 'Full scroll including Export and Delete.'),
    ('node','v5-node-n9e-member-actions','Member actions', member_actions, 852, 'Make lead / Remove via ••• menu.'),
    ('node','v5-node-n10a-create-crew','Create crew', lambda: create_crew(852,'top'), 852, 'Crew tab, suggestions, new nodes, sticky Create.'),
    ('node','v5-node-n10b-create-crew-nodes','Create crew · your nodes', lambda: create_crew(852,'bottom'), 852, 'Your nodes list and Create crew footer.'),
    ('node','v5-node-n10c-create-crew-full','Create crew, full', lambda: create_crew(1600,'full'), 1600, 'Full form.'),
    ('node','v5-node-n10d-create-crew-templates','Create crew · templates', lambda: create_crew(852,'top',menu=True), 852, 'Add from a template… with the 10 roles.'),
    ('tabs','v5-agents-home-node-live','Agents home', B4.agents_home_v4, 852, 'Node tab live in the bar.'),
    ('tabs','v5-today-node-live','Today', B4.today_v4, 852, 'Same tab bar on Today.'),
]

if __name__ == '__main__':
    os.makedirs(f'{ROOT}/html', exist_ok=True)
    for g,n,t,fn,h,d in SCREENS:
        open(f'{ROOT}/html/{n}.html','w').write(fn())
    print('built', len(SCREENS))
