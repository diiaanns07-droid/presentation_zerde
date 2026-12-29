"""Two table scorecards on one A4 sheet. Run from the repository root on Windows."""
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor as color
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.lib.pagesizes import A4
from pathlib import Path
import os
W,H=A4
root=Path(__file__).resolve().parent
for name,src in [('Book','georgia'),('Head','georgiab'),('Italic','georgiai'),('Text','segoeui'),('Bold','seguisb')]:
    fonts.registerFont(TTFont(name, str(Path(os.environ['WINDIR'])/'Fonts'/(src+'.ttf'))))
c=canvas.Canvas(str(root/'Zerde_Points.pdf'),pagesize=(W,H),invariant=1)
c.setTitle('Зерде TV · Листы капитанов')
c.setAuthor('Зерде TV')
ink='#1d2925';muted='#4e5953';gold='#95612b';hair='#d2c7b7';cream='#fbf6ec'
def text(x,y,s,f='Text',n=11,h=ink,maxw=None):
    if maxw and fonts.stringWidth(s,f,n)>maxw:raise ValueError((s,n,fonts.stringWidth(s,f,n),maxw))
    c.setFillColor(color(h));c.setFont(f,n);c.drawString(x,y,s)
def line(x0,y0,x1,y1,h=hair,k=.55):
    c.setLineWidth(k);c.setStrokeColor(color(h));c.line(x0,y0,x1,y1)
def slots(x,y,n,r=16):
    for i in range(n):
        x1=x+i*(r+9)
        c.setFillColor(color('#fffefa'));c.setLineWidth(.9);c.setStrokeColor(color('#897863'));c.roundRect(x1,y,r,r,2.5,stroke=1,fill=1)
def card(n,title,colour,art,side):
    c.saveState();c.translate(0,H/2 if n==1 else 0)
    c.setFillColor(color(cream));c.rect(22,297,W-44,103,stroke=0,fill=1)
    c.saveState()
    clip=c.beginPath();clip.rect(22,297,W-44,103);c.clipPath(clip,stroke=0)
    image=ImageReader(str(root/('art-'+art+'.webp')))
    iw,ih=image.getSize();r=108/iw
    c.drawImage(image,W-161,393-ih*r,108,ih*r,mask='auto')
    c.restoreState()
    line(22,400,W-22,400,colour,2.5)
    line(22,297,W-22,297,gold,1)
    text(37,374,'ZERDE', 'Head',13,colour)
    c.setFillColor(color('#a62d23')); c.roundRect(92,372,23,14,2,stroke=0,fill=1)
    text(96,375,'TV','Head',9,'#fffbed')
    text(129,375,'ИГРА ЗА СТОЛОМ     /     '+side,'Bold',9.4,muted,282)
    text(35,336,title,'Head',33,colour,337)
    text(37,311,'За каждый верный ответ команды поставьте одну галочку.','Text',11.7,ink,371)
    text(37,273,'РАУНД','Bold',9.6,gold)
    text(244,273,'ВЕРНЫЕ ОТВЕТЫ','Bold',9.6,gold)
    text(454,273,'СУММА','Bold',9.6,gold)
    for i,(s,k) in enumerate([('Пять фото',5),('Коробки',3),('Путешествия',3),('Маски',4),('Блиц',3)]):
        y=247-28*i
        text(37,y,s,'Bold',13.5,ink)
        slots(244,y-2.5,k)
        line(454,y-2,489,y-2,'#847467',.85)
        text(497,y,'из '+str(k),'Text',11,muted)
        line(37,y-8,555,y-8)
    text(37,104,'В выпуске с котом играют только в «Пять фото» и «Блиц».','Text',11,ink,355)
    text(37,85,'В остальных выпусках сложите все пять строк.','Text',11,ink,351)
    text(404,91,'Итого','Head',15,colour)
    line(466,87,552,87,colour,1.4)
    line(37,69,555,69)
    text(37,43,'На бис','Italic',13,colour)
    text(93,43,'«Отдел находок»','Bold',12,ink)
    slots(244,39,5)
    text(404,43,'Отдельно от общего счёта','Text',11,muted,155)
    c.restoreState()
card(1,'Мандарины','#9f3c1d','ref','ЛЕВАЯ СТОРОНА')
card(2,'Оливье','#125544','king','ПРАВАЯ СТОРОНА')
c.setDash(4,4);line(12,H/2,W-12,H/2,'#837865',.71);c.setDash()
c.showPage();c.save()

