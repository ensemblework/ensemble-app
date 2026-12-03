import os, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ICONS = {
     'chev-r': '<path d="M9 5l7 7-7 7"/>',
     'chev-l': '<path d="M15 5l-7 7 7 7"/>',
     'chev-d': '<path d="M5 9l7 7 7-7"/>',
     'chev-ud': '<path d="M8 10l4-4 4 4M8 14l4 4 4-4"/>',
     'plus': '<path d="M12 5v14M5 12h14"/>',
     'x': '<path d="M6 6l12 12M18 6L6 18"/>',
     'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
     'mic': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
     'compose': '<path d="M12 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-6"/><path d="M17.5 3.5a2 2 0 013 3L12 15l-4 1 1-4z"/>',
     'more': '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
     'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
     'agents': '<rect x="3" y="4.5" width="18" height="15" rx="4"/><path d="M7.5 10l3 2.5-3 2.5M13 15h3.5"/>',
     'node': '<circle cx="6" cy="6.5" r="2.5"/><circle cx="18" cy="8.5" r="2.5"/><circle cx="10.5" cy="18" r="2.5"/><path d="M8.3 7l7.3 1M7.2 8.7l2.3 6.9M16.6 10.7l-4.4 5.3"/>',
     'pages': '<path d="M7 3.5h7l4 4V19a1.5 1.5 0 01-1.5 1.5h-9.5A1.5 1.5 0 015.5 19V5A1.5 1.5 0 017 3.5z"/><path d="M13.5 3.5V8H18M8.5 12.5h7M8.5 16h5"/>',
     'grid': '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
     'pr': '<circle cx="6" cy="5.5" r="2.2"/><circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="18.5" r="2.2"/><path d="M6 8v8M18 16V9.5a3 3 0 00-3-3h-3m0 0l2.5-2.5M12 6.5L14.5 9"/>',
     'branch': '<circle cx="6" cy="5.5" r="2.2"/><circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="8.5" r="2.2"/><path d="M6 8v8M18 10.7c0 4-6 3-12 6"/>',
     'stop': '<rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none"/>',
     'arrow-up': '<path d="M12 19V5M6 11l6-6 6 6"/>',
     'steps': '<path d="M5 7h14M5 12h14M5 17h9"/>',
     'folder': '<path d="M3.5 7.5A2 2 0 015.5 5.5H10l2 2.5h6.5a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>',
     'cpu': '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/>',
     'bolt': '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
     'updown': '<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>',
     'undo': '<path d="M9 8L4.5 12.5 9 17M5 12.5h9a5 5 0 010 10"/>',
     'dots-more': '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" stroke-linecap="round"/>',
     'target': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
     'phone': '<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M11 17.5h2"/>',
     'columns': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
     'compass': '<circle cx="12" cy="12" r="8"/><path d="M14.8 9.2l-1.6 4.2-4.2 1.6 1.6-4.2z"/>',
     'puzzle': '<path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/>',
     'repeat': '<path d="M17 6.2A6.5 6.5 0 006.4 8M7.2 4.2L4.6 8l3.2.6"/><path d="M7 17.8A6.5 6.5 0 0017.6 16M16.8 19.8l2.6-3.8-3.2-.6"/>',
     'book': '<path d="M12 6.5C10.5 5 8.2 4.5 5 4.5v13c3.2 0 5.5.6 7 2 1.5-1.4 3.8-2 7-2v-13c-3.2 0-5.5.5-7 2z"/><path d="M12 6.5v13"/>',
     'plane': '<path d="M4.5 12L19 6.2l-5.2 12.2-2.3-5z"/><path d="M11.5 13.4l3-3"/>',
}
def ic(name, size=20, sw=1.8, extra=""):
    P = ICONS
    return f'<svg class="ic" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" {extra}>{P[name]}</svg>'

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#000;--s1:#141416;--s2:#1e1e21;--s3:#2a2a2e;--line:rgba(255,255,255,.07);--tx:#f4f4f5;--tx2:#c9c9cd;--mu:#85858d;--mu2:#5d5d64;
--green:#4cc38a;--red:#f0716b;--amber:#f5a524;--blue:#6aa7ff;--purple:#a78bfa}
html,body{background:#000}
body{width:393px;height:852px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display",Inter,"Helvetica Neue",Arial,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:-.011em}
.screen{position:relative;width:393px;height:852px;background:var(--bg);overflow:hidden}
.mono{font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;letter-spacing:0}
.ic{flex:none;display:block}
/* status bar */
.status{position:absolute;top:0;left:0;right:0;height:54px;display:flex;justify-content:space-between;align-items:center;padding:6px 34px 0 46px;z-index:50;font-weight:600;font-size:16.5px}
.island{position:absolute;top:11px;left:50%;transform:translateX(-50%);width:124px;height:36px;border-radius:20px;background:#000;z-index:60;box-shadow:0 0 0 1px rgba(255,255,255,.04)}
.status .r{display:flex;gap:6px;align-items:center}
.homeind{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:138px;height:5px;border-radius:3px;background:#f4f4f5;z-index:70}
/* top bar */
.topbar{position:absolute;top:56px;left:0;right:0;height:44px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;z-index:20}
.rbtn{width:40px;height:40px;border-radius:50%;background:var(--s1);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;color:var(--tx)}
.avatar{width:40px;height:40px;border-radius:50%;background:linear-gradient(145deg,#3a3a40,#1c1c20);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px}
.titlerow{position:absolute;top:110px;left:20px;right:20px;display:flex;justify-content:space-between;align-items:center;height:44px;z-index:20}
h1{font-size:31px;font-weight:700;letter-spacing:-.03em}
.chip{display:flex;align-items:center;gap:7px;height:32px;padding:0 11px 0 12px;border-radius:16px;background:var(--s1);border:1px solid var(--line);font-size:13px;color:var(--tx2);font-weight:500}
.dot{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px rgba(76,195,138,.16)}
.chip .ic{color:var(--mu)}
.scroll{position:absolute;top:168px;left:0;right:0;bottom:0;padding:0 20px;overflow:hidden}
.sec{display:flex;align-items:center;justify-content:space-between;font-size:13px;color:var(--mu);font-weight:500;margin:22px 0 8px;padding:0 2px}
.sec:first-child{margin-top:6px}
.sec .l{display:flex;align-items:center;gap:7px}
.sec .n{color:var(--mu2)}
.sec.amber{color:var(--amber)}
.sec.amber .n{color:rgba(245,165,36,.6)}
.adot{width:7px;height:7px;border-radius:50%;background:var(--amber)}
.row{display:flex;align-items:center;gap:13px;height:60px;padding:0 2px}
.row .st{width:22px;height:22px;display:flex;align-items:center;justify-content:center;flex:none}
.row .tx{flex:1;min-width:0}
.row .t{font-size:16px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .s{font-size:13px;color:var(--mu);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .m{font-size:12.5px;color:var(--mu2);flex:none}
.nlist{padding:0 14px 0 12px}.nrow{height:auto;min-height:66px;padding:12px 2px}.nrow .t{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}.nrow+.nrow{border-top:1px solid var(--line)}.nrow .tx{padding-right:2px}.pill.sm{height:32px;padding:0 14px;font-size:13.5px}
.g{color:var(--green)}.rd{color:var(--red)}
.card{background:var(--s1);border:1px solid var(--line);border-radius:22px}
.need{padding:15px 16px 14px;margin-bottom:10px}
.need .hd{display:flex;gap:11px;align-items:flex-start}
.need .t{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.need .s{font-size:12.5px;color:var(--mu);margin-top:2px}
.need .q{font-size:14.5px;color:var(--tx2);margin:11px 0 12px 0;line-height:1.35}
.code{font-family:ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;font-size:12.5px;letter-spacing:0;background:var(--s2);padding:2px 6px;border-radius:6px;color:var(--tx)}
.btns{display:flex;gap:8px}
.pill{height:34px;padding:0 15px;border-radius:17px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-size:14px;font-weight:600;background:var(--s2);color:var(--tx);white-space:nowrap}
.pill.w{background:#f4f4f5;color:#0a0a0a}
.pill.lg{height:44px;border-radius:22px;font-size:15px;padding:0 20px}
.pill.ghost{background:transparent;border:1px solid var(--s3);color:var(--tx2)}
/* composer + tab bar */
.fade{position:absolute;left:0;right:0;bottom:0;height:240px;background:linear-gradient(180deg,rgba(0,0,0,0),#000 62%);z-index:10;pointer-events:none}
.composer{position:absolute;left:14px;right:14px;bottom:100px;height:54px;border-radius:27px;background:rgba(28,28,31,.92);border:1px solid rgba(255,255,255,.09);box-shadow:0 8px 30px rgba(0,0,0,.6);display:flex;align-items:center;padding:0 8px;gap:8px;z-index:30;backdrop-filter:blur(20px)}
.composer.low{bottom:30px}
.composer .b{width:38px;height:38px;border-radius:50%;background:var(--s2);display:flex;align-items:center;justify-content:center;color:var(--tx2);flex:none}
.composer .ph{flex:1;font-size:16px;color:var(--mu)}
.composer .b.w{background:#f4f4f5;color:#0a0a0a}
.tabbar{position:absolute;left:0;right:0;bottom:0;height:88px;background:rgba(10,10,11,.94);border-top:1px solid var(--line);display:flex;padding:9px 6px 0;z-index:40}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;font-weight:500;color:var(--mu2);position:relative}
.tab.on{color:var(--tx)}
.tab .badge{position:absolute;top:-3px;left:calc(50% + 6px);min-width:17px;height:17px;border-radius:9px;background:var(--amber);color:#1a1100;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 5px;border:2px solid #0a0a0b;box-sizing:content-box;margin-left:-1px}
/* thread */
.nav{position:absolute;top:56px;left:0;right:0;height:48px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;z-index:20}
.nav .mid{text-align:center}
.nav .mid .a{font-size:16px;font-weight:600}
.nav .mid .b{font-size:12px;color:var(--mu);margin-top:1px;display:flex;gap:6px;align-items:center;justify-content:center}
.body{position:absolute;top:116px;left:0;right:0;bottom:0;padding:6px 20px;overflow:hidden}
.bubble{margin-left:auto;width:max-content;max-width:78%;background:var(--s2);border-radius:20px;padding:10px 15px;font-size:16px;line-height:1.35}
.muted-line{font-size:13px;color:var(--mu);display:flex;align-items:center;gap:5px}
.steps{background:var(--s1);border:1px solid var(--line);border-radius:18px;padding:0 14px}
.steps .h{height:46px;display:flex;align-items:center;gap:10px;font-size:14px;color:var(--tx2)}
.steps .h .ic{color:var(--mu)}
.steps .h span.mu{color:var(--mu);flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.steps .cur{height:40px;border-top:1px solid var(--line);display:flex;align-items:center;gap:10px;font-size:13.5px;color:var(--mu)}
.shimmer{background:linear-gradient(90deg,#6b6b73 0%,#fff 45%,#6b6b73 90%);-webkit-background-clip:text;color:transparent}
.prose{font-size:15.5px;line-height:1.52;color:var(--tx);}
.prose p+p{margin-top:11px}
.prose b{font-weight:600}
.caret{display:inline-block;width:8px;height:16px;background:var(--tx);border-radius:2px;vertical-align:-2px;margin-left:2px}
.ask{padding:16px;border-radius:24px;background:var(--s1);border:1px solid rgba(245,165,36,.32);box-shadow:0 0 0 4px rgba(245,165,36,.05)}
.ask .h{display:flex;gap:9px;align-items:center;font-size:15px;font-weight:600}
.ask .cmd{margin:12px 0 4px;background:#0b0b0c;border:1px solid var(--line);border-radius:12px;padding:11px 13px;font-size:12.5px;color:var(--tx);line-height:1.45}
.ask .cmd .p{color:var(--mu2)}
.ask .wd{font-size:12.5px;color:var(--mu);margin:8px 2px 14px}
.ask .btns .pill{flex:1;height:44px;border-radius:22px;font-size:15px}
.ask .always{text-align:center;font-size:13px;color:var(--mu);margin-top:12px}
/* changes */
.bigtitle{padding:6px 22px 0}
.bigtitle .n{font-size:31px;font-weight:700;letter-spacing:-.03em}
.bigtitle .sub{font-size:14px;color:var(--mu);margin-top:3px;display:flex;align-items:center;gap:6px}
.prog{height:3px;border-radius:2px;background:var(--s2);margin:18px 22px 6px;overflow:hidden}
.prog i{display:block;height:100%;width:30%;background:var(--green);border-radius:2px}
.files{margin:14px 20px 0;padding:4px 0}
.file{display:flex;align-items:center;gap:12px;height:66px;padding:0 16px;position:relative}
.file+.file:before{content:"";position:absolute;top:0;left:50px;right:16px;height:1px;background:var(--line)}
.file .tx{flex:1;min-width:0}
.file .t{font-size:15.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.file .s{font-size:12.5px;color:var(--mu);margin-top:2px;white-space:nowrap}
.file .c{font-size:13px;font-weight:500;white-space:nowrap}
.ok{width:20px;height:20px;border-radius:50%;border:1.5px solid var(--green);color:var(--green);display:flex;align-items:center;justify-content:center}
.pend{width:20px;height:20px;border-radius:50%;border:1.5px solid var(--s3)}
.half{width:20px;height:20px;border-radius:50%;border:1.5px solid var(--amber);background:conic-gradient(var(--amber) 0 50%,transparent 0)}
.cimsg{text-align:center;font-size:12.5px;color:var(--mu2);margin:22px 0}
.float{position:absolute;left:0;right:0;bottom:34px;display:flex;justify-content:center;gap:10px;z-index:30}
.float .pill{height:48px;border-radius:24px;padding:0 22px;font-size:15px;box-shadow:0 10px 30px rgba(0,0,0,.6)}
.float .pill.dk{background:#1e1e21;border:1px solid rgba(255,255,255,.09)}
.float .pill .pn{font-weight:500;opacity:.75;font-size:13.5px}
/* diff */
.diff{margin:0 12px;border-radius:16px;overflow:hidden;background:var(--s1);border:1px solid var(--line)}
.dh{padding:9px 14px;font-size:11.5px;color:var(--mu);background:#0d0d0e;border-bottom:1px solid var(--line)}
.dl{display:flex;font-size:11.4px;line-height:20px;white-space:pre}
.dl .no{width:34px;text-align:right;padding-right:9px;color:var(--mu2);flex:none;user-select:none}
.dl .sg{width:14px;flex:none;color:var(--mu2)}
.dl.add{background:rgba(76,195,138,.13)}.dl.add .no,.dl.add .sg{color:#4cc38a}
.dl.del{background:rgba(240,113,107,.13)}.dl.del .no,.dl.del .sg{color:#f0716b}
.dl .cd{color:var(--tx2)}
.k{color:#c69cf5}.s2{color:#8fd3a8}.f{color:#7fb7ff}.cm{color:#6e6e76}
.chbar{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 8px 14px;background:#0d0d0e;border-top:1px solid var(--line)}
.chbar .l{font-size:12.5px;color:var(--mu)}
.chbar .pill{height:30px;font-size:13px;padding:0 13px;border-radius:15px}
.chbar .pill.rj{color:var(--red);background:rgba(240,113,107,.12)}
.chbar .pill.ac{background:rgba(76,195,138,.16);color:var(--green)}
.gap{margin:10px auto;width:max-content;font-size:12px;color:var(--mu);padding:5px 12px;background:var(--s1);border-radius:13px;display:flex;align-items:center;gap:6px}
.accepted{margin:0 12px;display:flex;align-items:center;gap:10px;padding:0 14px;height:48px;border-radius:16px;background:var(--s1);border:1px solid var(--line);font-size:13.5px;color:var(--mu)}
.accepted .ok{width:18px;height:18px}
/* sheet */
.dim{position:absolute;inset:0;background:rgba(0,0,0,.62);z-index:80}
.sheet{position:absolute;left:0;right:0;bottom:0;top:96px;background:#0f0f11;border-radius:34px 34px 0 0;border-top:1px solid rgba(255,255,255,.1);z-index:90;padding:0 18px}
.grab{width:38px;height:5px;border-radius:3px;background:var(--s3);margin:8px auto 0}
.sh{display:flex;align-items:center;justify-content:space-between;height:58px}
.sh .rbtn{width:36px;height:36px;background:var(--s2)}
.sh .tt{font-size:17px;font-weight:600}
.prompt{background:var(--s1);border:1px solid var(--line);border-radius:22px;height:108px;padding:15px 16px;font-size:17px;color:var(--mu);position:relative}
.prompt .cr{display:inline-block;width:2px;height:20px;background:var(--blue);vertical-align:-4px;margin-right:2px}
.prompt .at{position:absolute;left:12px;bottom:10px;width:32px;height:32px;border-radius:50%;background:var(--s2);display:flex;align-items:center;justify-content:center;color:var(--tx2)}
.agentrow{display:flex;gap:8px;margin:14px -18px 0;padding:0 18px;overflow:hidden}
.ac{height:38px;padding:0 14px;border-radius:19px;border:1px solid var(--s3);display:flex;align-items:center;gap:8px;font-size:14px;font-weight:500;color:var(--tx2);white-space:nowrap}
.ac.on{background:#f4f4f5;color:#0a0a0a;border-color:#f4f4f5}
.ac i{width:8px;height:8px;border-radius:50%;display:block}
.list{margin-top:14px;padding:2px 0}
.lr{display:flex;align-items:center;gap:12px;height:52px;padding:0 16px;position:relative;font-size:15.5px}
.lr+.lr:before{content:"";position:absolute;top:0;left:46px;right:0;height:1px;background:var(--line)}
.lr .ic.lead{color:var(--mu)}
.lr .k2{flex:1;color:var(--tx2)}
.lr .v{color:var(--tx);display:flex;align-items:center;gap:6px;font-weight:500;font-size:15px}
.lr .v .ic{color:var(--mu2)}
.lab{font-size:13px;color:var(--mu);font-weight:500;margin:20px 2px 8px}
.seg{display:flex;background:var(--s1);border:1px solid var(--line);border-radius:16px;padding:3px;height:44px}
.seg div{flex:1;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:500;color:var(--mu);border-radius:13px;white-space:nowrap}
.seg .on{background:var(--s3);color:var(--tx)}
.hint{font-size:13px;color:var(--mu);margin:10px 4px 0;line-height:1.4}
.start{position:absolute;left:18px;right:18px;bottom:34px;height:54px;border-radius:27px;background:#f4f4f5;color:#0a0a0a;font-weight:600;font-size:16.5px;display:flex;align-items:center;justify-content:center;gap:8px}
"""

def statusbar():
    return '''<div class="island"></div><div class="status"><span>9:41</span><span class="r">
<svg width="19" height="12" viewBox="0 0 19 12" fill="#f4f4f5"><rect x="0" y="8" width="3.2" height="4" rx="1"/><rect x="5" y="5.5" width="3.2" height="6.5" rx="1"/><rect x="10" y="3" width="3.2" height="9" rx="1"/><rect x="15" y="0" width="3.2" height="12" rx="1"/></svg>
<svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="#f4f4f5" stroke-width="1.9" stroke-linecap="round"><path d="M1.2 4.2a10 10 0 0114.6 0M3.8 7a6.3 6.3 0 019.4 0"/><circle cx="8.5" cy="10" r="1.3" fill="#f4f4f5" stroke="none"/></svg>
<svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".5" y=".5" width="23" height="12" rx="3.8" stroke="#f4f4f5" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="#f4f4f5"/><path d="M25 4.5v4c.9-.3 1.5-1.2 1.5-2s-.6-1.7-1.5-2z" fill="#f4f4f5" opacity=".45"/></svg>
</span></div>'''

def tabbar(active='agents'):
    tabs=[('today','Today','sun'),('agents','Agents','agents'),('node','Node','node'),('pages','Pages','pages'),('more','More','grid')]
    out=''
    for k,l,i in tabs:
        b = '<span class="badge">2</span>' if k=='agents' else ''
        out+=f'<div class="tab {"on" if k==active else ""}">{ic(i,26,1.7)}{b}<span>{l}</span></div>'
    return f'<div class="tabbar">{out}</div>'

def page(body):
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="screen">{statusbar()}{body}<div class="homeind"></div></div></body></html>'

def ring(color, arc=True):
    return f'<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7.5" stroke="{color}" opacity=".22"/><path d="M10 2.5a7.5 7.5 0 017.5 7.5" stroke="{color}"/></svg>'

def home_body():
    need = f'''
<div class="sec amber"><span class="l"><span class="adot"></span>Needs you</span><span class="n">2</span></div>
<div class="card nlist">
<div class="row nrow"><div class="st"><span class="adot" style="width:9px;height:9px"></span></div><div class="tx"><div class="t">Test reply working</div><div class="s">Claude Code · needs permission</div></div><span class="pill w sm">Allow</span></div>
<div class="row nrow"><div class="st"><span class="adot" style="width:9px;height:9px"></span></div><div class="tx"><div class="t">#265 run a task in the agent’s own cloud</div><div class="s">Codex · has a question</div></div><span class="pill sm">Reply</span></div>
</div>
'''
    rows = f'''
<div class="sec"><span class="l">Working</span><span class="n">1</span></div>
<div class="row"><div class="st">{ring('#6aa7ff')}</div><div class="tx"><div class="t">Summarise repo</div><div class="s">Codex · Reading docs/16_CODE_TAB.md</div></div><div class="m">now</div></div>
<div class="sec"><span class="l">In review</span><span class="n">2</span></div>
<div class="row"><div class="st" style="color:var(--purple)">{ic('pr',20,1.8)}</div><div class="tx"><div class="t">Board columns: swipe one at a time</div><div class="s">Checks passed · <span class="g">+312</span> <span class="rd">−48</span> · ensemble</div></div><div class="m">1h</div></div>
<div class="row"><div class="st" style="color:var(--purple)">{ic('pr',20,1.8)}</div><div class="tx"><div class="t">Settings as a grouped list</div><div class="s">Checks running · <span class="g">+1,938</span> <span class="rd">−0</span> · ensemble</div></div><div class="m">3h</div></div>
<div class="sec"><span class="l">Done</span><span class="n">14</span></div>
<div class="row"><div class="st" style="color:var(--mu2)">{ic('check',18,2)}</div><div class="tx"><div class="t">Add Run now to routines</div><div class="s">Merged · <span class="g">+94</span> <span class="rd">−12</span> · ensemble</div></div><div class="m">Tue</div></div>
'''
    return f'''
<div class="topbar"><div class="avatar">A</div><div class="rbtn">{ic('compose',19)}</div></div>
<div class="titlerow"><h1>Agents</h1><div class="chip"><span class="dot"></span>Akash’s-HomeServer{ic('chev-d',14,2)}</div></div>
<div class="scroll">{need}{rows}</div>
<div class="fade"></div>
<div class="composer"><div class="b">{ic('plus',19)}</div><div class="ph">Ask an agent…</div><div class="b">{ic('mic',19)}</div></div>
{tabbar('agents')}'''

def thread_body():
    return f'''
<div class="nav"><div class="rbtn">{ic('chev-l',20,2)}</div>
<div class="mid"><div class="a">Summarise repo</div><div class="b"><span class="dot" style="background:var(--blue);box-shadow:0 0 0 3px rgba(106,167,255,.16);width:6px;height:6px"></span>Codex · gpt-6.1-sol</div></div>
<div class="rbtn">{ic('more',20)}</div></div>
<div class="body">
<div class="bubble">Summarise repo</div>
<div class="muted-line" style="margin-top:18px">Thought 4s {ic('chev-r',12,2)}</div>
<div class="steps" style="margin-top:12px">
 <div class="h">{ic('steps',17)}<span>6 steps</span><span class="mu">Read 5 files · Searched 2</span>{ic('chev-d',15,2)}</div>
 <div class="cur"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="7.5" stroke="#6aa7ff" opacity=".25"/><path d="M10 2.5a7.5 7.5 0 017.5 7.5" stroke="#6aa7ff"/></svg><span class="shimmer">Reading docs/16_CODE_TAB.md</span></div>
</div>
<div class="prose" style="margin-top:20px">
<p><b>Ensemble</b> is an AI notes app and workspace for tasks, pages, files and connected context. It lets you run your own coding agents on a paired computer.</p>
<p>The repo is a monorepo: the Hub web app, a desktop shell, a CLI and the editor bridge, all on one account. Agent threads live in the Code tab<span class="caret"></span></p>
</div>
<div class="ask" style="position:absolute;left:14px;right:14px;bottom:108px">
 <div class="h"><span style="color:var(--amber)">{ic('bolt',17,2)}</span>Allow Codex to run a command?</div>
 <div class="cmd mono"><span class="p">$ </span>pnpm install --frozen-lockfile</div>
 <div class="wd">in ~/code/ensemble</div>
 <div class="btns"><span class="pill">Don’t allow</span><span class="pill w">Allow</span></div>
 <div class="always">Always allow in this thread</div>
</div>
</div>
<div class="fade" style="height:130px"></div>
<div class="composer low"><div class="b">{ic('plus',19)}</div><div class="ph">Steer Codex…</div><div class="b w" style="width:42px;height:42px;margin-right:-4px">{ic('stop',22)}</div></div>
'''

def changes_body():
    def f(name, path, a, d, state, tag=''):
        st = {'ok':f'<div class="ok">{ic("check",12,2.6)}</div>','pend':'<div class="pend"></div>','half':'<div class="half"></div>'}[state]
        return f'<div class="file">{st}<div class="tx"><div class="t">{name}</div><div class="s">{path}{tag}</div></div><div class="c"><span class="g">+{a}</span> <span class="rd">−{d}</span></div></div>'
    files = ''.join([
      f('BoardColumn.tsx','components/board','84','12','ok'),
      f('BoardView.tsx','components/board','61','9','half'),
      f('useColumnSnap.ts','hooks · new','102','0','pend'),
      f('board.module.css','styles','48','27','pend'),
      f('board-columns.test.tsx','tests · new','17','0','pend'),
    ])
    return f'''
<div class="nav"><div class="rbtn">{ic('chev-l',20,2)}</div>
<div class="mid"><div class="a" style="font-size:15px;color:var(--mu);font-weight:500">Board columns: swipe…</div></div>
<div class="rbtn">{ic('more',20)}</div></div>
<div style="position:absolute;top:120px;left:0;right:0">
<div class="bigtitle"><div class="n">Changes <span style="color:var(--mu2);font-weight:600">5</span></div>
<div class="sub">{ic('branch',14,2)}feat/board-columns · <span class="g">+312</span> <span class="rd">−48</span></div></div>
<div class="prog"><i></i></div>
<div style="padding:0 22px;font-size:12.5px;color:var(--mu)">1 of 5 files reviewed</div>
<div class="card files">{files}</div>
<div class="cimsg">CI success on dca4b19</div>
</div>
<div class="fade" style="height:170px"></div>
<div class="float"><span class="pill dk w0" style="color:var(--tx)">Accept all</span><span class="pill w">{ic('pr',17,2)}Create PR</span></div>
'''

def dl(cls,no,code,sg=' '):
    return f'<div class="dl {cls}"><span class="no">{no}</span><span class="sg">{sg}</span><span class="cd">{code}</span></div>'

def diff_body():
    L = []
    L.append(dl('',34,'<span class="k">export function</span> <span class="f">BoardColumn</span>({ cards }) {'))
    L.append(dl('',35,'  <span class="k">const</span> ref = <span class="f">useRef</span>(<span class="k">null</span>)'))
    L.append(dl('del',36,'  <span class="k">return</span> &lt;div style={{ width: 280 }}&gt;','−'))
    L.append(dl('del',37,'    {cards.map(renderCard)}','−'))
    L.append(dl('add',36,'  <span class="k">return</span> (','+'))
    L.append(dl('add',37,'    &lt;section ref={ref} className={s.col}','+'))
    L.append(dl('add',38,'      data-snap=<span class="s2">"start"</span>&gt;','+'))
    L.append(dl('add',39,'      {cards.map(renderCard)}','+'))
    L.append(dl('add',40,'      &lt;ColumnFooter n={cards.length} /&gt;','+'))
    L.append(dl('',41,'    &lt;/section&gt;'))
    hunk1 = f'''<div class="diff"><div class="dh mono">@@ BoardColumn · line 34</div>{''.join(L)}
<div class="chbar"><span class="l">Change 1 of 2 · <span class="g">+5</span> <span class="rd">−2</span></span><span style="display:flex;gap:8px"><span class="pill rj">{ic('x',13,2.4)}Reject</span><span class="pill ac">{ic('check',13,2.6)}Accept</span></span></div></div>'''
    L2 = ''.join([
      dl('',58,'  <span class="k">const</span> onSwipe = <span class="f">useColumnSnap</span>(ref)'),
      dl('add',59,'  <span class="f">useEffect</span>(() =&gt; onSwipe.attach(), [])','+'),
      dl('',60,'  ...'),
    ])
    return f'''
<div class="nav"><div class="rbtn">{ic('chev-l',20,2)}</div>
<div class="mid"><div class="a">BoardColumn.tsx</div><div class="b">components/board · <span class="g">+84</span> <span class="rd">−12</span></div></div>
<div class="rbtn">{ic('updown',19,2)}</div></div>
<div style="position:absolute;top:118px;left:0;right:0">
<div style="padding:4px 22px 12px;display:flex;justify-content:space-between;font-size:12.5px;color:var(--mu)"><span>File 1 of 5</span><span>1 of 2 changes pending</span></div>
{hunk1}
<div class="gap">{ic('updown',13,2)}18 unchanged lines</div>
<div class="accepted"><div class="ok">{ic('check',11,2.8)}</div><span style="flex:1">Change 2 accepted · <span class="g">+1</span> <span class="rd">−0</span></span><span style="color:var(--tx2);display:flex;gap:5px;align-items:center;font-size:13px;font-weight:500">{ic('undo',13,2)}Undo</span></div>
</div>
<div class="fade" style="height:170px"></div>
<div class="float"><span class="pill dk" style="width:48px;padding:0">{ic('chev-r',19,2)}</span><span class="pill w">{ic('pr',17,2)}Commit &amp; open PR <span class="pn">· 2/5</span></span></div>
'''

def sheet_body():
    base = home_body()
    agents = [('Claude Code','#e08a63',False),('Codex','#f4f4f5',True),('Cursor','#8fb4ff',False),('Copilot','#a78bfa',False),('Gemini CLI','#7ad0c0',False)]
    chips = ''.join(f'<div class="ac {"on" if on else ""}"><i style="background:{c if not on else "#0a0a0a"}"></i>{n}</div>' for n,c,on in agents)
    sheet = f'''
<div class="dim"></div>
<div class="sheet"><div class="grab"></div>
<div class="sh"><div class="rbtn">{ic('x',17,2)}</div><div class="tt">New thread</div><div style="width:36px"></div></div>
<div class="prompt"><span class="cr"></span>What should the agent do?<div class="at">{ic('plus',17)}</div></div>
<div class="agentrow">{chips}</div>
<div class="card list" style="border-radius:22px">
 <div class="lr">{ic('agents',20,1.7,'class="ic lead"')}<span class="k2">Computer</span><span class="v"><span class="dot" style="margin-right:4px"></span>Akash’s-HomeServer</span></div>
 <div class="lr">{ic('cpu',20,1.7,'class="ic lead"')}<span class="k2">Model</span><span class="v">gpt-6.1-sol{ic('chev-ud',14,2)}</span></div>
 <div class="lr">{ic('grid',20,1.7,'class="ic lead"')}<span class="k2">Project</span><span class="v">ensemble{ic('chev-ud',14,2)}</span></div>
 <div class="lr">{ic('folder',20,1.7,'class="ic lead"')}<span class="k2">Folder</span><span class="v">~/code/ensemble{ic('chev-ud',14,2)}</span></div>
 <div class="lr">{ic('branch',20,1.7,'class="ic lead"')}<span class="k2">Branch</span><span class="v">main{ic('chev-ud',14,2)}</span></div>
</div>
<div class="lab">Run mode</div>
<div class="seg"><div class="on">Ask</div><div>Review only</div><div>Run unattended</div></div>
<div class="hint">Asks before each command or edit. Answer from your phone, or let it wait in Needs you.</div>
<div class="start">{ic('arrow-up',19,2.4)}Start thread</div>
<div class="hint" style="text-align:center;position:absolute;left:0;right:0;bottom:2px;display:none"></div>
</div>'''
    return base + sheet

if __name__ == '__main__':
  SCREENS = {
 '01-agents-home': home_body(),
 '02-live-thread': thread_body(),
 '03a-changes-list': changes_body(),
 '03b-diff-review': diff_body(),
 '04-new-thread-sheet': sheet_body(),
}
  os.makedirs(f'{ROOT}/html', exist_ok=True)
  for k,v in SCREENS.items():
    open(f'{ROOT}/html/{k}.html','w').write(page(v))
  print('ok')
