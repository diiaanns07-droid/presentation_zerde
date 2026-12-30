import base64,io,json,re,subprocess,pathlib,sys,pickle,tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here=pathlib.Path(__file__).parent;root=here.parent.parent
F=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else here/'node_modules'
b=lambda x:base64.b64encode(x).decode()
js=(here/'slides.js').read_text()+(here/'engine.js').read_text()
art=sorted(p.stem for p in (here/'../Photos/Art').glob('*.jpg'))
img,dim,snd={},{},{}
C=pathlib.Path(tempfile.gettempdir())/'zerde-party-media.pkl'
def add(j):
    k,p,side,q=j;i=Image.open(p).convert('RGB');i.thumbnail((side,side),Image.LANCZOS);o=io.BytesIO();i.save(o,'WEBP',quality=q,method=4)
    return k,'data:image/webp;base64,'+b(o.getvalue()),i.size
def mp3(j):
    k,p=j;return k,b(subprocess.run(['ffmpeg','-v','error','-i',str(p),'-map','0:a','-b:a','128k','-ar','44100','-f','mp3','-'],capture_output=True,check=True).stdout)
S=root/'ZERDE_2026/Show/work/snd';W=root/'work/festival'
if C.exists() and '--fresh' not in sys.argv:img,dim,snd=pickle.loads(C.read_bytes())
else:
    J=[(n,here/f'../Photos/Art/{n}.jpg',1500,80) for n in art]
    J+=[(n,here/f'../Show/work/img/{n}.jpg',1400,80) for n in 'P01 P03 P07 P11 P13 P14 P15 P16 P21 P31 T10 W28 W26 gift2 gift3'.split()]
    J+=[('c'+n,root/f'PROJECT/assets/portraits/{n}.jpg',300,90) for n in '47 48 49 52'.split()]
    A=dict(jingle=S/'jingle.mp3',home=S/'home.mp3',awards=S/'awards.mp3',dance=S/'dance.mp3',disco=W/'disco.mp3',holiday=W/'holiday.mp3')
    with ThreadPoolExecutor() as ex:
        r=ex.map(add,J);snd=dict(ex.map(mp3,A.items()))
        for k,u,d in r:img[k]=u;dim[k]=d
    C.write_bytes(pickle.dumps((img,dim,snd)))
U={'latin':'U+0000-024F,U+2000-206F,U+20A0-20BF,U+2122','cyrillic':'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116','cyrillic-ext':'U+0460-048F,U+0492-04AF,U+04B2-052F'}
css=''
for fam,d,f,w in [('Fira Sans','@fontsource/fira-sans','fira-sans-%s-600-normal','600'),('Fira Sans','@fontsource/fira-sans','fira-sans-%s-800-normal','800'),('Fira Sans Extra Condensed','@fontsource/fira-sans-extra-condensed','fira-sans-extra-condensed-%s-900-normal','900'),('Pacifico','@fontsource/pacifico','pacifico-%s-400-normal','400')]:
    for s,u in U.items():
        css+=f'@font-face{{font-family:"{fam}";font-weight:{w};unicode-range:{u};src:url(data:font/woff2;base64,{b((F/d/"files"/(f%s+".woff2")).read_bytes())}) format("woff2")}}\n'
html=f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Годовой отчёт 2026</title><style>{css}{(here/'style.css').read_text()}</style></head><body><div id="stage"><canvas id="front" class="fx" width="1600" height="900" style="z-index:35"></canvas><div id="gar"></div><div id="deck" class="deck" style="opacity:0"></div><div id="toast"></div><div id="over"></div>
<div id="gate"><h2>Годовой отчёт, 2026</h2><button id="go" class="go">Начать показ</button><div style="display:flex;gap:16px"><button id="pick">Выбрать свою песню</button><button id="test">Проверить звук</button></div><p id="mus">Сейчас играет встроенная музыка</p><p>Дальше: пробел, → или щелчок. Назад: ←. Полный экран: F. Список слайдов: O.<br>Автопоказ: A. Громкость: − и +. Без звука: M. Своя песня: L. Конфетти: C.</p></div></div>
<input id="file" type="file" accept="audio/*" style="display:none"><script>const IMG={json.dumps(img)};const DIM={json.dumps(dim)};const ART={json.dumps(art)};const SND={json.dumps(snd)};</script><script>{js}
$('#gar').innerHTML=garland();$('#gar').style.display='none';</script></body></html>'''
out=root/'Zerde_Party_2026.html';out.write_text(html);print(out,round(out.stat().st_size/1e6,1),'MB',len(img),'img')
