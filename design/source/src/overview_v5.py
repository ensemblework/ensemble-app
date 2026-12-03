import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_v5 import SCREENS, ROOT
from PIL import Image, ImageDraw, ImageFont
F=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''), s)
rows=[
 ('1  Chats, search and a node chat',['n1-chats','n2-search','n3a','n3b','n3g-native']),
 ('2  Message actions, reply, empty chat',['n3c','n3d','n3e','n3f','n4-empty']),
 ('3  Create a node, and the node profile',['n6a','n6b','n6c','n7-node-profile']),
 ('4  Crew chat, profile and members',['n8-crew-chat','n9a-crew-profile','n9b-crew-edit','n9c-crew-members','n9e-member']),
 ('5  Create crew, and the Node tab live in the bar',['n10a-create-crew','n10b-create-crew-nodes','n10d-create-crew-templates','agents-home-node-live','today-node-live']),
]
def find(k):
    for g,n,t,fn,h,d in SCREENS:
        if k in n: return n,t
    raise KeyError(k)
S=.38; pad=26; gap=20; labh=30; capH=22
imgs=[[ (Image.open(f'{ROOT}/png/{find(k)[0]}.png'),find(k)[1]) for k in r[1]] for r in rows]
cw=int(393*3*S)
W=pad*2+5*cw+4*gap
rowh=[int(max(i.height for i,_ in r)*S)+capH+labh+16 for r in imgs]
H=pad*2+100+sum(rowh)
c=Image.new('RGB',(W,H),(28,28,32)); d=ImageDraw.Draw(c)
d.text((pad,pad),'Ensemble iPhone  ·  v5  ·  Node tab (Grok Bot style)',font=F(30,True),fill=(255,255,255))
d.text((pad,pad+42),'PDFs open with the iPhone share menu, not in-app. No “What are we working on?” page: tap a chat, or + to Create.',font=F(16),fill=(170,170,176))
d.text((pad,pad+64),'Create is Node / Crew only (no Room). Crew fields match the live site. Node profile follows the same pattern; its rows are still inferred.',font=F(16),fill=(170,170,176))
y=pad+100
for (lab,_),r,rh in zip(rows,imgs,rowh):
    d.text((pad,y),lab,font=F(19,True),fill=(255,170,90)); yy=y+labh
    x=pad
    for im,t in r:
        im=im.resize((cw,int(im.height*S)),Image.LANCZOS); c.paste(im,(x,yy))
        d.text((x,yy+im.height+6),t[:42],font=F(14),fill=(200,200,206)); x+=cw+gap
    y+=rh
c.save(f'{ROOT}/png/v5-00-overview.png'); print(c.size)
