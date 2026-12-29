"""One sheet for the stage manager and photographer. Build with python work/cue.py."""
import os,json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor as color
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
W,H=A4
base=Path(__file__).resolve().parent
for name,src in [('Head','georgiab'),('Italic','georgiai'),('Text','segoeui'),('Bold','seguisb'),('Time','consolab')]:
    fonts.registerFont(TTFont(name,str(Path(os.environ['WINDIR'])/'Fonts'/(src+'.ttf'))))
sheet=canvas.Canvas(str(base/'Zerde_Cue.pdf'),pagesize=(W,H),invariant=1)
sheet.setTitle('Зерде TV · Тайминг для организатора')
sheet.setAuthor('Зерде TV')
ink='#1c2724';muted='#424f48';pine='#115547';gold='#945928';wine='#9e3425';hair='#dcccb6';cream='#faf3e6'
def text(x,y,s,f='Text',n=11,h=ink,maxw=528,align='left'):
    width=fonts.stringWidth(s,f,n)
    if width>maxw: raise ValueError((s,round(width,1),maxw))
    sheet.setFillColor(color(h))
    sheet.setFont(f,n); sheet.drawString(x - (width/2 if align=='center' else width if align=='right' else 0),y,s)
def line(y,h=hair,k=.55):
    sheet.setLineWidth(k);sheet.setStrokeColor(color(h));sheet.line(30,y,565,y)
def band(y,height,c=cream):
    sheet.setFillColor(color(c));sheet.rect(30,y,535,height,stroke=0,fill=1)
def timings(key):
    cues=json.loads((base/(key+'-script.json')).read_text(encoding='utf-8-sig'))
    out={};at=0
    for s in cues:
        out[s['id']]=at;at+=s['len']
    out[100]=at
    assert at=={'air':1800,'cat':1124}[key]
    return out
clocks=[timings('air'),timings('cat')]
def stamp(t):
    sec=int(t)
    return f'{sec//60:02d}:{sec%60:02d}'
def row(y,title,id,offset=0,emphasis=False,detail=''):
    if emphasis:
        band(y-6,21,'#edf4ec')
    else: line(y-6.5)
    text(38,y,title,'Bold' if emphasis else 'Text',12.2,pine if emphasis else ink,330)
    if detail: text(358,y,detail,'Bold',10.4,gold,153,'right')
    for j,(ts,x) in enumerate(zip(clocks,[411,514])):
        off=offset[j] if isinstance(offset,tuple) else offset
        t=stamp(ts[id]+off) if id in ts else '—'
        text(x,y-.5,t,'Time',14,pine if emphasis else ink,95,'center')
line(812,pine,2.4)
text(31,789,'ZERDE','Head',14,pine)
sheet.setFillColor(color(wine));sheet.roundRect(90,786,23,15,2.5,stroke=0,fill=1)
text(94,789,'TV','Head',9.3,'#fffbed')
text(565,789,'ДЛЯ ОРГАНИЗАТОРА    /    НЕ ВЫВОДИТЬ НА ЭКРАН','Bold',10.1,wine,378,'right')
text(30,744,'Вечер по минутам','Head',32,ink)
text(32,721,'Выберите один столбец. Время идёт от начала программы, без пауз.','Text',12,muted)
band(643,64)
text(40,688,'До начала','Bold',12.5,gold)
text(40,669,'Дайте капитанам ручки и листы счёта. Договоритесь, кто снимает на телефон.','Text',11.6,ink,515)
text(40,652,'Подготовьте подарки по порядку. Спрячьте главный приз до слов «Это айфон!»','Text',11.6,ink,515)
text(38,620,'ЧТО ПРОИСХОДИТ В ЗАЛЕ','Bold',10.7,gold)
text(411,620,'Прямой эфир','Bold',11.8,pine,99,'center')
text(514,620,'Мандарин','Bold',11.8,wine,98,'center')
line(612,pine,1.3)
row(595,'Гости впервые голосуют',4)
row(574,'«Мандарины» слева, «Оливье» справа',23)
row(553,'Ищем кота на пяти снимках',24)
row(532,'Капитаны называют счёт',50)
row(511,'Фото за столами',59)
row(490,'Начинается награждение',61,0,True)
row(463,'Айым Ширазова',62,0,True,'III место')
row(442,'Приглашение выйти',62,(10,7))
row(421,'Робот-пылесос Dreame L50 Ultra',63,(6,3.2))
row(400,'Начало отсчёта для фото',63,(26.7,27.5))
row(379,'Дуэль финалисток',64)
row(352,'Динара Кереева',65,0,True,'КТЖ    /    II место')
row(331,'Приглашение выйти',65,(10,9))
row(310,'Вертикальный пылесос Dreame Z40 AquaCycle Pro',66,(5,3.2))
row(289,'Начало отсчёта для фото',66,30.4)
row(262,'Дана Мужубаева',68,0,True,'Казатомпром    /    I место')
row(241,'Приглашение выйти',68,7)
row(220,'Силуэт машины. Подождите с подарком',69)
row(199,'На словах «Это айфон!» вручите телефон',69,20)
row(178,'Начало отсчёта для фото',69,(39.62,40.38))
row(151,'Соберите всех для общего фото',71,0,True)
row(130,'Общий снимок на вспышке',71,23)
row(109,'Финальная открытка',74)
row(88,'Конец записи',100)
text(32,56,'Если вручение затянулось, нажмите пробел. Ещё раз — чтобы продолжить.','Bold',11.9,pine,530)
text(32,38,'Для снимков включите серию на телефоне. Презентация сама фотографии не делает.','Text',11,muted,530)
sheet.showPage();sheet.save()
