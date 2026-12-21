"""Render og-image.jpg for the countdown. Usage: python tools/make_og.py [year]
Default year = the year the countdown shows (Jan 1 keeps the greeting for the year that just began)."""
import datetime, os, sys, tempfile
from fontTools.ttLib import TTFont
t = datetime.date.today()
YEAR = int(sys.argv[1]) if len(sys.argv) > 1 else (t.year if (t.month, t.day) == (1, 1) else t.year + 1)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
os.chdir(ROOT)
TMP = tempfile.mkdtemp()
f = TTFont('assets/fonts/montserrat-latin.woff2'); f.flavor = None; f.save(TMP + '/mont.ttf')
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
S=2; W,H=1200*S,630*S
bg=Image.open('assets/midnight.webp').convert('RGB')
sc=W/bg.width; bg=bg.resize((W,round(bg.height*sc)),Image.LANCZOS)
top=int((bg.height-H)*0.55); bg=bg.crop((0,top,W,top+H))
# vignette + central darkening so text pops
dark=Image.new('RGBA',(W,H),(2,8,30,0)); m=Image.new('L',(W,H),0)
d=ImageDraw.Draw(m); d.ellipse((W*.12,-H*.25,W*.88,H*1.05),fill=150); m=m.filter(ImageFilter.GaussianBlur(120*S))
dark.putalpha(m); bg=Image.alpha_composite(bg.convert('RGBA'),dark)
img=bg.copy()
def font(sz,w): 
    f=ImageFont.truetype(TMP+'/mont.ttf',int(sz*S)); f.set_variation_by_axes([w]); return f
def glow(layer,color,radius,strength=1):
    g=layer.filter(ImageFilter.GaussianBlur(radius*S))
    r=Image.new('RGBA',layer.size,color); r.putalpha(g.split()[3].point(lambda v:min(255,int(v*strength))))
    return r
def text_c(draw,xy,t,f,fill,sp=0):
    x,y=xy
    if sp:
        w=sum(draw.textlength(c,font=f) for c in t)+sp*S*(len(t)-1); x-=w/2
        for c in t: draw.text((x,y),c,font=f,fill=fill); x+=draw.textlength(c,font=f)+sp*S
    else: draw.text((x-draw.textlength(t,font=f)/2,y),t,font=f,fill=fill)
gold=(255,218,138,255)
# heading
L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L)
text_c(d,(W/2,52*S),'COUNTING DOWN TO',font(26,600),gold,sp=7)
for sx in (-1,1):
    x0=W/2+sx*(236*S); y=65*S
    d.line((x0,y,x0+sx*110*S,y),fill=(255,218,138,200),width=2*S)
    d.ellipse((x0-4*S,y-4*S,x0+4*S,y+4*S),fill=gold)
img=Image.alpha_composite(img,glow(L,(255,190,90,255),14,1.2)); img=Image.alpha_composite(img,L)
# big year
L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L)
fy=font(205,800); t=str(YEAR)
tw=d.textlength(t,font=fy); x=W/2-tw/2; y=108*S
grad=Image.new('RGBA',(W,H)); gd=ImageDraw.Draw(grad)
for i in range(H): 
    k=max(0,min(1,(i-y)/(165*S))); gd.line((0,i,W,i),fill=(int(255-0*k),int(244-60*k),int(205-90*k),255))
mask=Image.new('L',(W,H),0); ImageDraw.Draw(mask).text((x,y),t,font=fy,fill=255)
L.paste(grad,(0,0),mask)
img=Image.alpha_composite(img,glow(L,(255,170,60,255),34,1.6)); img=Image.alpha_composite(img,glow(L,(255,210,120,255),9,1.0)); img=Image.alpha_composite(img,L)
# tagline
T=Image.new('RGBA',(W,H),(0,0,0,0)); td=ImageDraw.Draw(T)
for sx in (-1,1):
    x0=W/2+sx*(330*S); td.line((x0,390*S,x0+sx*100*S,390*S),fill=(255,218,138,200),width=2*S)
text_c(td,(W/2,374*S),'FIREWORKS  \u00b7  FOUNTAINS  \u00b7  SPARKS',font(24,600),gold,sp=5)
img=Image.alpha_composite(img,glow(T,(255,190,90,255),10,.9)); img=Image.alpha_composite(img,T)
# footer line
T=Image.new('RGBA',(W,H),(0,0,0,0)); td=ImageDraw.Draw(T)
text_c(td,(W/2,540*S),'Tap for fireworks  \u00b7  drag to draw in the sky',font(27,500),(226,234,255,245))
text_c(td,(W/2,584*S),'newyear.giamat13.com',font(19,600),gold,sp=2)
img=Image.alpha_composite(img,glow(T,(0,0,20,255),6,1.3)); img=Image.alpha_composite(img,T)
img=img.convert('RGB').resize((1200,630),Image.LANCZOS)
img.save('og-image.jpg',quality=86,optimize=True,progressive=True)
if os.environ.get('OG_PREVIEW'): img.resize((800,420),Image.LANCZOS).save(os.environ['OG_PREVIEW'])
print('og-image.jpg for', YEAR)
