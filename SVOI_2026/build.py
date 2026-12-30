#!/usr/bin/env python3
"""Собирает автономный SVOI_2026.html: фото, шрифт и звук внутри. Запуск: python3 build.py"""
import base64, io, json, os, re
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D); S = D + '/src/'
P = R + '/PROJECT/assets/photos/'; W = R + '/PROJECT/assets/word/'; A = R + '/ZERDE_2026/Photos/Art/'
ART = dict(press='press', frost31='frost31', ktz31='ktz31', kimono31='kimono31', tree31='tree31', beach31='beach31', ice11='ice11',
  snegurochka='comedy-snegurochka', az0='az0', az1='az1', dad='dad', kym='kym', olivier='sol-olivier', gym='erlan-gym', liberty='liberty',
  goose='goose', london='comedy-london-tea', teddy='teddy', toys='toys', swiss='swiss', santa='race-santa', japan='japan', goat='goat',
  stairs='stairs', suitcases='suitcases', surprise='surprise', cake='comedy-tree-cake', kitchen2='sol-kitchen-02', kitchen1='sol-kitchen-01',
  chocolate='bloopers-chocolate-02', ski='sol-sport-01', relay='comedy-ice-cream-relay', tubing='sol-tubing', selfie='comedy-reindeer-selfie',
  rock='comedy-rooftop-rock', booth='sol-booth', sleigh='sleigh', reindeer='sol-travel-reindeer', circus='premiere-penguin-circus',
  agents='partyagents', cup='sol-confetti', reunion='premiere-almaty-reunion', astana='sol-astana')
js = open(S + 'scenes.js', encoding='utf-8').read(); pl = open(S + 'player.js', encoding='utf-8').read()
ids = sorted(set(re.findall(r"\bp:'([\w]+)'", js + pl)) | {'P28', 'P29', 'P15', 'P14', 'P16', 'P21'})
def path(i):
    if i in ART: return A + ART[i] + '.jpg'
    if i[0] == 'T': return R + '/ATTACHMENTS/%s.jpg' % i[1:]
    d = P if i[0] == 'P' else W
    return d + next(f for f in sorted(os.listdir(d)) if f.startswith(i[:3]))
def enc(i):
    im = ImageOps.exif_transpose(Image.open(path(i))).convert('RGB'); o = im.width
    if i == 'W24r': im = im.rotate(-90, expand=True); o = im.width
    if max(im.size) > 1700: im.thumbnail((1700, 1700), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=84, optimize=True, progressive=False)
    return i, dict(w=im.width, h=im.height, o=o, art=1 if i in ART else 0, d='data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode())
with ThreadPoolExecutor() as ex: IMG = dict(ex.map(enc, ids))
SND = {f[:-4]: 'data:audio/mpeg;base64,' + base64.b64encode(open(S + 'snd/' + f, 'rb').read()).decode() for f in sorted(os.listdir(S + 'snd'))}
F = ''.join("@font-face{font-family:'PT Serif';font-weight:700;src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}" % (
    base64.b64encode(open(S + 'pt-serif-%s-700-normal.woff2' % n, 'rb').read()).decode(), u) for n, u in
    (('latin', 'U+0000-00FF,U+2013-2026,U+20AC'), ('cyrillic', 'U+0401,U+0410-044F,U+0451,U+2116'), ('cyrillic-ext', 'U+0400,U+0402-040F,U+0450,U+0452-052F')))
html = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Годовой отчёт</title><style>%s%s</style></head><body><div id="stage"><div class="hol" id="hl"></div><div class="hol" id="hr"></div><canvas id="fxc" width="1920" height="1080"></canvas><div id="lamp"></div><div id="hud"></div><div id="blk"></div></div><script>var IMG=%s,SND=%s;</script><script>%s</script><script>%s</script></body></html>' % (
    F, open(S + 'style.css', encoding='utf-8').read(), json.dumps(IMG), json.dumps(SND), js, pl)
open(D + '/SVOI_2026.html', 'w', encoding='utf-8').write(html)
print(len(ids), 'фото,', round(len(html) / 1e6, 1), 'МБ')
