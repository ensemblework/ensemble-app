import os, sys, itertools
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_v3 as B3
import build_v2 as B2
from build_v3 import ICONS, ic, CSS, CSS2, CSS3, statusbar, ROOT, toprow, rb, back, av_btn, av
ICONS.update({
 'wrench':'<path d="M14.5 6.5a4 4 0 004.9 4.9l-9.4 9.4a2.1 2.1 0 01-3-3l9.4-9.4a4 4 0 01-1.9-1.9z"/>',
 'globe':'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
 'arrow-down':'<path d="M12 5v14M6 13l6 6 6-6"/>',
 'reply':'<path d="M9.5 7L4.5 12l5 5M5 12h8a6 6 0 016 6"/>',
 'copy':'<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A2 2 0 0013.5 4H6A2 2 0 004 6v7.5A2 2 0 006 15.5h2.5"/>',
 'smile':'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4 4 0 007 0M9 9.5h.01M15 9.5h.01" stroke-width="2.4"/>',
 'trace':'<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
 'trash':'<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12h8.4L17 7M10 11v5M14 11v5"/>',
 'lockc':'<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
 'users':'<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0111 0M16 6a3 3 0 010 5.5M18 19a5.5 5.5 0 00-2.5-4.6"/>',
 'hash':'<path d="M9 4L7 20M17 4l-2 18M4 9h17M3 15h17"/>',
 'sparkles':'<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
 'pause2':'<rect x="7" y="5.5" width="3.5" height="13" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="3.5" height="13" rx="1.2" fill="currentColor" stroke="none"/>',
 'x2':'<path d="M6 6l12 12M18 6L6 18"/>',
})
# ------------- placeholder blob characters (Akash is redesigning these) -------------
COLS = {'gold':'#D7B56F','blue':'#7FB3D5','coral':'#E07A5F','sage':'#81B29A','lavender':'#B39DDB','sand':'#F2CC8F','teal':'#5FB4A2','pink':'#E8A3B5'}
def _mix(h, t, a):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16) for i in (0,2,4)]
    T = 255 if t=='w' else 0
    return '#%02x%02x%02x'%tuple(round(c+(T-c)*a) for c in (r,g,b))
_ctr = itertools.count()
SH = {
 'orb':('c',(50,48,38),46),'square':('p','M12 12h76a0 0 0 010 0v72H12z',44),'spark':('p','M50 4l11 24 25-6-14 22 20 18-26 3 2 26-18-18-18 18 2-26-26-3 20-18-14-22 25 6z',50),
 'hex':('p','M50 6l36 20v44L50 90 14 70V26z',48),'leaf':('e',(50,48,30,40),46),'compass':('p','M50 3l13 31 31 13-31 13-13 31-13-31L6 47l31-13z',48),
 'pebble':('e',(50,58,44,27),57),'bloom':('b',None,52),'gumdrop':('p','M50 10C72 10 86 50 86 70C86 84 70 88 50 88C30 88 14 84 14 70C14 50 28 10 50 10Z',58),
}
def blob(shape='orb', color='coral', eyes='dot', size=52, tiny=False):
    base = COLS[color]; i = next(_ctr); gid=f'g{i}'
    kind,geo,ey = SH[shape]
    lt,dk,ed = _mix(base,'w',.38),_mix(base,'b',.30),_mix(base,'b',.5)
    fill=f'url(#{gid})'; st=f'stroke="{ed}" stroke-width="2.2" stroke-linejoin="round"'
    if shape=='square': g=f'<rect x="12" y="12" width="76" height="74" rx="22" fill="{fill}" {st}/>'
    elif kind=='c': g=f'<circle cx="{geo[0]}" cy="{geo[1]}" r="{geo[2]}" fill="{fill}" {st}/>'
    elif kind=='e': g=f'<ellipse cx="{geo[0]}" cy="{geo[1]}" rx="{geo[2]}" ry="{geo[3]}" fill="{fill}" {st}/>'
    elif kind=='b':
        g=''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"/>' for x,y,r in [(28,56,20),(50,38,24),(73,54,20),(50,64,24),(38,44,18)])
        g=f'<g {st}>{g}</g>' ; g+= ''.join(f'<circle cx="{x}" cy="{y}" r="{r-1}" fill="{fill}"/>' for x,y,r in [(28,56,20),(50,38,24),(73,54,20),(50,64,24),(38,44,18)])
    else: g=f'<path d="{geo}" fill="{fill}" {st}/>'
    hi = '' if shape in ('spark','compass','hex') else f'<ellipse cx="38" cy="30" rx="12" ry="6" fill="#fff" opacity=".22" transform="rotate(-25 38 30)"/>'
    d='rgba(40,22,22,.88)'
    if eyes=='dot': e=f'<ellipse cx="42" cy="{ey}" rx="3.4" ry="4.4" fill="{d}"/><ellipse cx="58" cy="{ey}" rx="3.4" ry="4.4" fill="{d}"/>'
    elif eyes=='happy': e=''.join(f'<path d="M{x-4.5} {ey+2}Q{x} {ey-5} {x+4.5} {ey+2}" fill="none" stroke="{d}" stroke-width="2.6" stroke-linecap="round"/>' for x in (42,58))
    else: e=''.join(f'<path d="M{x-4.5} {ey}H{x+4.5}" stroke="{d}" stroke-width="2.8" stroke-linecap="round"/>' for x in (42,58))
    return (f'<svg class="bl" width="{size}" height="{size}" viewBox="0 0 100 100" style="flex:none"><defs><linearGradient id="{gid}" x1=".15" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">'
            f'<stop offset="0" stop-color="{lt}"/><stop offset=".55" stop-color="{base}"/><stop offset="1" stop-color="{dk}"/></linearGradient></defs>{g}{hi}{e}</svg>')
def crew_av(size=52):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 100 100" style="flex:none"><g stroke="#8a8a92" stroke-width="2" opacity=".7"><path d="M50 50L20 22M50 50L80 26M50 50L26 80M50 50L78 76M20 22L80 26"/></g>'
            f'<path d="M50 30l7 15 16-3-9 14 12 12-16 2 1 16-11-11-11 11 1-16-16-2 12-12-9-14 16 3z" transform="scale(.7) translate(21 8)" fill="#E07A5F" stroke="#8a4636" stroke-width="2"/>'
            f'<path d="M20 12l8 5v9l-8 5-8-5v-9z" fill="#5FB4A2"/><circle cx="82" cy="26" r="8" fill="#D7B56F"/><circle cx="26" cy="82" r="8" fill="#81B29A"/><path d="M78 66l9 10-9 10-9-10z" fill="#F2CC8F"/></svg>')
NODE = {
 'steam-buy':('spark','coral','dot','steam buyer'),'Flight-booking':('pebble','lavender','sleepy','flight-booking helper'),
 'Researcher':('bloom','pink','dot','researcher'),'browse-amazon':('spark','coral','dot','marketplace'),
 'SWE-1':('hex','sage','dot','swe-1'),'SWE-2':('leaf','lavender','sleepy','swe-2'),'Docs':('compass','sand','dot','docs'),
 'issue-maintainer':('hex','gold','dot','maintainer'),'TechLead':('spark','coral','dot','techlead'),
}
def nb(name,size=52):
    s,c,e,_ = NODE[name]; return blob(s,c,e,size)

CSS4 = """
.cap2{height:48px;padding:0 18px 0 8px;border-radius:24px;background:var(--glass);border:1px solid var(--gline);backdrop-filter:blur(24px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 8px 22px rgba(0,0,0,.5);display:flex;align-items:center;gap:10px;max-width:250px}
.cap2 .a{font-size:15.5px;font-weight:700;line-height:1.15;white-space:nowrap}
.cap2 .b{font-size:11.5px;color:var(--mu);margin-top:1px;white-space:nowrap}
.cbody{position:absolute;top:104px;bottom:124px;left:0;right:0;padding:0 16px;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden}
.dpill{align-self:center;height:28px;padding:0 14px;border-radius:14px;background:var(--glass);border:1px solid var(--gline);font-size:12.5px;color:var(--tx2);display:flex;align-items:center;margin:6px 0 12px;backdrop-filter:blur(20px)}
.ubub{align-self:flex-end;max-width:84%;background:rgba(232,163,181,.2);color:#fbe4ea;border-radius:22px;border-bottom-right-radius:8px;padding:12px 16px;font-size:16px;line-height:1.42}
.tm{font-size:11.5px;color:var(--mu2);align-self:flex-end;margin:5px 6px 0 0}
.nname{font-size:13px;font-weight:700;color:#f0b7c6;margin:16px 0 6px 4px}
.nname span{font-weight:500;color:var(--mu2);margin-left:6px;font-size:11.5px}
.nbub{background:#1b1b1e;border-radius:22px;border-bottom-left-radius:8px;padding:14px 16px;font-size:15.5px;line-height:1.5;color:var(--tx);width:100%}
.nbub p{margin-bottom:10px}.nbub p:last-child{margin-bottom:0}
.nbub ul{list-style:none;margin:2px 0 10px}.nbub li{padding-left:18px;position:relative;margin-bottom:8px}
.nbub li:before{content:"";position:absolute;left:4px;top:10px;width:5px;height:5px;border-radius:50%;background:var(--mu)}
.nbub h4{font-size:15.5px;font-weight:600;margin:12px 0 6px}
.lchip{display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.09);border-radius:9px;padding:1px 8px 1px 6px;font-size:13.5px;color:var(--tx);vertical-align:1px}
.lchip .ic{color:var(--mu)}
.tools{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--mu);min-width:0}
.tools b{color:var(--tx2);font-weight:600}
.tools .ls{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.trow{display:flex;align-items:center;gap:8px;background:#161618;border-radius:12px;padding:7px 11px;font-size:12px;color:var(--mu);margin-bottom:5px;white-space:nowrap;overflow:hidden;width:100%}
.trow b{color:var(--tx2);font-weight:600}
.trow .ic{color:var(--mu)}
.dn{position:absolute;left:50%;bottom:130px;transform:translateX(-50%);width:38px;height:38px;border-radius:50%;background:rgba(40,40,44,.85);border:1px solid var(--gline);backdrop-filter:blur(20px);display:flex;align-items:center;justify-content:center;z-index:32;box-shadow:0 8px 20px rgba(0,0,0,.5)}
.pchip{display:flex;align-items:center;gap:11px;background:#1b1b1e;border-radius:18px;padding:8px 14px 8px 8px;margin-bottom:8px}
.pchip .fi{width:40px;height:40px;border-radius:12px;background:rgba(240,113,107,.16);color:#f0716b;font-size:9.5px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
.pchip .fn{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pchip .fm{font-size:12px;color:var(--mu);margin-top:2px}
.pchip .tx{min-width:0}
.unr{min-width:21px;height:21px;border-radius:11px;background:var(--acc);color:#1a0a00;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 6px}
.nlist .arow{height:72px}
.nlist .arow .p{color:#8e8e96}
.nlist .arow .p.mu2{color:var(--mu2)}
.ndot{position:absolute;right:-1px;top:-1px;width:13px;height:13px;border-radius:50%;background:var(--amber);border:3px solid #000;box-sizing:content-box}
.avw{position:relative;flex:none;display:flex}
.searchcap{position:absolute;left:14px;right:14px;bottom:104px;height:52px;border-radius:26px;background:rgba(32,32,35,.78);border:1px solid var(--gline);backdrop-filter:blur(30px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 10px 34px rgba(0,0,0,.6);display:flex;align-items:center;gap:10px;padding:0 18px;color:var(--mu);font-size:16px;z-index:30}
.glasscard{background:rgba(30,30,33,.92);border:1px solid var(--gline);border-radius:26px;box-shadow:0 20px 50px rgba(0,0,0,.6);backdrop-filter:blur(30px)}
.sinput{height:46px;border-radius:23px;background:rgba(255,255,255,.07);border:1px solid var(--line);display:flex;align-items:center;gap:9px;padding:0 14px;font-size:16px;flex:1;color:var(--tx)}
.seg3{display:flex;background:rgba(255,255,255,.07);border-radius:14px;padding:3px;height:36px}
.seg3 div{padding:0 13px;border-radius:11px;display:flex;align-items:center;font-size:13.5px;font-weight:500;color:var(--mu)}
.seg3 div.on{background:rgba(255,255,255,.17);color:var(--tx)}
.hit{padding:12px 4px;display:flex;gap:12px}
.hit .tx{min-width:0;flex:1}
.hit .t{font-size:15px;font-weight:700;display:flex;justify-content:space-between}
.hit .t span{font-weight:500;color:var(--mu2);font-size:12.5px}
.hit .s{font-size:14px;color:var(--mu);margin-top:3px;line-height:1.4}
.hit mark{background:rgba(255,122,61,.28);color:#ffd2bd;border-radius:4px;padding:0 2px}
.hero{position:absolute;left:0;right:0;top:130px;text-align:center;padding:0 24px}
.hero h2{font-size:29px;font-weight:700;letter-spacing:-.03em;margin-top:18px}
.hero p{font-size:15.5px;color:var(--mu);margin-top:8px}
.inbox{margin:26px 0 0;border-radius:28px;background:#121214;border:1px solid var(--line);height:142px;padding:18px 18px;text-align:left;position:relative;font-size:17px;color:var(--mu2)}
.inbox .row2{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:10px}
.nchip{height:38px;padding:0 12px 0 8px;border-radius:19px;background:rgba(255,255,255,.07);display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:var(--tx)}
.nchip .ic{color:var(--mu)}
.sugs{display:flex;flex-wrap:wrap;gap:9px;justify-content:center;margin-top:20px}
.sugs span{height:38px;padding:0 16px;border-radius:19px;background:var(--s1);border:1px solid var(--line);font-size:14.5px;color:var(--tx2);display:flex;align-items:center;white-space:nowrap}
.sugs.col{flex-direction:column;align-items:center}.sugs.col span{height:auto;min-height:38px;padding:9px 18px;white-space:normal;text-align:center;max-width:320px;line-height:1.3;border-radius:20px}
.pick{display:flex;align-items:center;gap:14px;height:62px}
.pick .tx{flex:1;min-width:0}.pick .n{font-size:16.5px;font-weight:700}.pick .r{font-size:13px;color:var(--mu);margin-top:1px}
.tmpl{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
.tmpl div{height:56px;border-radius:18px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:12px;padding:0 14px;font-size:15px;font-weight:600}
.tmpl div.on{background:rgba(255,255,255,.12)}
.tmpl .pl{width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;flex:none}
.fi4{margin-top:16px}
.fi4 .lbl{font-size:14px;font-weight:600;margin:0 2px 8px}
.fi4 .in{height:48px;border-radius:16px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;padding:0 16px;font-size:16px;color:var(--mu2)}
.fi4 .h{font-size:12.5px;color:var(--mu2);margin:6px 4px 0}
.shp{display:flex;flex-wrap:wrap;gap:6px}
.shp div{width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center}
.shp div.on{background:rgba(255,255,255,.14)}
.cols{display:flex;gap:9px}
.cols i{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:1.5px solid rgba(255,255,255,.25);color:#0a0a0a}
.cols i.on{box-shadow:0 0 0 3px #000,0 0 0 4.5px rgba(255,255,255,.85)}
.menu4{position:absolute;z-index:95;width:236px;border-radius:22px;background:rgba(40,40,44,.96);backdrop-filter:blur(30px);box-shadow:0 24px 60px rgba(0,0,0,.7);overflow:hidden}
.menu4 .it{height:48px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;font-size:16px}
.menu4 .it+.it{border-top:1px solid rgba(255,255,255,.08)}
.menu4 .it .ic{color:var(--tx2)}
.menu4 .it.del{color:#ff6b61}.menu4 .it.del .ic{color:#ff6b61}
.react{position:absolute;z-index:95;height:48px;border-radius:24px;background:rgba(40,40,44,.96);backdrop-filter:blur(30px);box-shadow:0 18px 50px rgba(0,0,0,.65);display:flex;align-items:center;gap:6px;padding:0 12px;font-size:21px;font-family:"Noto Color Emoji","Apple Color Emoji",sans-serif}
.blur{position:absolute;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(14px);z-index:80}
.quote{position:absolute;left:18px;right:18px;bottom:96px;height:52px;border-radius:20px 20px 8px 8px;background:rgba(40,40,44,.9);border:1px solid var(--gline);display:flex;align-items:center;gap:10px;padding:0 12px 0 14px;z-index:29;backdrop-filter:blur(20px)}
.quote .q1{font-size:12px;color:var(--mu);font-weight:600}.quote .q2{font-size:13.5px;color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.pdf{background:#f3f3f1;border-radius:6px;margin:0 auto;width:316px;height:520px;padding:26px 24px;color:#222;box-shadow:0 12px 40px rgba(0,0,0,.6)}
.pdf .tt{font-family:Georgia,"DejaVu Serif",serif;font-size:17px;font-weight:700;text-align:center;line-height:1.25}
.pdf .au{font-size:9px;text-align:center;color:#555;margin:8px 0 14px}
.pdf i{display:block;height:5px;border-radius:3px;background:#c9c9c6;margin-bottom:7px}
.pdf .cl{display:flex;gap:14px}.pdf .cl div{flex:1}
.pdf .ab{font-family:Georgia,serif;font-size:9px;font-weight:700;text-align:center;margin:8px 0 6px;color:#333}
.tag{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:11px;background:rgba(245,165,36,.14);color:var(--amber);font-size:11.5px;font-weight:600}
.sblock{background:var(--s1);border:1px solid var(--line);border-radius:22px;margin-top:12px;overflow:hidden}
.sr{display:flex;align-items:center;gap:12px;min-height:50px;padding:6px 16px;font-size:15.5px}
.sr+.sr{border-top:1px solid var(--line)}
.sr .k{flex:1;color:var(--tx)}.sr .v{color:var(--mu);font-size:14px;display:flex;align-items:center;gap:6px;text-align:right}
.sr .ic{color:var(--mu2)}
"""

def page4(body, h=852, top=True):
    tf = '<div class="topfade"></div>' if top else ''
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{CSS2}{CSS3}{CSS4}body{{height:{h}px}}.screen{{height:{h}px}}</style></head>'
            f'<body><div class="screen">{tf}{statusbar()}{body}<div class="homeind"></div></div></body></html>')

def tabbar4(active):
    tabs=[('today','Today','sun'),('agents','Agents','agents'),('node','Node',None),('pages','Pages','pages'),('more','More','grid')]
    out=''
    for k,l,i in tabs:
        if k=='agents': b='<span class="badge">3</span>'
        elif k=='node': b='<span class="ndot" style="top:2px;right:calc(50% - 20px);width:8px;height:8px;border-width:2px;border-color:#1c1c1f"></span>'
        else: b=''
        icon = blob('spark','coral','dot',27) if k=='node' else ic(i,24,1.7)
        out+=f'<div class="tab {"on" if k==active else ""}">{icon}{b}<span>{l}</span></div>'
    return f'<div class="tabbar">{out}</div>'
B3.tabbar3 = tabbar4

def cmp4(ph, send='arrow', low=True, dim=False, extra=''):
    sb = f'<div class="b send" style="{"opacity:.55" if dim else ""}">{ic("arrow-up" if send=="arrow" else "wave",19,2.4)}</div>'
    return f'<div class="composer {"low" if low else ""}"><div class="b">{ic("plus",19,2)}</div><div class="ph">{ph}</div><span class="mic">{ic("mic",20,1.8)}</span>{sb}</div>'
def chat_head(name, sub, shape=None):
    return toprow(back(), rb('more',20), f'<div class="cap2">{nb(name,34)}<div><div class="a">{name}</div><div class="b">{sub}</div></div></div>')

def fchip(name, meta='PDF · 375 KB'):
    return f'<div class="pchip"><div class="fi">PDF</div><div class="tx"><div class="fn">{name}</div><div class="fm">{meta}</div></div></div>'
def lk(t): return f'<span class="lchip">{ic("globe",14,1.8)}{t}</span>'

# ===================== SCREENS =====================
def chats_list():
    def row(n, prev, date='', unread=0, need=False, empty=False, crew=False, lock=False):
        face = crew_av(52) if crew else nb(n,52)
        dot = '<span class="ndot"></span>' if need else ''
        right = '<span class="d" style="color:var(--amber);font-weight:600">Needs you</span>' if need else (f'<span class="unr" style="align-self:flex-start;margin-top:12px">{unread}</span>' if unread else f'<span class="d">{date}</span>')
        pv = f'<div class="p mu2">Start a conversation</div>' if empty else f'<div class="p">{ic("lockc",12,2) + " " if lock else ""}{prev}</div>'
        return f'<div class="arow"><div class="avw">{face}{dot}</div><div class="tx"><div class="n">{n}</div>{pv}</div>{right}</div>'
    rows = ''.join([
     row('steam-buy','I checked: only the Hades store tab is open…','3d'),
     row('Flight-booking','Cheapest Air India or IndiGo nonstops, one…','',need=True),
     row('Researcher','Done — I fetched PDFs for the core items I…','3d',unread=2),
     row('EnsembleWork','Stopped 4 plans. What was already don…','Nov 26',crew=True,lock=True),
     row('browse-amazon','Approvals are in. Capturing price screensh…','Nov 22'),
     row('SWE-1','','',empty=True),row('SWE-2','','',empty=True),row('Docs','','',empty=True),
     row('issue-maintainer','','',empty=True),row('TechLead','','',empty=True)])
    body = f'''{toprow(av_btn, rb('plus',20))}
<div class="titlerow" style="top:110px"><h1>Chats</h1></div>
<div style="position:absolute;top:166px;left:20px;display:flex;gap:8px;z-index:20"><span class="tp on">All</span><span class="tp">Unread <span style="color:var(--mu2)">1</span></span><span class="tp">Groups</span></div>
<div class="content nlist" style="top:216px;bottom:172px">{rows}</div>
<div class="fade" style="height:90px;bottom:172px"></div>
<div class="searchcap">{ic('search',18,2)}Search chats</div>
{tabbar4('node')}'''
    return page4(body)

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
    return page4(base+ov)

def node_chat_a():
    body = chat_head('Researcher','@researcher · researcher') + f'''
<div class="cbody">
<div class="dpill">Monday 30 November</div>
<div class="ubub">hi can get me the papers related to the knowledge base usage for coding agents ? -- its a ML research/websearch task</div>
<div class="tm">3:49 PM</div>
<div class="nname">Researcher <span>4:02 PM</span></div>
<div class="nbub"><p>Partial — I collected the core retrieval papers that directly show how external knowledge indexes are used with generation (useful for coding agents), but I could not complete a broader grab of code-specific grounding papers.</p>
<h4>What I found and saved here (evidence)</h4>
<ul><li>Retrieval-Augmented Generation (RAG). Lewis et al., NeurIPS 2020. Link: {lk('arxiv.org/abs/2005.11401')} (I read the arXiv page.)</li>
<li>Dense Passage Retrieval (DPR). Karpukhin et al., EMNLP 2020. Link: {lk('arxiv.org/abs/2004.04906')}</li></ul>
</div>
</div>
<div class="dn">{ic('arrow-down',18,2.2)}</div>
<div class="fade" style="height:150px"></div>
{cmp4('Message Researcher', dim=True)}'''
    return page4(body)

FILES = [('Lewis_et_al_2020_Retrieval-Augmented_Generation.pdf','PDF · 375 KB'),('Karpukhin_et_al_2020_DPR.pdf','PDF · 409 KB'),('Guu_et_al_2020_REALM.pdf','PDF · 409 KB'),('Feng_et_al_2020_CodeBERT.pdf','PDF · 1.3 MB'),('Guo_et_al_2020_GraphCodeBERT.pdf','PDF · 1.2 MB'),('Zeng_et_al_2024_RAG_privacy.pdf','PDF · 603 KB')]
def node_chat_b():
    chips = ''.join(fchip(n,m) for n,m in FILES[:5])
    body = chat_head('Researcher','@researcher · researcher') + f'''
<div class="cbody">
<div class="nbub" style="border-radius:22px 22px 22px 8px;padding-top:16px"><p>Done — I fetched PDFs for the core items I listed and saved them into your Ensemble Files. Each saved file is below.</p>
<h4>Files saved to “Akash’s space”</h4>{chips}
<h4 style="margin-top:6px">What I could not finish and why</h4><p>Some paper index searches hit rate limits, so I stopped re-querying.</p><p style="margin-bottom:0"><b>Which do you want next?</b></p></div>
<div style="display:flex;align-items:center;gap:12px;margin-top:12px">{nb('Researcher',36)}<div class="tools">{ic('wrench',14,1.8)}<b>Used 16 tools</b><span class="ls">· Deep research, Search papers, Save file</span>{ic('chev-d',14,2.2)}</div></div>
</div>
<div class="fade" style="height:150px"></div>
{cmp4('Message Researcher', dim=True)}'''
    return page4(body)

def node_chat_tools():
    rows=[('Deep research','Read 2 sources on “Find research papers and authoritat…”'),('Deep research','Read 2 sources on “Find research papers and authoritat…”'),
      ('Search papers','6 papers, by relevance.'),('Search papers','No papers found. Try other words, or fewer.'),('Search papers','2 papers, by relevance.'),
      ('Search papers','1 paper, by relevance.'),('Save file','Saved “Lewis_et_al_2020_Retrieval-Aug…”(375 KB) to Ensemble Files.'),
      ('Save file','Saved “Karpukhin_et_al_2020_DPR.pdf” (375 KB) to Ensemble Fi…'),('Save file','Saved “Guu_et_al_2020_REALM.pdf” (409 KB) to Ensemble F…'),('Save file','Saved “Feng_et_al_2020_CodeBERT.pdf” (1.3 MB) to Ensemble…'),('Save file','Saved “Zeng_et_al_2024_RAG_privacy.pdf” (603 KB) to Ens…')]
    tr=''.join(f'<div class="trow">{ic("wrench",13,1.8)}<b>{a}</b><span style="overflow:hidden;text-overflow:ellipsis">· {b}</span></div>' for a,b in rows)
    body = chat_head('Researcher','@researcher · researcher') + f'''
<div class="cbody">
<div class="nbub" style="border-radius:22px 22px 22px 8px;padding:14px 16px"><p style="margin:0"><b>Which do you want next?</b> Continue the search, or make an annotated bibliography saved as markdown in Files.</p></div>
<div style="display:flex;flex-direction:column;margin-top:12px"><div class="tools" style="margin-bottom:8px">{ic('wrench',14,1.8)}<b>Used 16 tools</b><span class="ls">· Deep research, Search papers, Save file</span>{ic('chev-d',14,2.2,'style="transform:rotate(180deg)"')}</div>{tr}</div>
<div style="margin-top:4px">{nb('Researcher',36)}</div>
</div>
<div class="fade" style="height:150px"></div>
{cmp4('Message Researcher', dim=True)}'''
    return page4(body)

def menu_screen(own=False):
    base = node_chat_b().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    emo=''.join(f'<span>{e}</span>' for e in ['👍','❤️','😂','😮','😢','🙏','🔥','✅'])
    if own:
        msg='<div class="ubub" style="position:absolute;z-index:95;right:16px;top:230px;max-width:84%">hi can get me the papers related to the knowledge base usage for coding agents ?</div>'
        react=f'<div class="react" style="right:16px;top:168px">{emo}</div>'
        items=[('Reply','reply'),('Copy','copy'),('Pin','pin')]
        mn=''.join(f'<div class="it">{t}{ic(i,20,1.8)}</div>' for t,i in items)+f'<div class="it del">Delete{ic("trash",20,1.8)}</div>'
        menu=f'<div class="menu4" style="right:16px;top:336px">{mn}</div>'
    else:
        msg='<div class="nbub" style="position:absolute;z-index:95;left:16px;top:230px;width:340px;border-radius:22px 22px 22px 8px">Done — I fetched PDFs for the core items I listed and saved them into your Ensemble Files.</div>'
        react=f'<div class="react" style="left:16px;top:168px">{emo}</div>'
        items=[('Reply','reply'),('Copy','copy'),('Pin','pin'),('Trace','trace')]
        mn=''.join(f'<div class="it">{t}{ic(i,20,1.8)}</div>' for t,i in items)
        menu=f'<div class="menu4" style="left:16px;top:340px">{mn}</div>'
    return page4(base+'<div class="blur"></div>'+react+msg+menu)

def reply_state():
    body = chat_head('Researcher','@researcher · researcher') + f'''
<div class="cbody" style="bottom:176px">
<div class="nbub" style="border-radius:22px 22px 22px 8px"><p><b>Which do you want next?</b></p><ul style="margin:0"><li>Continue the search and save more papers</li><li>Make an annotated bibliography saved as markdown</li></ul></div>
<div style="margin-top:12px">{nb('Researcher',36)}</div>
</div>
<div class="quote"><div style="min-width:0;flex:1"><div class="q1">Replying to Researcher</div><div class="q2">Make an annotated bibliography saved as markdown in Files</div></div><span style="color:var(--mu)">{ic('x2',17,2)}</span></div>
<div class="fade" style="height:170px"></div>
<div class="composer low"><div class="b">{ic('plus',19,2)}</div><div class="ph" style="color:var(--tx)">Yes, create it<span class="caret" style="height:16px;width:2px;background:var(--acc);margin-left:1px"></span></div><span class="mic">{ic('mic',20,1.8)}</span><div class="b send">{ic('arrow-up',19,2.4)}</div></div>'''
    return page4(body)

def pdf_sheet():
    base = node_chat_b().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    bars=lambda ws:''.join(f'<i style="width:{w}%"></i>' for w in ws)
    paper=f'''<div class="pdf"><div class="tt">Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks</div><div class="au">Patrick Lewis · Ethan Perez · Aleksandra Piktus · Fabio Petroni · Mock page</div>
<div class="ab">Abstract</div>{bars([100,96,100,92,100,88,60])}
<div class="cl" style="margin-top:14px"><div>{bars([100,94,100,90,100,96,84,100,92,70])}</div><div>{bars([100,98,92,100,88,100,94,100,80,60])}</div></div></div>'''
    sh=f'''<div class="dim" style="background:rgba(0,0,0,.5)"></div>
<div class="vs"><div class="grab"></div><div class="vh">{rb('x',18)}<div class="vt"><div class="a">Lewis_et_al_2020_Retrieval-Aug…</div><div class="b">PDF · 375 KB<span class="ro">{ic('lock',11,2.2)}View only</span></div></div>{rb('share',18)}</div>
<div class="vb" style="padding:22px 0;background:#141416;top:84px">{paper}</div></div>'''
    return page4(base+sh)

def empty_chat():
    body = chat_head('TechLead','@techlead · techlead') + f'''
<div style="position:absolute;left:0;right:0;top:190px;text-align:center;padding:0 24px">
 <div style="display:flex;justify-content:center">{nb('TechLead',96)}</div>
 <div style="font-size:25px;font-weight:700;letter-spacing:-.02em;margin-top:22px">Say hi to TechLead</div>
 <div style="font-size:15px;color:var(--mu);margin-top:6px">techlead</div>
 <div class="sugs col" style="margin-top:22px"><span>What’s on my plate today?</span><span>Add a task to review the onboarding flow next Monday</span><span>Make a page with notes from what I tell you next</span><span>Fix the failing tests in my repo on my laptop</span></div>
</div>
{cmp4('Message TechLead', dim=True)}'''
    return page4(body)

def new_home(picker=False):
    body = f'''{toprow(rb('x',18), '<span class="pill" style="height:44px;border-radius:22px;background:var(--glass);border:1px solid var(--gline);backdrop-filter:blur(24px);padding:0 18px">Create</span>')}
<div class="hero">
 <div style="display:flex;justify-content:center">{nb('browse-amazon',84)}</div>
 <h2>What are we working on?</h2><p>A thought, a question, or the next thing to build.</p>
 <div class="inbox">Ask browse-amazon…<div class="row2"><div class="b" style="width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;color:var(--tx2)">{ic('plus',19,2)}</div><div class="nchip">{nb('browse-amazon',24)}browse-amazon{ic('chev-d',14,2.2)}</div><div style="margin-left:auto;width:42px;height:42px;border-radius:50%;background:var(--acc);opacity:.55;color:#1a0a00;display:flex;align-items:center;justify-content:center">{ic('arrow-up',20,2.4)}</div></div></div>
 <div class="sugs"><span>Plan my day</span><span>Explore an idea</span><span>Build something</span></div>
</div>'''
    if picker:
        ns=['steam-buy','Flight-booking','Researcher','browse-amazon','SWE-1','SWE-2','Docs','issue-maintainer','TechLead']
        rows=''.join(f'<div class="pick">{nb(n,44)}<div class="tx"><div class="n">{n}</div><div class="r">{NODE[n][3]}</div></div>{ic("check",20,2.4,"style=\'color:var(--tx)\'") if n=="browse-amazon" else ""}</div>' for n in ns)
        body += f'''<div class="dim"></div><div class="sheet" style="top:118px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 4px"><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">Chat with</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div style="margin-top:6px">{rows}</div></div>'''
    return page4(body)

TEMPL=[('Assistant','orb','gold','dot'),('Manager','compass','sand','dot'),('Software developer','square','blue','sleepy'),('Tester','hex','coral','dot'),('Technical writer','leaf','sage','sleepy'),('Researcher','spark','lavender','dot'),('Research writer','leaf','lavender','dot'),('Designer','orb','pink','dot'),('DevOps','compass','teal','dot'),('Data analyst','hex','sand','sleepy')]
def create_a():
    t=''.join(f'<div>{blob(s,c,e,30)}{n}</div>' for n,s,c,e in TEMPL)
    body = f'''<div class="dim"></div><div class="sheet" style="top:64px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 14px"><div style="font-size:26px;font-weight:700;letter-spacing:-.02em">Create</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div class="seg3" style="height:40px;width:max-content"><div class="on" style="padding:0 16px">{ic('sparkles',15,1.9)}&nbsp;Node</div><div style="padding:0 16px">{ic('users',15,1.9)}&nbsp;Crew</div><div style="padding:0 16px">{ic('hash',15,1.9)}&nbsp;Room</div></div>
<div style="font-size:14.5px;color:var(--mu);line-height:1.45;margin-top:14px">A node is a teammate with a role and instructions. Start from scratch or from a template; you can change everything later. Every node gets its own direct chat.</div>
<div class="tmpl"><div class="on" style="grid-column:span 1"><span class="pl">{ic('plus',16,2)}</span>Start from scratch</div>{t}</div>
</div>'''
    return page4(body)

def create_b():
    shapes=['orb','square','spark','hex','leaf','compass','pebble','bloom','gumdrop']
    sh=''.join(f'<div class="{"on" if s=="orb" else ""}">{blob(s,"blue","sleepy" ,38)}</div>' for s in shapes)
    cs=''.join(f'<i class="{"on" if k=="blue" else ""}" style="background:{v}">{ic("check",13,3) if k=="blue" else ""}</i>' for k,v in COLS.items())
    ey=''.join(f'<div class="{"on" if e=="sleepy" else ""}">{blob("orb","blue",e,30)}</div>' for e in ['dot','happy','sleepy'])
    body = f'''<div class="dim"></div><div class="sheet" style="top:64px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 0"><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">New node</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div class="fi4" style="margin-top:12px"><div class="lbl">Name</div><div class="in">Scout</div><div class="h">Unique among your nodes.</div></div>
<div class="fi4" style="margin-top:12px"><div class="lbl">Handle</div><div class="in">@scout</div><div class="h">How you @mention it. It follows the name until you change it.</div></div>
<div class="fi4" style="margin-top:12px"><div class="lbl">Role</div><div class="in">researcher</div><div class="h">One or two words: what it is in your team.</div></div>
<div class="fi4"><div class="lbl">Appearance</div>
 <div style="display:flex;gap:14px"><div style="width:96px;height:96px;border-radius:24px;background:var(--s1);display:flex;align-items:center;justify-content:center;flex:none">{blob('orb','blue','sleepy',68)}</div>
 <div style="flex:1;min-width:0"><div style="font-size:12px;color:var(--mu);margin-bottom:5px">Shape</div><div class="shp" style="gap:4px">{''.join(f'<div style="width:34px;height:34px;border-radius:11px" class="{"on" if s=="orb" else ""}">{blob(s,"blue","sleepy",26)}</div>' for s in shapes)}</div></div></div>
 <div style="font-size:12px;color:var(--mu);margin:12px 0 7px">Colour</div><div class="cols">{cs}</div>
 <div style="font-size:12px;color:var(--mu);margin:12px 0 5px">Eyes</div><div class="shp">{''.join(f'<div style="width:46px;height:46px" class="{"on" if e=="sleepy" else ""}">{blob("orb","blue",e,30)}</div>' for e in ['dot','happy','sleepy'])}</div>
</div>
<div class="start" style="background:var(--s2);color:var(--tx2);font-weight:600;height:52px">Continue</div>
</div>'''
    return page4(body)

def create_c():
    body = f'''<div class="dim"></div><div class="sheet" style="top:64px;padding:0 20px;background:#0b0b0c"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin:16px 0 0"><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">New node</div><div class="rbtn" style="width:36px;height:36px">{ic('x',16,2)}</div></div>
<div style="display:flex;align-items:center;gap:14px;margin-top:16px">{blob('orb','blue','sleepy',52)}<div><div style="font-size:17px;font-weight:700">Scout</div><div style="font-size:13px;color:var(--mu)">@scout · researcher</div></div></div>
<div class="fi4"><div class="lbl">Instructions</div><div class="in" style="height:190px;align-items:flex-start;padding:14px 16px;line-height:1.5;font-size:15.5px;color:var(--mu)">What it is for, what it does itself and how it reports. For example:<br>You keep our website’s content current.<br>– Small edits you make yourself; bigger changes go to a coding agent session.<br>– Check pages against our house style.</div><div class="h">It reads these with every message. You can change them later in its settings.</div></div>
<div class="fi4"><div class="lbl">Chat model</div><div class="in" style="color:var(--tx);font-weight:500;gap:10px">{ic('sparkle',18,1.8)}Default (GPT-5 mini)<span style="margin-left:auto;color:var(--mu)">{ic('chev-d',16,2)}</span></div><div class="h">Included models use your monthly Ensemble credits. Your own API keys and AI plans on a paired computer are listed too.</div></div>
<div class="start" style="bottom:36px">Create node</div>
</div>'''
    return page4(body)

def node_settings(h=852):
    def r(t,v='',ico=None):
        l = f'{ic(ico,19,1.8)}' if ico else ''
        return f'<div class="sr">{l}<span class="k">{t}</span><span class="v">{v}{ic("chev-r",14,2.2)}</span></div>'
    c = f'''
<div style="text-align:center;margin-top:4px">
 <div style="display:flex;justify-content:center">{nb('Researcher',104)}</div>
 <div style="font-size:24px;font-weight:700;letter-spacing:-.02em;margin-top:14px">Researcher</div>
 <div style="font-size:14px;color:var(--mu);margin-top:3px">@researcher · researcher</div>
 <div style="display:flex;gap:10px;justify-content:center;margin-top:16px"><span class="pill" style="height:40px;padding:0 18px">{ic('pause2',14,2)}Pause</span><span class="pill" style="height:40px;padding:0 18px">{ic('search',15,2)}Search chat</span></div>
</div>
<div class="sblock">{r('Appearance','Bloom · Pink')}{r('Instructions','Investigates, writes findings')}</div>
<div class="sblock">{r('Chat model','GPT-5 mini · Low')}{r('Agent sessions use','Copilot · gpt-6.1-sol')}</div>
<div class="sblock">{r('Work on your computer','When I ask')}{r('Read-only file access','Off')}{r('Shared-room posting','Ask first')}</div>
<div class="sblock">{r('Routines','2')}{r('Captures','14')}{r('Memory','8')}</div>
<div class="sblock"><div class="sr"><span class="k">Export as Markdown</span>{ic('share',18,1.8)}</div><div class="sr" style="color:var(--red)"><span class="k">Delete node</span></div></div>
'''
    body = f'''{toprow(back(), '', '<span class="tag">Inferred layout</span>')}
<div class="content" style="top:112px;padding-bottom:30px">{c}</div>
{'<div class="fade" style="height:100px"></div>' if h==852 else ''}'''
    return page4(body, h)

def agents_home_v4():
    return B3.agents_home()
def today_v4():
    return B3.today()

SCREENS = [
 ('node','v4-node-n1-chats','Chats (Node root)', chats_list, 852,'Chat list, filters, search capsule, Node tab live.'),
 ('node','v4-node-n2-search','Search', search, 852,'Search every conversation, All / People / Nodes.'),
 ('node','v4-node-n3a-chat-researcher','Node chat', node_chat_a, 852,'Date pill, pink user bubble, link chips, scroll-down.'),
 ('node','v4-node-n3b-chat-files','Chat · files + tools', node_chat_b, 852,'PDF file chips, collapsed “Used 16 tools”.'),
 ('node','v4-node-n3c-chat-tools-expanded','Chat · tools expanded', node_chat_tools, 852,'Expanded tool rows.'),
 ('node','v4-node-n3d-menu-node-message','Long-press (node message)', lambda: menu_screen(False), 852,'React, Reply, Copy, Pin, Trace.'),
 ('node','v4-node-n3e-menu-own-message','Long-press (own message)', lambda: menu_screen(True), 852,'Adds Delete, own messages only.'),
 ('node','v4-node-n3f-reply','Reply with quote', reply_state, 852,'Quoted-reply chip above the composer.'),
 ('node','v4-node-n3g-file-viewer','File viewer (view only)', pdf_sheet, 852,'Read-only sheet for a saved PDF, share only.'),
 ('node','v4-node-n4-empty-chat','New node chat', empty_chat, 852,'“Say hi to TechLead” + four suggestions.'),
 ('node','v4-node-n5a-new-chat','New chat', lambda: new_home(False), 852,'“What are we working on?” hero + chips.'),
 ('node','v4-node-n5b-chat-with','Chat with', lambda: new_home(True), 852,'Node picker sheet, nine nodes.'),
 ('node','v4-node-n6a-create-templates','Create · template', create_a, 852,'Node / Crew / Room and template grid.'),
 ('node','v4-node-n6b-create-appearance','Create · name & look', create_b, 852,'Name, handle, role, appearance picker.'),
 ('node','v4-node-n6c-create-instructions','Create · instructions', create_c, 852,'Instructions, chat model, Create node.'),
 ('node','v4-node-n7-node-settings','Node settings (inferred)', node_settings, 852,'Opened from the header avatar. Inferred.'),
 ('node','v4-node-n7b-node-settings-full','Node settings, full', lambda: node_settings(1250), 1250,'Full scroll. Inferred.'),
 ('tabs','v4-agents-home-node-live','Agents home', agents_home_v4, 852,'Node tab live with a face icon and attention dot.'),
 ('tabs','v4-today-node-live','Today', today_v4, 852,'Same tab bar on Today.'),
]
if __name__ == '__main__':
    os.makedirs(f'{ROOT}/html', exist_ok=True)
    for g,n,t,fn,h,d in SCREENS:
        open(f'{ROOT}/html/{n}.html','w').write(fn())
    print('built',len(SCREENS))
