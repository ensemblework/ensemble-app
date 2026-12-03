import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import ICONS, ic, CSS, statusbar, ROOT, ring

ICONS.update({
 'search':'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
 'gear':'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
 'bell':'<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
 'term':'<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7 9.5l3 2.5-3 2.5M12.5 14.5h4"/>',
 'filter':'<path d="M4 6h16M7 12h10M10 18h4"/>',
 'person':'<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0114 0"/>',
 'clock':'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 'play':'<path d="M8 5.5v13l10-6.5z"/>',
 'pause':'<path d="M9 5.5v13M15 5.5v13"/>',
 'chart':'<path d="M4 20h16M7 16v-5M12 16V7M17 16v-8"/>',
 'cal':'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>',
 'share':'<path d="M12 15V4M8 8l4-4 4 4"/><path d="M6 12v6.5A1.5 1.5 0 007.5 20h9a1.5 1.5 0 001.5-1.5V12"/>',
 'download':'<path d="M12 4v11M8 11l4 4 4-4M5 19.5h14"/>',
 'eye':'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
 'star':'<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6L8.2 13.3l-4-3.7 5.4-.6z"/>',
 'link':'<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
 'moon':'<path d="M19 14.5A7.5 7.5 0 019.5 5 7.5 7.5 0 1019 14.5z"/>',
 'shield':'<path d="M12 3.5l7 3v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6.5z"/>',
 'logout':'<path d="M14 4.5h3.5A1.5 1.5 0 0119 6v12a1.5 1.5 0 01-1.5 1.5H14M10 8l-4 4 4 4M6 12h10"/>',
 'sparkle':'<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/>',
 'flag':'<path d="M5 21V4.5M5 4.5h11l-2 4 2 4H5"/>',
 'tag':'<path d="M3.5 12.5V4.5a1 1 0 011-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.3"/>',
 'user2':'<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0111 0M16 6a3 3 0 010 5.5M18 19a5.5 5.5 0 00-2.5-4.6"/>',
 'box':'<path d="M4 7.5L12 3.5l8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/>',
 'db':'<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
 'kanban':'<rect x="3.5" y="4" width="4.5" height="16" rx="1.5"/><rect x="9.75" y="4" width="4.5" height="11" rx="1.5"/><rect x="16" y="4" width="4.5" height="7" rx="1.5"/>',
 'recap':'<path d="M4 5h16M4 10h10M4 15h16M4 20h7"/>',
 'files':'<path d="M8 3.5h6l4 4v11A1.5 1.5 0 0116.5 20h-8.5A1.5 1.5 0 016.5 18.5v-13A1.5 1.5 0 018 3.5z"/><path d="M14 3.5V8h4"/><path d="M3.5 7v12.5A1.5 1.5 0 005 21h9"/>',
 'check-sq':'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12.2l2.8 2.8L16.5 9"/>',
 'sq':'<rect x="4" y="4" width="16" height="16" rx="4"/>',
 'at':'<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.5a2.5 2.5 0 005 0V12a8.5 8.5 0 10-3.4 6.8"/>',
 'text':'<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
 'send':'<path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/>',
 'chev-r2':'<path d="M10 7l5 5-5 5"/>',
 'pin':'<path d="M9 4h6l-1 5 3 3v1.5H7V12l3-3z"/><path d="M12 13.5V20"/>',
 'help':'<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 014.8.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
 'key':'<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2"/>',
 'mail':'<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/>',
})

CSS2 = """
body{height:auto}
.screen.tall{height:auto}
.toprow{position:absolute;top:56px;left:16px;right:16px;height:44px;display:flex;align-items:center;justify-content:space-between;z-index:20}
.toprow .rr{display:flex;gap:10px}
.hdr{position:absolute;top:108px;left:20px;right:20px;z-index:20}
.hdr h1{font-size:31px}
.hdr .sub{font-size:14px;color:var(--mu);margin-top:3px}
.content{position:absolute;left:0;right:0;bottom:0;padding:0 20px;overflow:hidden}
.ul{font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--mu);font-weight:600;margin:24px 2px 10px;display:flex;justify-content:space-between;align-items:center}
.ul .n{color:var(--mu2);font-weight:500;letter-spacing:.02em}
.ul .l{display:flex;align-items:center;gap:6px}
.ul.amber{color:var(--amber)}
.tiles{display:flex;gap:10px}
.tile{flex:1;background:var(--s1);border:1px solid var(--line);border-radius:20px;padding:14px 14px 13px;min-width:0}
.tile .ic{color:var(--mu)}
.tile .big{font-size:25px;font-weight:700;letter-spacing:-.03em;margin-top:12px;white-space:nowrap}
.tile .lb{font-size:12px;color:var(--mu);margin-top:2px;white-space:nowrap}
.crow{display:flex;align-items:center;gap:12px;padding:14px 16px}
.crow+.crow{border-top:1px solid var(--line)}
.crow .tx{flex:1;min-width:0}
.crow .t{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crow .s{font-size:13px;color:var(--mu);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px}
.crow .chev{color:var(--mu2)}
.ibox{width:36px;height:36px;border-radius:11px;background:var(--s2);display:flex;align-items:center;justify-content:center;color:var(--tx2);flex:none}
.rdot{width:8px;height:8px;border-radius:50%;flex:none;display:inline-block}
.bar{height:4px;border-radius:2px;background:var(--s2);overflow:hidden;flex:1}
.bar i{display:block;height:100%;border-radius:2px;background:var(--green)}
.qa{display:flex;gap:10px}
.qa .card{flex:1;padding:16px;display:flex;flex-direction:column;gap:12px;font-size:15px;font-weight:600}
.qa .card .ic{color:var(--tx2)}
.tbpills{display:flex;gap:8px;align-items:center}
.tp{white-space:nowrap;flex:none;height:32px;padding:0 13px;border-radius:16px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:500;color:var(--tx2)}
.tp.on{background:#f4f4f5;color:#0a0a0a;border-color:#f4f4f5}
.tp .ic{color:inherit;opacity:.8}
.orow{display:flex;align-items:center;gap:12px;min-height:60px;padding:8px 2px}
.orow .tx{flex:1;min-width:0}
.orow .t{font-size:16px;font-weight:600;display:flex;align-items:center;gap:7px;white-space:nowrap;overflow:hidden}
.orow .t .nm{overflow:hidden;text-overflow:ellipsis}
.orow .s{font-size:13px;color:var(--mu);margin-top:3px;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden}
.orow .s .br{color:var(--mu2);overflow:hidden;text-overflow:ellipsis}
.orow .m{font-size:12.5px;color:var(--mu2);flex:none}
.prc{font-size:11.5px;font-weight:600;color:var(--mu);background:var(--s2);border-radius:6px;padding:2px 6px;flex:none;letter-spacing:0}
.utabs{position:absolute;top:108px;left:0;right:0;height:40px;display:flex;gap:22px;padding:0 20px;border-bottom:1px solid var(--line);z-index:20}
.utabs div{font-size:14.5px;font-weight:500;color:var(--mu);display:flex;align-items:center;gap:6px;position:relative}
.utabs div.on{color:var(--tx)}
.utabs div.on:after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:1px;background:var(--tx)}
.utabs .cnt{font-size:12px;color:var(--mu2)}
.term{font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;font-size:12.3px;line-height:1.62;color:var(--tx2);letter-spacing:0;white-space:pre}
.term .p{color:var(--green)}.term .d{color:var(--mu2)}.term .b{color:#fff;font-weight:600}.term .y{color:var(--amber)}.term .bl{color:var(--blue)}
.keys{position:absolute;left:0;right:0;bottom:92px;display:flex;gap:7px;padding:0 12px;z-index:31}
.key{height:34px;flex:1;border-radius:10px;background:var(--s2);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:500;color:var(--tx2);font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace}
.statusline{position:absolute;left:20px;right:20px;bottom:138px;font-size:11.5px;color:var(--mu2);display:flex;gap:8px;z-index:31;font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace}
.mhead{position:absolute;top:56px;left:16px;right:16px;height:44px;display:flex;align-items:center;justify-content:space-between;z-index:20}
.mhead .tt{font-size:17px;font-weight:600}
.frow{display:flex;align-items:center;gap:10px;height:54px;padding:0 14px 0 12px}
.frow+.frow,.frow.bt{border-top:1px solid var(--line)}
.frow .nm{font-size:14.5px;font-weight:500;white-space:nowrap}
.frow .dir{font-size:12.5px;color:var(--mu2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
.frow .c{font-size:12.5px;font-weight:500;white-space:nowrap}
.frow .ic.cv{color:var(--mu)}
.ft{width:22px;height:22px;border-radius:6px;font-size:8.5px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;letter-spacing:0}
.dl2{display:flex;font-size:11.2px;line-height:19.5px;white-space:pre;font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;letter-spacing:0;position:relative}
.dl2 .no{width:30px;text-align:right;padding-right:10px;color:var(--mu2);flex:none}
.dl2 .cd{color:var(--tx2)}
.dl2.add{background:rgba(76,195,138,.12)}.dl2.add:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--green)}
.dl2.del{background:rgba(240,113,107,.12)}.dl2.del:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--red)}
.unmod{font-size:11.5px;color:var(--mu2);padding:6px 0 6px 40px;background:#0c0c0d;border-top:1px solid var(--line);border-bottom:1px solid var(--line);display:flex;align-items:center;gap:6px}
.fld{margin-top:14px}
.fld .lbl{font-size:13px;color:var(--mu);font-weight:500;margin:0 2px 7px;display:flex;gap:6px}
.fld .lbl .o{color:var(--mu2)}
.sel{height:50px;border-radius:15px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:10px;padding:0 14px;font-size:15.5px;font-weight:500}
.sel .ph{color:var(--mu2);font-weight:400}
.sel .r{margin-left:auto;color:var(--mu2)}
.glyph{width:24px;height:24px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;flex:none;letter-spacing:0}
.tog{width:51px;height:31px;border-radius:16px;background:var(--green);position:relative;flex:none}
.tog:after{content:"";position:absolute;top:2px;right:2px;width:27px;height:27px;border-radius:50%;background:#fff}
.tog.off{background:var(--s3)}.tog.off:after{right:auto;left:2px}
.seg2{display:flex;background:var(--s1);border:1px solid var(--line);border-radius:12px;padding:3px;height:36px}
.seg2 div{flex:1;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:500;color:var(--mu);border-radius:9px}
.seg2 .on{background:var(--s3);color:var(--tx)}
.tree{font-size:15.5px}
.tr{display:flex;align-items:center;gap:9px;height:44px;padding:0 4px}
.tr .tw{width:16px;color:var(--mu2);display:flex;justify-content:center;flex:none}
.tr .em{font-size:18px;width:24px;text-align:center;flex:none;font-family:"Noto Color Emoji","Apple Color Emoji",sans-serif}
.tr .nm{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--tx)}
.tr .n{font-size:12.5px;color:var(--mu2)}
.emj{font-family:"Noto Color Emoji","Apple Color Emoji",sans-serif}
.prop{display:flex;align-items:center;height:38px;font-size:14.5px}
.prop .k{width:120px;display:flex;align-items:center;gap:9px;color:var(--mu);flex:none}
.prop .k .ic{color:var(--mu2)}
.prop .v{display:flex;gap:6px;align-items:center;color:var(--tx)}
.lbl2{font-size:12.5px;padding:3px 8px;border-radius:7px;font-weight:500}
.doc{font-size:16px;line-height:1.55;color:var(--tx2)}
.doc h3{font-size:19px;color:var(--tx);font-weight:700;margin:4px 0 6px;letter-spacing:-.02em}
.doc .ck{display:flex;gap:10px;align-items:center;height:32px}
.doc .ck.done span{text-decoration:line-through;color:var(--mu2)}
.callout{display:flex;gap:10px;background:var(--s1);border-radius:12px;padding:12px 14px;font-size:14.5px;line-height:1.45;color:var(--tx2);margin-top:12px}
.kcard{background:var(--s1);border:1px solid var(--line);border-radius:18px;padding:14px 15px;margin-bottom:10px}
.kcard .t{font-size:15.5px;font-weight:600;line-height:1.3}
.kcard .lbs{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}
.kcard .ft2{display:flex;align-items:center;gap:8px;margin-top:11px;font-size:12.5px;color:var(--mu)}
.asheet{position:absolute;left:10px;right:10px;bottom:34px;z-index:95}
.asheet .grp{background:rgba(44,44,48,.97);border-radius:16px;overflow:hidden}
.asheet .hd{padding:14px 16px;display:flex;gap:12px;align-items:center;border-bottom:1px solid rgba(255,255,255,.09)}
.asheet .it{height:56px;display:flex;align-items:center;gap:14px;padding:0 18px;font-size:17px;color:#fff;border-top:1px solid rgba(255,255,255,.08)}
.asheet .it:first-of-type{border-top:none}
.asheet .it .ic{color:#0a84ff;margin-left:auto}
.asheet .cancel{margin-top:8px;height:56px;border-radius:16px;background:rgba(44,44,48,.97);display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:600;color:#0a84ff}
.srow{display:flex;align-items:center;gap:13px;height:50px;padding:0 14px;font-size:15.5px;position:relative}
.srow+.srow:before{content:"";position:absolute;top:0;left:48px;right:0;height:1px;background:var(--line)}
.srow .ic.lead{color:var(--tx2)}
.srow .k2{flex:1}
.srow .v{color:var(--mu);font-size:14.5px;display:flex;align-items:center;gap:6px;white-space:nowrap}
.srow .v .ic{color:var(--mu2)}
.searchf{height:40px;border-radius:12px;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;gap:8px;padding:0 12px;color:var(--mu2);font-size:15.5px}
.bars{display:flex;align-items:flex-end;gap:12px;height:120px;padding:0 4px}
.bars div{flex:1;border-radius:6px 6px 3px 3px;background:var(--s3)}
.bars div.hi{background:var(--tx)}
.bxl{display:flex;gap:12px;padding:6px 4px 0;font-size:11.5px;color:var(--mu2)}
.bxl span{flex:1;text-align:center}
"""

def page2(body, h=852, tall=False):
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{CSS2}body{{height:{h}px}}.screen{{height:{h}px}}</style></head><body><div class="screen">{statusbar()}{body}<div class="homeind"></div></div></body></html>'

def tabbar2(active):
    tabs=[('today','Today','sun'),('agents','Agents','agents'),('node','Node','node'),('pages','Pages','pages'),('more','More','grid')]
    out=''
    for k,l,i in tabs:
        b = '<span class="badge">2</span>' if k=='agents' else ''
        out+=f'<div class="tab {"on" if k==active else ""}">{ic(i,26,1.7)}{b}<span>{l}</span></div>'
    return f'<div class="tabbar">{out}</div>'

def avatar(): return '<div class="avatar">A</div>'
def rb(i, s=19): return f'<div class="rbtn">{ic(i,s,1.9)}</div>'
def back(): return f'<div class="rbtn">{ic("chev-l",20,2)}</div>'
REPO = '<span class="rdot" style="background:#6aa7ff"></span>'
def ghex(c): return c
AG = {'Codex':('#f4f4f5','#111','Cx'),'Claude Code':('#d97757','#fff','CC'),'Cursor':('#2b2b30','#fff','Cu'),'Copilot':('#8b6cf0','#fff','Co'),'Gemini CLI':('#3b82f6','#fff','G')}
def glyph(a, size=24):
    bg,fg,t = AG[a]
    return f'<span class="glyph" style="background:{bg};color:{fg};width:{size}px;height:{size}px;font-size:{size*0.42:.0f}px">{t}</span>'

# ---------------- AGENTS ----------------
def orow(dot, name, sub_branch, meta='', chip='', right_html='', sub_lead=None):
    chip_h = f'<span class="prc">{chip}</span>' if chip else ''
    lead = sub_lead if sub_lead is not None else f'{REPO}<span>ensemble</span><span class="br">· {sub_branch}</span>'
    rh = right_html or f'<span class="m">{meta}</span>'
    return f'<div class="orow"><span class="rdot" style="background:{dot};width:9px;height:9px"></span><div class="tx"><div class="t"><span class="nm">{name}</span>{chip_h}</div><div class="s">{lead}</div></div>{rh}</div>'

def agents_home():
    rows = f'''
<div class="ul amber" style="margin-top:4px"><span class="l">{ic('chev-d',12,2.4)}Needs you</span><span class="n" style="color:rgba(245,165,36,.6)">2</span></div>
<div class="card" style="padding:2px 14px;border-color:rgba(245,165,36,.18)">
{orow('var(--amber)','Test reply working','',right_html='<span class="pill w sm">Allow</span>',sub_lead='<span>Claude Code · needs permission</span>')}
<div style="height:1px;background:var(--line);margin-left:21px"></div>
{orow('var(--amber)','Agent’s own cloud','',chip='#265',right_html='<span class="pill sm">Reply</span>',sub_lead='<span>Codex cloud · has a question</span>')}
</div>
<div class="ul"><span class="l">{ic('chev-d',12,2.4)}Pinned</span><span class="n">2</span></div>
{orow('var(--blue)','Summarise repo','main',meta='now',sub_lead=f'{REPO}<span>ensemble</span><span class="br">· main · Codex</span>')}
{orow('var(--purple)','Board columns swipe','feat/board-columns',chip='#271',meta='+312')}
<div class="ul"><span class="l">{ic('chev-d',12,2.4)}Active</span><span class="n">3</span></div>
{orow('var(--purple)','Settings grouped list','feat/settings-list',chip='#268',meta='+1,938')}
{orow('var(--blue)','Peek tap feedback','fix/peek-feedback',meta='4m',sub_lead=f'{REPO}<span>ensemble</span><span class="br">· fix/peek-feedback · Cursor</span>')}
{orow('var(--green)','Label colours','chore/labels',chip='#262',meta='✓')}
<div class="ul"><span class="l">{ic('chev-r',12,2.4)}Done</span><span class="n">14</span></div>
'''
    body = f'''
<div class="toprow">{avatar()}<div class="rr">{rb('search')}{rb('plus',20)}</div></div>
<div class="titlerow" style="top:108px"><h1>Agents</h1><div class="chip"><span class="dot"></span>Akash’s-HomeServer{ic('chev-d',14,2)}</div></div>
<div style="position:absolute;top:164px;left:20px;right:20px;z-index:20" class="tbpills"><span class="tp">{ic('filter',14,2)}Filter</span><span class="tp on">Smart</span><span class="tp">Group{ic('chev-d',12,2.2)}</span><span style="margin-left:auto;color:var(--mu2);font-size:12.5px">19 threads</span></div>
<div class="content" style="top:208px">{rows}</div>
<div class="fade"></div>
<div class="composer"><div class="b">{ic('plus',19)}</div><div class="ph">Ask an agent…</div><div class="b">{ic('mic',19)}</div></div>
{tabbar2('agents')}'''
    return page2(body)

def thread_header(active):
    return f'''
<div class="nav"><div class="rbtn">{ic('chev-l',20,2)}</div>
<div class="mid"><div class="a">Summarise repo</div><div class="b"><span class="dot" style="width:6px;height:6px"></span>Codex · gpt-6.1-sol</div></div>
<div class="rbtn">{ic('more',20)}</div></div>
<div class="utabs"><div class="{'on' if active=='chat' else ''}">Chat</div><div class="{'on' if active=='term' else ''}">Terminal</div><div class="{'on' if active=='ch' else ''}">Changes <span class="cnt">0</span></div></div>'''

def thread_chat():
    body = thread_header('chat') + f'''
<div class="body" style="top:160px">
<div class="bubble">Summarise repo</div>
<div class="muted-line" style="margin-top:16px">Thought 4s {ic('chev-r',12,2)}</div>
<div class="steps" style="margin-top:10px">
 <div class="h">{ic('steps',17)}<span>6 steps</span><span class="mu">Read 5 files · Searched 2</span>{ic('chev-d',15,2)}</div>
 <div class="cur"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="7.5" stroke="#6aa7ff" opacity=".25"/><path d="M10 2.5a7.5 7.5 0 017.5 7.5" stroke="#6aa7ff"/></svg><span class="shimmer">Reading docs/16_CODE_TAB.md</span></div>
</div>
<div class="prose" style="margin-top:18px">
<p><b>Ensemble</b> is an AI notes app and workspace for tasks, pages, files and connected context. It runs your own coding agents on a paired computer<span class="caret"></span></p>
</div>
<div class="ask" style="position:absolute;left:14px;right:14px;bottom:108px">
 <div class="h"><span style="color:var(--amber)">{ic('bolt',17,2)}</span>Allow Codex to run a command?</div>
 <div class="cmd mono"><span class="p">$ </span>pnpm install --frozen-lockfile</div>
 <div class="wd">in ~/code/ensemble</div>
 <div class="btns"><span class="pill">Don’t allow</span><span class="pill w">Allow</span></div>
 <div class="always">Always allow in this thread</div>
</div></div>
<div class="fade" style="height:130px"></div>
<div class="composer low"><div class="b">{ic('plus',19)}</div><div class="ph">Steer Codex…</div><div class="b w" style="width:42px;height:42px;margin-right:-4px">{ic('stop',22)}</div></div>'''
    return page2(body)

def thread_term():
    out = '''<span class="p">›</span> <span class="b">Summarise repo</span>

<span class="bl">●</span> Read docs/00_PROJECT_OVERVIEW.md
<span class="bl">●</span> Read docs/02_MODULE_INTERACTION_HUB_UI.md
<span class="bl">●</span> Read docs/16_CODE_TAB.md
<span class="bl">●</span> Search "Needs me" <span class="d">· 14 hits in 6 files</span>

<span class="b">Ensemble</span> is one account across 4 surfaces:
  <span class="d">1.</span> Hub web app     <span class="d">apps/web</span>
  <span class="d">2.</span> Desktop app     <span class="d">apps/desktop</span>
  <span class="d">3.</span> CLI             <span class="d">packages/cli</span>
  <span class="d">4.</span> Editor bridge   <span class="d">packages/bridge</span>

Agents run on a paired computer; the
hub never holds provider logins.

<span class="y">✻</span> <span class="d">Cogitated for 1m 19s</span>
<span class="p">›</span> <span style="display:inline-block;width:8px;height:15px;background:#f4f4f5;vertical-align:-3px"></span>'''
    body = thread_header('term') + f'''
<div class="body" style="top:164px;padding:4px 20px"><div class="term">{out}</div></div>
<div class="statusline"><span style="color:var(--green)">●</span><span>gpt-6.1-sol</span><span>·</span><span>ensemble</span><span>·</span><span>main</span><span style="margin-left:auto">ctx 42%</span></div>
<div class="keys"><div class="key">Esc</div><div class="key">Tab</div><div class="key">←</div><div class="key">↑</div><div class="key">↓</div><div class="key">→</div><div class="key" style="flex:1.6">Ctrl+C</div></div>
<div class="composer low"><div class="ph mono" style="font-size:14px;padding-left:10px">Type a command…</div><div class="b w" style="width:40px;height:40px;margin-right:-2px">{ic('send',19,2.4)}</div></div>'''
    return page2(body)

def ftype(ext):
    m = {'TS':('#2f6feb33','#6aa7ff'),'TSX':('#2f6feb33','#6aa7ff'),'CSS':('#a78bfa33','#c4b5fd'),'MD':('#ffffff1a','#c9c9cd')}
    bg,fg = m[ext]
    return f'<span class="ft" style="background:{bg};color:{fg}">{ext}</span>'

def changes_modal():
    def fr(name, d, a, r, ext, open_=False, bt=False):
        return f'<div class="frow {"bt" if bt else ""}">{ic("chev-d" if open_ else "chev-r",14,2.2,'class="ic cv"')}{ftype(ext)}<span class="nm">{name}</span><span class="dir">{d}</span><span class="c"><span class="g">+{a}</span> <span class="rd">−{r}</span></span><span style="color:var(--mu2)">{ic("more",16)}</span></div>'
    def L(cls,no,code): return f'<div class="dl2 {cls}"><span class="no">{no}</span><span class="cd">{code}</span></div>'
    diff = ''.join([
      '<div class="unmod">'+ic('updown',12,2)+'33 unmodified lines</div>',
      L('',34,'<span class="k">export function</span> <span class="f">BoardColumn</span>({ cards }) {'),
      L('del',35,'  <span class="k">return</span> &lt;div style={{ width: 280 }}&gt;'),
      L('add',35,'  <span class="k">const</span> ref = <span class="f">useColumnSnap</span>()'),
      L('add',36,'  <span class="k">return</span> &lt;section ref={ref} className={s.col}&gt;'),
      L('',37,'    {cards.map(renderCard)}'),
      L('del',38,'  &lt;/div&gt;'),
      L('add',38,'    &lt;ColumnFooter n={cards.length} /&gt;'),
      L('add',39,'  &lt;/section&gt;'),
      '<div class="unmod">'+ic('updown',12,2)+'36 unmodified lines</div>',
    ])
    body = f'''
<div class="mhead">{rb('x',18)}<span class="tt">Changes</span><span class="pill" style="height:36px;border-radius:18px;background:#f4f4f5;color:#0a0a0a">{ic('pr',15,2)}View PR</span></div>
<div style="position:absolute;top:108px;left:22px;right:22px;font-size:13.5px;color:var(--mu);display:flex;gap:6px;align-items:center">{ic('branch',14,2)}feat/board-columns · 5 files · <span class="g">+312</span> <span class="rd">−48</span></div>
<div style="position:absolute;top:142px;left:12px;right:12px" class="card">
 {fr('BoardColumn.tsx','components/board','84','12','TSX',True)}
 <div style="border-top:1px solid var(--line)">{diff}</div>
 <div class="chbar" style="border-top:none"><span class="l">Change 1 of 2</span><span style="display:flex;gap:8px"><span class="pill rj">{ic('x',13,2.4)}Reject</span><span class="pill ac">{ic('check',13,2.6)}Accept</span></span></div>
 {fr('BoardView.tsx','components/board','61','9','TSX',bt=True)}
 {fr('useColumnSnap.ts','hooks','102','0','TS')}
 {fr('board.module.css','styles','48','27','CSS')}
 {fr('board-columns.test.tsx','tests','17','0','TSX')}
</div>
<div class="fade" style="height:150px"></div>
<div class="float"><span class="pill dk" style="color:var(--tx)">Accept all</span><span class="pill w">{ic('check',16,2.4)}Commit &amp; push</span></div>'''
    return page2(body)

def new_thread_sheet():
    base_inner = agents_home().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    sheet = f'''
<div class="dim"></div>
<div class="sheet" style="top:64px;padding:0 20px"><div class="grab"></div>
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:18px">
<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">New thread</div><div style="font-size:14px;color:var(--mu);margin-top:4px">Start an agent on Akash’s-HomeServer.</div></div>
<div class="rbtn" style="width:34px;height:34px;background:var(--s2)">{ic('x',16,2)}</div></div>
<div class="fld" style="margin-top:20px"><div class="lbl">Prompt</div><div class="prompt" style="height:86px;font-size:16px"><span class="cr"></span>What should the agent do?</div></div>
<div class="fld"><div class="lbl">Repository</div><div class="sel">{REPO}ensemble<span style="color:var(--mu2);font-weight:400;font-size:14px">~/code/ensemble</span><span class="r">{ic('chev-ud',15,2)}</span></div></div>
<div class="fld"><div class="lbl">Thread name <span class="o">Optional</span></div><div class="sel"><span class="ph">Auto from prompt</span></div></div>
<div class="fld"><div class="lbl">Agent</div><div class="sel">{glyph('Codex',24)}Codex<span style="color:var(--mu2);font-weight:400;font-size:14px">gpt-6.1-sol</span><span class="r">{ic('chev-ud',15,2)}</span></div></div>
<div class="fld"><div class="lbl">Run mode</div><div class="seg" style="height:42px"><div class="on">Ask</div><div>Review only</div><div>Unattended</div></div></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:18px;font-size:15px;color:var(--tx2);font-weight:500">{ic('chev-r',14,2.2)}Advanced<span style="color:var(--mu2);font-weight:400;font-size:13.5px;margin-left:4px">branch, worktree, cloud run</span></div>
<div class="start">Start thread</div>
</div>'''
    return page2(base_inner + sheet)

# ---------------- TODAY ----------------
def today(h=852):
    c = f'''
<div class="tiles" style="margin-top:6px">
 <div class="tile">{ic('agents',18,1.8)}<div class="big">38</div><div class="lb">Agent runs</div></div>
 <div class="tile">{ic('clock',18,1.8)}<div class="big">6h 12m</div><div class="lb">Agent time</div></div>
 <div class="tile">{ic('pr',18,1.8)}<div class="big">11</div><div class="lb">PRs opened</div></div>
</div>
<div class="ul amber"><span class="l">Needs you</span><span class="n" style="color:rgba(245,165,36,.6)">2</span></div>
<div class="card crow" style="border-color:rgba(245,165,36,.18)"><span class="rdot" style="background:var(--amber);width:9px;height:9px"></span><div class="tx"><div class="t">2 agents are waiting on you</div><div class="s">Claude Code · Codex cloud</div></div>{ic('chev-r',16,2.2,'class="ic chev"')}</div>
<div class="ul"><span class="l">Morning brief</span><span class="n">08:00</span></div>
<div class="card" style="padding:15px 16px;font-size:14.5px;line-height:1.5;color:var(--tx2)">
<div style="display:flex;gap:9px"><span class="mu" style="color:var(--mu2)">—</span>4 tasks due today on Ensemble board</div>
<div style="display:flex;gap:9px"><span style="color:var(--mu2)">—</span>Codex opened #271, checks passed</div>
<div style="display:flex;gap:9px"><span style="color:var(--mu2)">—</span>2 pinned tasks still in To do</div></div>
<div class="ul"><span class="l">Resume</span></div>
<div class="card crow"><div class="ibox">{ic('term',18)}</div><div class="tx"><div class="t">Summarise repo</div><div class="s">{REPO}ensemble · main · Codex</div></div>{ic('chev-r',16,2.2,'class="ic chev"')}</div>
<div class="ul"><span class="l">Computers</span></div>
<div class="card crow"><span class="dot"></span><div class="tx" style="margin-left:2px"><div class="t">Akash’s-HomeServer</div><div class="s">Connected · 19 threads · 2 active</div></div>{ic('chev-r',16,2.2,'class="ic chev"')}</div>
<div class="ul"><span class="l">Agent usage</span></div>
<div class="card" style="padding:14px 16px">
 <div style="display:flex;align-items:center;gap:12px;font-size:13.5px;color:var(--tx2);height:26px"><span style="width:58px">Cursor</span><div class="bar"><i style="width:62%"></i></div><span style="color:var(--mu);width:36px;text-align:right">62%</span></div>
 <div style="display:flex;align-items:center;gap:12px;font-size:13.5px;color:var(--tx2);height:26px"><span style="width:58px">Copilot</span><div class="bar"><i style="width:34%"></i></div><span style="color:var(--mu);width:36px;text-align:right">34%</span></div>
</div>
<div class="ul"><span class="l">Quick actions</span></div>
<div class="qa"><div class="card">{ic('plus',20,2)}New thread</div><div class="card">{ic('kanban',20,1.8)}New task</div></div>
'''
    body = f'''
<div class="toprow">{avatar()}<div class="rr">{rb('bell')}</div></div>
<div class="hdr"><h1>Good evening</h1><div class="sub">Thursday, 3 December</div></div>
<div class="content" style="top:180px">{c}</div>
{'<div class="fade" style="height:160px"></div>' if h==852 else ''}
{tabbar2('today')}'''
    return page2(body, h)

# ---------------- PAGES & BOARDS ----------------
def tr(level, tw, em, nm, n=''):
    t = {'o':ic('chev-d',12,2.4),'c':ic('chev-r',12,2.4),'':''}[tw]
    icon = f'<span class="em" style="display:flex;align-items:center;justify-content:center;color:var(--mu)">{ic(em,18,1.8)}</span>'
    return f'<div class="tr" style="padding-left:{4+level*22}px"><span class="tw">{t}</span>{icon}<span class="nm">{nm}</span><span class="n">{n}</span></div>'

def pages_list():
    c = f'''
<div class="seg2" style="margin-top:2px"><div class="on">Pages</div><div>Boards</div></div>
<div class="ul" style="margin-top:20px">Favorites</div>
<div class="tree">
{tr(0,'','phone','iPhone app research')}
{tr(0,'','target','Q1 goals')}
</div>
<div class="ul">Workspace <span class="n">97</span></div>
<div class="tree">
{tr(0,'o','columns','Ensemble board','69')}
{tr(1,'','compass','Agents tab spec')}
{tr(1,'c','puzzle','Board redesign','4')}
{tr(1,'','repeat','Routines ideas')}
{tr(0,'c','book','Deep Learning Prep','27')}
{tr(0,'','plane','Release notes')}
{tr(0,'','compose','Writing drafts')}
</div>'''
    body = f'''
<div class="toprow">{avatar()}<div class="rr">{rb('search')}{rb('compose',19)}</div></div>
<div class="hdr"><h1>Pages</h1></div>
<div class="content" style="top:166px">{c}</div>
<div class="fade" style="height:160px"></div>
{tabbar2('pages')}'''
    return page2(body)

def page_doc():
    body = f'''
<div class="nav"><div class="rbtn">{ic('chev-l',20,2)}</div>
<div class="mid"><div class="b" style="font-size:13px;display:flex;align-items:center;gap:6px">{ic('columns',14,1.8)}Ensemble board <span style="color:var(--mu2)">/</span></div></div>
<div style="display:flex;gap:10px">{rb('share',18)}{rb('more',20)}</div></div>
<div class="body" style="top:118px;padding:8px 22px">
<div class="emj" style="color:var(--tx2);line-height:1">{ic('puzzle',36,1.7)}</div>
<div style="font-size:27px;font-weight:700;letter-spacing:-.025em;line-height:1.2;margin:12px 0 14px">Board columns swipe one at a time</div>
<div class="prop"><span class="k">{ic('sparkle',15,1.8)}Status</span><span class="v"><span class="lbl2" style="background:rgba(106,167,255,.16);color:#9cc3ff">● In progress</span></span></div>
<div class="prop"><span class="k">{ic('person',15,1.8)}Owner</span><span class="v">{glyph('Codex',20)}Codex <span style="color:var(--mu2);font-size:13px">· working</span></span></div>
<div class="prop"><span class="k">{ic('flag',15,1.8)}Priority</span><span class="v">High</span></div>
<div class="prop"><span class="k">{ic('cal',15,1.8)}Due</span><span class="v">Fri, 5 Dec</span></div>
<div class="prop"><span class="k">{ic('tag',15,1.8)}Labels</span><span class="v"><span class="lbl2" style="background:rgba(167,139,250,.16);color:#c4b5fd">mobile</span><span class="lbl2" style="background:rgba(76,195,138,.14);color:#86e0b3">board</span></span></div>
<div class="prop"><span class="k">{ic('pr',15,1.8)}GitHub</span><span class="v">#271 <span style="color:var(--mu2);font-size:13px">· checks passed</span></span></div>
<div style="height:1px;background:var(--line);margin:12px 0 16px"></div>
<div class="doc">
<h3>Problem</h3>
<div>Columns scroll sideways at phone width and get cut off.</div>
<div class="ck done" style="margin-top:8px">{ic('check-sq',20,1.8,'style="color:var(--mu2)"')}<span>Snap one column per swipe</span></div>
<div class="ck">{ic('sq',20,1.8,'style="color:var(--mu)"')}<span>Tap feedback on card peek</span></div>
</div></div>
<div class="fade" style="height:130px"></div>
<div class="float"><span class="pill dk" style="width:48px;padding:0">{ic('plus',19,2)}</span><span class="pill dk" style="width:48px;padding:0">{ic('text',18,2)}</span><span class="pill w">{ic('agents',17,2)}Hand off to an agent</span></div>'''
    return page2(body)

def board():
    def card(t, lbs, foot):
        l = ''.join(f'<span class="lbl2" style="background:{b};color:{f}">{x}</span>' for x,b,f in lbs)
        return f'<div class="kcard"><div class="t">{t}</div><div class="lbs">{l}</div><div class="ft2">{foot}</div></div>'
    MOB=('mobile','rgba(167,139,250,.16)','#c4b5fd'); BRD=('board','rgba(76,195,138,.14)','#86e0b3'); AGT=('agents','rgba(106,167,255,.16)','#9cc3ff'); SET=('settings','rgba(255,255,255,.08)','#c9c9cd')
    col = ''.join([
      card('Board columns swipe one at a time',[MOB,BRD],f'{glyph("Codex",18)}<span class="shimmer" style="font-weight:500">Codex is working</span><span style="margin-left:auto">Fri</span>'),
      card('Settings as a grouped list',[MOB,SET],f'{glyph("Copilot",18)}<span>Copilot · PR #268</span><span style="margin-left:auto">Mon</span>'),
      card('Peek tap feedback',[BRD],f'{glyph("Cursor",18)}<span>Cursor</span><span style="margin-left:auto">Today</span>'),
      card('Needs me badge counts reminders',[AGT],f'<span class="avatar" style="width:18px;height:18px;font-size:9px">A</span><span>Akash</span>'),
    ])
    body = f'''
<div class="toprow">{avatar()}<div class="rr">{rb('filter',18)}{rb('plus',20)}</div></div>
<div class="hdr" style="display:flex;align-items:center;gap:8px"><h1>Ensemble board</h1><span style="color:var(--mu)">{ic('chev-d',18,2.2)}</span></div>
<div style="position:absolute;top:164px;left:20px;right:0;display:flex;gap:8px;z-index:20;overflow:hidden">
<span class="tp">Proposed <span style="color:var(--mu2)">9</span></span><span class="tp">To do <span style="color:var(--mu2)">12</span></span><span class="tp on">In progress <span style="opacity:.55">7</span></span><span class="tp">Done <span style="color:var(--mu2)">19</span></span></div>
<div class="content" style="top:214px;padding:0 0 0 20px;display:flex;gap:12px">
<div style="width:325px;flex:none">{col}</div>
<div style="width:325px;flex:none;opacity:.45">{card('Morning brief at 07:30',[('routines','rgba(245,165,36,.14)','#f5c26b')],'Done')}{card('Fix composer overlap',[MOB],'Done')}</div>
</div>
<div style="position:absolute;bottom:100px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:31"><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i><i style="width:18px;height:6px;border-radius:3px;background:var(--tx)"></i><i style="width:6px;height:6px;border-radius:3px;background:var(--s3)"></i></div>
<div class="fade" style="height:200px"></div>
{tabbar2('pages')}'''
    return page2(body)

# ---------------- MORE / RUNS / ROUTINES / METRICS / RECAP / FILES ----------------
def more():
    def r(i, t, s, opt=False):
        o = '<span class="prc" style="margin-left:6px">Optional</span>' if opt else ''
        return f'<div class="crow"><div class="ibox">{ic(i,18,1.8)}</div><div class="tx"><div class="t" style="display:flex;align-items:center">{t}{o}</div><div class="s">{s}</div></div>{ic("chev-r",16,2.2,'class="ic chev"')}</div>'
    c = f'''
<div class="card" style="margin-top:6px">{r('play','Runs','3 today · 1 stopped')}{r('clock','Routines','4 routines · next 08:00')}{r('chart','Metrics','38 runs this week')}</div>
<div class="ul">Optional</div>
<div class="card">{r('recap','Weekly recap','Week 49 is ready',True)}{r('files','Files','128 files · opens in iOS',True)}</div>
'''
    body = f'''
<div class="toprow">{avatar()}<div></div></div>
<div class="hdr"><h1>More</h1></div>
<div class="content" style="top:166px">{c}</div>
{tabbar2('more')}'''
    return page2(body)

def runs():
    def st(k):
        return {'ok':f'<div class="ok" style="width:20px;height:20px">{ic("check",12,2.6)}</div>',
                'run':ring('#6aa7ff'),
                'stop':f'<div style="width:20px;height:20px;border-radius:50%;border:1.5px solid var(--red);color:var(--red);display:flex;align-items:center;justify-content:center">{ic("x",11,2.6)}</div>'}[k]
    def r(k,t,s,m):
        return f'<div class="row" style="height:62px"><div class="st">{st(k)}</div><div class="tx"><div class="t">{t}</div><div class="s">{s}</div></div><div class="m">{m}</div></div>'
    c = f'''
<div class="tbpills" style="margin-top:2px"><span class="tp on">All</span><span class="tp">Agents</span><span class="tp">Routines</span><span class="tp">Cloud</span></div>
<div class="ul">Today</div>
{r('run','Summarise repo','Codex · 1m 19s · ensemble','21:12')}
{r('ok','Board columns swipe','Codex · 12m · <span class="g">+312</span> <span class="rd">−48</span>','19:40')}
{r('stop','Test reply working','Claude Code · stopped by you','18:05')}
{r('ok','Morning brief','Routine · 18s','08:00')}
<div class="ul">Yesterday</div>
{r('ok','Agent’s own cloud #265','Codex cloud · 6m · computer off','22:31')}
{r('ok','Settings grouped list','Copilot · 24m · <span class="g">+1,938</span> <span class="rd">−0</span>','16:02')}
'''
    body = f'''
<div class="toprow">{back()}<div class="rr">{rb('search')}</div></div>
<div class="hdr"><h1>Runs</h1></div>
<div class="content" style="top:166px">{c}</div>
<div class="fade" style="height:120px"></div>'''
    return page2(body)

def routines():
    def r(t, cad, last, on=True):
        return f'<div class="card" style="padding:15px 16px;margin-bottom:10px"><div style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div style="font-size:16px;font-weight:600">{t}</div><div style="font-size:13px;color:var(--mu);margin-top:2px">{cad}</div></div><div class="tog {"" if on else "off"}"></div></div><div style="font-size:13.5px;color:var(--tx2);margin-top:11px;padding-top:11px;border-top:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{last}</div></div>'
    c = f'''
{r('Morning brief','Daily · 08:00 IST','<span style="color:var(--mu2)">Today 08:00 ·</span> 4 tasks due, #271 checks passed')}
{r('Friday board tidy','Weekly · Fri 17:00','<span style="color:var(--mu2)">Last Fri ·</span> moved 6 cards to Done')}
{r('Plan my week','Weekly · Mon 09:00','<span style="color:var(--mu2)">Mon ·</span> 3 priorities, 2 agent hand-offs')}
{r('Inbox digest','Paused','<span style="color:var(--mu2)">Paused since 28 Nov</span>',False)}
<div style="text-align:center;font-size:12.5px;color:var(--mu2);margin-top:8px">4 of 50 routines</div>
'''
    body = f'''
<div class="toprow">{back()}<div class="rr">{rb('plus',20)}</div></div>
<div class="hdr"><h1>Routines</h1></div>
<div class="content" style="top:166px">{c}</div>'''
    return page2(body)

def routine_detail():
    c = f'''
<div style="display:flex;gap:8px;margin-top:2px"><span class="tp">{ic('clock',14,2)}Daily · 08:00 IST</span><span class="tp" style="color:var(--green)">● On</span></div>
<div style="font-size:13.5px;color:var(--mu);margin:10px 2px 0">Next run tomorrow at 08:00</div>
<div class="btns" style="margin-top:16px"><span class="pill w lg" style="flex:1">{ic('play',16,2)}Run now</span><span class="pill lg" style="flex:1">Edit</span><span class="pill lg" style="width:44px;padding:0">{ic('pause',17,2.2)}</span></div>
<div class="ul">Instruction</div>
<div class="card" style="padding:14px 16px;font-size:14.5px;line-height:1.5;color:var(--tx2)">Summarise what’s due today on my boards, what my agents finished overnight, and anything that needs me.</div>
<div class="ul amber">Waiting for Apply</div>
<div class="card crow" style="border-color:rgba(245,165,36,.2)"><div class="tx"><div class="t" style="font-size:15px">Move 3 cards to Done</div><div class="s">Ensemble board</div></div><span class="pill w sm">Apply</span></div>
<div class="ul">Latest result <span class="n">Today 08:00</span></div>
<div class="card" style="padding:14px 16px;font-size:14.5px;line-height:1.55;color:var(--tx2)">4 tasks due today. Codex opened #271 and checks passed. 2 pinned tasks still in To do.</div>
<div class="card crow" style="margin-top:10px"><div class="tx"><div class="t" style="font-size:15px;font-weight:500">Open conversation</div></div>{ic('chev-r',16,2.2,'class="ic chev"')}</div>
'''
    body = f'''
<div class="toprow">{back()}<div class="rr">{rb('more',20)}</div></div>
<div class="hdr"><h1>Morning brief</h1></div>
<div class="content" style="top:166px">{c}</div>
<div class="fade" style="height:110px"></div>'''
    return page2(body)

def metrics():
    hs=[38,52,30,64,46,80,58]
    bars=''.join(f'<div class="{"hi" if i==6 else ""}" style="height:{h}%"></div>' for i,h in enumerate(hs))
    def ar(a,p):
        return f'<div style="display:flex;align-items:center;gap:12px;height:40px">{glyph(a,22)}<span style="width:90px;font-size:14.5px">{a}</span><div class="bar"><i style="width:{p}%;background:var(--tx2)"></i></div><span style="width:38px;text-align:right;font-size:13px;color:var(--mu)">{p}%</span></div>'
    c = f'''
<div class="seg2" style="margin-top:2px"><div class="on">7 days</div><div>30 days</div><div>90 days</div></div>
<div class="tiles" style="margin-top:14px"><div class="tile"><div class="lb" style="margin:0">Runs</div><div class="big" style="margin-top:6px">38</div></div><div class="tile"><div class="lb" style="margin:0">Agent time</div><div class="big" style="margin-top:6px">6h 12m</div></div></div>
<div class="tiles" style="margin-top:10px"><div class="tile"><div class="lb" style="margin:0">PRs opened</div><div class="big" style="margin-top:6px">11</div></div><div class="tile"><div class="lb" style="margin:0">Credits used</div><div class="big" style="margin-top:6px">1,240</div></div></div>
<div class="ul">Agent time per day</div>
<div class="card" style="padding:16px 14px 12px"><div class="bars">{bars}</div><div class="bxl"><span>F</span><span>S</span><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span></div></div>
<div class="ul">By agent</div>
<div class="card" style="padding:6px 16px">{ar('Codex',46)}{ar('Claude Code',28)}{ar('Cursor',16)}{ar('Copilot',10)}</div>
'''
    body = f'''
<div class="toprow">{back()}<div></div></div>
<div class="hdr"><h1>Metrics</h1></div>
<div class="content" style="top:166px">{c}</div>
<div class="fade" style="height:110px"></div>'''
    return page2(body)

def recap():
    def it(t, chip, s):
        return f'<div class="orow" style="min-height:54px"><span class="rdot" style="background:var(--purple)"></span><div class="tx"><div class="t" style="font-size:15px"><span class="nm">{t}</span><span class="prc">{chip}</span></div><div class="s">{s}</div></div></div>'
    c = f'''
<div class="card" style="padding:16px;margin-top:6px;font-size:15.5px;line-height:1.5;color:var(--tx)">A mobile-polish week. Agents shipped <b>11 PRs</b>, mostly board and settings fixes, and you cleared <b>23 tasks</b>.</div>
<div class="tiles" style="margin-top:10px"><div class="tile"><div class="big" style="margin:0">11</div><div class="lb">PRs merged</div></div><div class="tile"><div class="big" style="margin:0">23</div><div class="lb">Tasks done</div></div><div class="tile"><div class="big" style="margin:0">6h</div><div class="lb">Agent time</div></div></div>
<div class="ul">Shipped</div>
{it('Board columns swipe','#271','Codex · <span class="g">+312</span> <span class="rd">−48</span>')}
{it('Settings grouped list','#268','Copilot · <span class="g">+1,938</span> <span class="rd">−0</span>')}
{it('Label colours','#262','Cursor · <span class="g">+40</span> <span class="rd">−18</span>')}
<div class="ul">Next week</div>
<div class="card" style="padding:12px 16px;font-size:14.5px;line-height:1.6;color:var(--tx2)">Finish iPhone Agents tab spec · Peek tap feedback</div>
'''
    body = f'''
<div class="toprow">{back()}<div class="rr">{rb('share',18)}</div></div>
<div class="hdr"><h1>Week 49</h1><div class="sub">Weekly recap · 30 Nov – 6 Dec</div></div>
<div class="content" style="top:180px">{c}</div>
<div class="fade" style="height:110px"></div>'''
    return page2(body)

def fbadge(ext, size=36):
    m={'PDF':('#f0716b','#fff'),'PPTX':('#f59e42','#fff'),'PNG':('#6aa7ff','#fff'),'CSV':('#4cc38a','#fff'),'ZIP':('#85858d','#fff')}
    b,f=m[ext]
    return f'<span class="ft" style="width:{size}px;height:{size}px;border-radius:10px;background:{b}22;color:{b};font-size:{9 if size<40 else 11}px">{ext}</span>'

def files(sheet=True):
    def r(e,n,s):
        return f'<div class="crow" style="padding:11px 14px">{fbadge(e)}<div class="tx"><div class="t" style="font-size:15px;font-weight:500">{n}</div><div class="s">{s}</div></div><span style="color:var(--mu2)">{ic("more",18)}</span></div>'
    c = f'''
<div class="searchf" style="margin-top:2px">{ic('search',16,2)}Search files</div>
<div class="ul">Recent</div>
<div class="card">
{r('PDF','Q4-roadmap.pdf','2.4 MB · Ensemble board · today')}
{r('PPTX','Investor-update.pptx','8.1 MB · yesterday')}
{r('PNG','board-mobile.png','612 KB · from Codex')}
{r('CSV','agent-usage-nov.csv','48 KB · 28 Nov')}
{r('ZIP','export-pages.zip','14 MB · 21 Nov')}
</div>'''
    sh = f'''
<div class="dim" style="background:rgba(0,0,0,.55)"></div>
<div class="asheet"><div class="grp">
<div class="hd">{fbadge('PDF',42)}<div><div style="font-size:15px;font-weight:600">Q4-roadmap.pdf</div><div style="font-size:13px;color:#a1a1a8;margin-top:2px">PDF · 2.4 MB</div></div></div>
<div class="it">Quick Look{ic('eye',22,1.8)}</div>
<div class="it">Open in Files{ic('folder',22,1.8)}</div>
<div class="it">Save to Files{ic('download',22,1.8)}</div>
<div class="it">Share…{ic('share',22,1.8)}</div>
</div><div class="cancel">Cancel</div></div>''' if sheet else ''
    body = f'''
<div class="toprow">{back()}<div class="rr">{rb('plus',20)}</div></div>
<div class="hdr"><h1>Files</h1></div>
<div class="content" style="top:166px">{c}</div>{sh}'''
    return page2(body)

# ---------------- SETTINGS ----------------
def avatar_sheet():
    base_inner = today().split('<div class="screen">',1)[1].rsplit('<div class="homeind">',1)[0]
    def r(i,t,v='',red=False):
        col = 'color:var(--red)' if red else ''
        return f'<div class="srow" style="{col}">{ic(i,20,1.8,'class="ic lead"' if not red else "")}<span class="k2">{t}</span><span class="v">{v}{"" if red else ic("chev-r",14,2.2)}</span></div>'
    sheet = f'''
<div class="dim"></div>
<div class="sheet" style="top:300px;padding:0 18px"><div class="grab"></div>
<div style="display:flex;align-items:center;gap:14px;margin:20px 2px 18px"><div class="avatar" style="width:54px;height:54px;font-size:21px">A</div><div><div style="font-size:19px;font-weight:700">Akash Sharma</div><div style="font-size:13.5px;color:var(--mu);margin-top:2px">Pro · 1,240 credits used this week</div></div></div>
<div class="card">{r('gear','Settings')}{r('cpu','Pair a computer','1 paired')}{r('bell','Notifications','Agents, routines')}</div>
<div class="card" style="margin-top:12px">{r('help','Help & feedback')}{r('logout','Sign out',red=True)}</div>
</div>'''
    return page2(base_inner + sheet)

def settings():
    def r(i,t,v=''):
        return f'<div class="srow">{ic(i,20,1.8,'class="ic lead"')}<span class="k2">{t}</span><span class="v">{v}{ic("chev-r",14,2.2)}</span></div>'
    c = f'''
<div class="searchf" style="margin-top:2px">{ic('search',16,2)}Search settings</div>
<div class="ul">Personal</div>
<div class="card">{r('person','Account','Akash Sharma')}{r('moon','Appearance','Dark')}{r('bell','Notifications','Quiet 23:00–07:00')}</div>
<div class="ul">AI</div>
<div class="card">{r('sparkle','Assistant','gpt-6.1-sol')}{r('agents','Agents','Ask before run')}</div>
<div class="ul">Workspace</div>
<div class="card">{r('cpu','Computers','HomeServer')}{r('link','Connections','GitHub, Google')}{r('user2','Spaces & sharing')}{r('db','Data & export')}</div>
'''
    body = f'''
<div class="toprow">{back()}<div></div></div>
<div class="hdr"><h1>Settings</h1></div>
<div class="content" style="top:166px">{c}</div>
<div class="fade" style="height:100px"></div>'''
    return page2(body)

SCREENS = [
 ('agents','v2-a1-agents-home', agents_home, 852, 'Agents home', 'Orca-style groups: Needs you, Pinned, Active, Done; PR chips, repo · branch.'),
 ('agents','v2-a2-thread-chat', thread_chat, 852, 'Thread · Chat', 'Chat / Terminal / Changes tabs; Allow prompt; Steer + Stop.'),
 ('agents','v2-a3-thread-terminal', thread_term, 852, 'Thread · Terminal', 'Optional raw output view, status line, key row.'),
 ('agents','v2-a4-changes-modal', changes_modal, 852, 'Changes modal', 'Cursor-style collapsible files, diff, Accept / Reject.'),
 ('agents','v2-a5-new-thread-sheet', new_thread_sheet, 852, 'New thread sheet', 'Orca create-workspace sheet: repo, name, agent, mode.'),
 ('today','v2-t1-today', today, 852, 'Today', 'Stat tiles, Needs you, brief, resume, computer.'),
 ('today','v2-t1b-today-full-scroll', lambda: today(1330), 1330, 'Today (full scroll)', 'Adds usage bars and quick actions below the fold.'),
 ('pages','v2-p1-pages-list', pages_list, 852, 'Pages', 'Notion-style tree with emoji icons, favourites, nesting.'),
 ('pages','v2-p2-page-doc', page_doc, 852, 'Page / task', 'Icon, title, database properties, blocks, Hand off.'),
 ('pages','v2-p3-board', board, 852, 'Board', 'One column per swipe, column pills, agent-claimed card.'),
 ('more','v2-m0-more', more, 852, 'More', 'Runs, Routines, Metrics; optional Recap and Files.'),
 ('more','v2-r1-runs', runs, 852, 'Runs', 'Every agent, routine and cloud run with status.'),
 ('more','v2-ro1-routines', routines, 852, 'Routines', 'Cards with cadence, toggle and latest result.'),
 ('more','v2-ro2-routine-detail', routine_detail, 852, 'Routine detail', 'Run now, edit, pause; Apply queue; latest result.'),
 ('more','v2-me1-metrics', metrics, 852, 'Metrics', 'Low priority: tiles, daily bars, by-agent split.'),
 ('more','v2-w1-weekly-recap', recap, 852, 'Weekly recap', 'Optional: summary, stats, shipped PRs.'),
 ('more','v2-f1-files-action-sheet', files, 852, 'Files', 'Optional: tap opens a native action sheet, no in-app viewer.'),
 ('settings','v2-s1-avatar-sheet', avatar_sheet, 852, 'Avatar sheet', 'From the avatar on any tab: Settings, Pair a computer.'),
 ('settings','v2-s2-settings', settings, 852, 'Settings', 'Grouped list with search; replaces the web tab row.'),
]

if __name__ == '__main__':
    os.makedirs(f'{ROOT}/html', exist_ok=True)
    for g,n,fn,h,t,d in SCREENS:
        open(f'{ROOT}/html/{n}.html','w').write(fn())
    print('built', len(SCREENS))
