"""Сборка одного HTML. Фото берутся из Photos/Art, Show/work/img и Generated/Objects, исходники не меняются."""
import os,re,json,base64,io,sys,subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageOps
H=os.path.dirname(os.path.abspath(__file__)); Z=os.path.abspath(H+'/../..'); R=os.path.abspath(Z+'/..'); C=sys.argv[1]; os.makedirs(C,exist_ok=True)
rd=lambda f:open(os.path.join(H,f),encoding='utf-8').read(); b64=lambda b:base64.b64encode(b).decode()
sc=rd('scenes.js'); en=rd('engine.js')
OBJ={'car':'002-car','house':'010-house','ornament':'011-ornament','lights':'015-lights','wheel':'016-wheel','postcard':'020-postcard','laptop':'021-laptop','gift3':'026-gift3','gift2':'027-gift2','keys':'028-keys','travelbag':'029-travelbag'}
keys=set(re.findall(r"(?:\bi|\ba|\bb|\bbg):'([\w-]+)'",sc)); 
for m in re.findall(r"i:\[([^\]]+)\]|mini:\[([^\]]+)\]",sc): keys|={x for x in re.findall(r"'([\w-]+)'",' '.join(m)) if re.match(r'^[PWT]\d\d$',x)}
for m in re.findall(r"(?:HOUSE|ENDP)=\[([^\]]+)\]",en): keys|=set(re.findall(r"'([\w-]+)'",m))
keys|={'P03','P15','car','wheel','lights','postcard'}
art={f[:-4] for f in os.listdir(Z+'/Photos/Art')}
def find(k):
    if k in OBJ: return f'{Z}/Generated/Objects/{OBJ[k]}.png'
    for p in (f'{Z}/Photos/Art/{k}.jpg',f'{Z}/Show/work/img/{k}.jpg',f'{Z}/Photos/Originals/{k}.jpg'):
        if os.path.exists(p): return p
    a=[f for d in('photos','word') for f in [os.path.join(R,'PROJECT/assets',d,x) for x in os.listdir(os.path.join(R,'PROJECT/assets',d))] if os.path.basename(f).startswith(k)]
    if a: return a[0]
    raise SystemExit('нет файла '+k)
def enc(k):
    out=f'{C}/{k}.webp'; p=find(k)
    if not os.path.exists(out) or os.path.getmtime(out)<os.path.getmtime(p):
        im=ImageOps.exif_transpose(Image.open(p)).convert('RGB'); im.thumbnail((1920,1500),Image.LANCZOS); im.save(out,'WEBP',quality=80,method=4)
    return k,b64(open(out,'rb').read())
with ThreadPoolExecutor(4) as ex: img=dict(ex.map(enc,sorted(keys)))
snd={f[:-5]:b64(open(f'{H}/../sound/{f}','rb').read()) for f in sorted(os.listdir(H+'/../sound')) if f.endswith('.opus')}
meta=json.loads(rd('sound.json')); used=set(re.findall(r"k:'(\w+)'",sc))|set(re.findall(r"\['(\w+)',",sc))
miss=[k for k in used if k not in snd and not re.match(r'^[PWT]\d\d$|^\d',k) and k in re.findall(r"k:'(\w+)',g",sc)+re.findall(r"\['(\w+)',[\d.]+,[\d.]+\]",sc)]
assert not miss,('нет звука',miss)
D=dict(img=img,snd=snd,beds=meta['beds'],loops=meta['loops'],pos=meta['pos'],posw=meta['posw'],zoom=meta['zoom'],staged=sorted(k for k in keys if k in art),fire=b64(open(Z+'/Show/work/fire.mp4','rb').read()))
html='<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Зерде · Вечер 31 декабря</title><style>'+rd('fonts.css')+rd('style.css')+'</style></head><body>'+rd('body.html')+'<script type="application/json" id="data">'+json.dumps(D,ensure_ascii=False)+'</script><script>'+sc+'</script><script>'+en+'</script></body></html>'
o=os.path.abspath(sys.argv[2]); open(o,'w',encoding='utf-8').write(html); print(len(keys),'фото',len(snd),'звуков',round(len(html)/1048576,1),'МБ',o)
