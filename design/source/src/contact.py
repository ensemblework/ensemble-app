import sys
from PIL import Image
files=sys.argv[2:]; out=sys.argv[1]
ims=[Image.open(f) for f in files]
s=0.5
ims=[i.resize((int(i.width*s),int(i.height*s))) for i in ims]
W=sum(i.width for i in ims)+20*(len(ims)+1); H=max(i.height for i in ims)+40
c=Image.new('RGB',(W,H),(60,60,66)); x=20
for i in ims: c.paste(i,(x,20)); x+=i.width+20
c.save(out)
