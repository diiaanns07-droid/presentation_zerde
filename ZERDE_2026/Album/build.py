# python3 build.py  ->  ../../Zerde_Album_2026.html  (один файл, без сети)
import base64, io, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageFilter, ImageOps
from steps import S
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, '..', '..')
G, O, B = R + '/ZERDE_2026/Photos/Art/', R + '/ZERDE_2026/Photos/Originals/', R + '/ZERDE_2026/Generated/Objects/'
W, P, I = R + '/PROJECT/assets/word/', R + '/PROJECT/assets/photos/', R + '/ZERDE_2026/Show/work/img/'
# короткое имя в сценарии -> файл
A = {'horse':'comedy-horse-premiere','dias':'comedy-snegurochka','taxi':'sol-cinema-taxi','gym':'erlan-gym','laptops':'bloopers-laptops-01','tea':'comedy-london-tea',
 'plush':'comedy-plush-weights','olivier':'sol-olivier','alps':'sol-travel-alps','race':'race-santa','reindeer':'sol-travel-reindeer','lagman':'sol-kitchen-01',
 'reunion':'premiere-almaty-reunion','cake':'comedy-tree-cake','penguin':'sol-kitchen-02','selfie':'comedy-reindeer-selfie','rock':'comedy-rooftop-rock','ski':'sol-sport-01',
 'relay':'comedy-ice-cream-relay','choco':'bloopers-chocolate-02','tubing':'sol-tubing','express':'sol-express','sidecar':'sol-cinema-sidecar','booth':'sol-booth',
 'dumpling':'sol-finale-01','agents':'partyagents','mandarin':'sol-finale-02'}
OBJ = {'ornament':'011-ornament','postcard':'020-postcard','house':'010-house','keys':'028-keys','travelbag':'029-travelbag','wheel':'016-wheel','lights':'015-lights','car':'002-car','gift3':'026-gift3','gift2':'027-gift2'}
# портреты для сверки: файл и рамка лица на оригинале
CROP = {'f_dias':('P31',(286,420,446,612)),'f_P01':('P01',(430,500,710,836)),'f_P04':('P04',(480,400,780,760)),'f_P13':('P13',(351,330,711,762)),'f_P07':('P07',(430,330,790,762)),
 'f_T10':('T10',(306,220,666,652)),'f_W08':('W08',(256,110,376,254)),'f_W27':('W27',(130,120,850,984)),'f_T25':('T25',(413,222,773,654))}
def path(k):
    if k in CROP: return path(CROP[k][0])
    if k == 'W24r': k = 'W24'
    if k in OBJ: return B + OBJ[k] + '.png'
    for d, n in ((G, A.get(k, k) + '.jpg'), (O, k + '.jpg'), (I, k + '.jpg')):
        if os.path.exists(d + n): return d + n
    for d in (P, W):
        for f in os.listdir(d):
            if f.startswith(k): return d + f
    raise SystemExit('нет файла ' + k)
def enc(k):
    blur = k.endswith('~'); n = k.rstrip('~'); im = ImageOps.exif_transpose(Image.open(path(n))).convert('RGB')
    if n == 'W24r': im = im.rotate(-90, expand=True)      # по часовой
    if n in CROP: im = im.crop(CROP[n][1])
    if blur:
        im = ImageOps.fit(im, (480, 270), Image.LANCZOS).filter(ImageFilter.GaussianBlur(17)); qv = 60
    else:
        box = (420, 500) if n in CROP else ((560, 700) if n in INS else (1920, 1440)); im.thumbnail(box, Image.LANCZOS); qv = 84
    b = io.BytesIO(); im.save(b, 'WEBP', quality=qv, method=4)
    return k, {'w': im.width, 'h': im.height, 'd': base64.b64encode(b.getvalue()).decode()}
INS = {k for s in S for k in s.get('ins', [])}; keys = set()
for s in S:
    keys |= set(s['p']) | set(s.get('ins', []))
    if s['l'] in ('tall', 'side'): keys.add(s['p'][0] + '~')
keys.add('ornament~')
with ThreadPoolExecutor(8) as ex: IMG = dict(ex.map(enc, sorted(keys)))
def aac(k):
    out = os.path.join(tempfile.gettempdir(), f'zerde_{k}.m4a')
    subprocess.run(['ffmpeg','-y','-v','error','-i',f'{R}/ZERDE_2026/Show/work/snd/{k}.mp3','-vn','-ac','2','-c:a','aac','-b:a','88k','-movflags','+faststart',out], check=True)
    return k, base64.b64encode(open(out, 'rb').read()).decode()
tracks = {s['m'] for s in S if s.get('m')} | {'snap'} | {s['snd'] for s in S if s.get('snd')}
with ThreadPoolExecutor(8) as ex: SND = dict(ex.map(aac, sorted(tracks)))
# лица на селфи P03: центр и радиус (PROJECT/data/manifest.json), точка подписи на экране: u над, d под, r справа
FACE = {'Жайдарлы':[1235,236,49,1400,226,'u'],'Айсулу':[978,348,56,1018,690,'d'],'Сергей Юрьевич':[1312,240,59,1716,222,'u'],'Құралай':[1408,255,64,1720,238,'u'],'Аяулы':[472,206,52,230,190,'u'],
 'Уасима':[870,353,54,826,690,'d'],'Баян':[710,213,46,450,206,'u'],'Галия':[815,202,38,830,196,'u'],'Димаш аға':[990,141,49,1190,186,'r'],'Жанара':[862,245,42,790,262,'u'],'Кымбат':[520,211,43,290,200,'u']}
F = '/usr/share/fonts/opentype/inter/'
font = lambda f, n, w: f"@font-face{{font-family:{n};font-weight:{w};src:url(data:font/otf;base64,{base64.b64encode(open(F+f,'rb').read()).decode()})}}"
fonts = font('InterDisplay-ExtraBold.otf','AlbumD',800) + font('Inter-Medium.otf','Album',500) + font('Inter-SemiBold.otf','Album','600 700')
h = open(H + '/show.html', encoding='utf-8').read(); j = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
for a, b in (('/*FONTS*/', fonts), ('/*STEPS*/', j(S)), ('/*IMAGES*/', j(IMG)), ('/*SOUNDS*/', j(SND)), ('/*FACES*/', j(FACE))): h = h.replace(a, b, 1)
out = os.path.abspath(R + '/Zerde_Album_2026.html'); open(out, 'w', encoding='utf-8').write(h)
print(f'{out}  {len(h)/1e6:.1f} МБ  картинок {len(IMG)}  шагов {len(S)}  план {sum(s["t"] for s in S)//60}:{sum(s["t"] for s in S)%60:02d}')
