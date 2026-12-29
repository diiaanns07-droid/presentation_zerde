import sys, json, io
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor as color
from pypdf import PdfReader
data=json.loads(sys.stdin.buffer.read().decode('utf-8'))
slides=data['slides'];N=len(slides)
def fmt(secs):return '%02d:%02d'%(secs//60,secs%60)
def clean(s):return ' '.join(s.replace('\u202f',' ').replace('\xa0',' ').split())
auto=fmt(data['total']);full=fmt(data['total']+data['extra'])
assert sum(s['len'] for s in slides if not s['bonus'])==data['total']
assert sum(s['len'] for s in slides)==data['total']+data['extra']
n_auto=sum(1 for s in slides if not s['bonus'])
quick=[(str(i+1),slides[n]['block'],n) for i,n in enumerate(data['jumps'])]
manual=[
 ('Показ на 30 минут     F  /  M','Открой Zerde_Show_2026.html. F выводит отчёт на весь экран. Пробел запускает шоу. Сразу читай первую реплику. На первый слайд есть 10 секунд. M переключает звук.'),
 ('Пауза и переходы','Пробел или U ставят показ на паузу и продолжают его. → к следующему шагу, ← к предыдущему. Шоу само откроет ответы и пропустит бонусы.'),
 ('Суфлёр ведущего     P','Win + P → «Расширить». Шоу перенеси на проектор, нажми P и оставь суфлёр на ноутбуке. Если экраны дублируются, открой Zerde_Dias.html на телефоне и запусти оба таймера вместе.'),
 ('Вручную     D     /     '+full,'Включи режим с бонусами клавишей D. Пробел открывает следующий шаг, R повторяет сцену, N пропускает её, B пропускает рубрику.'),
 ('Как читать памятку','Вверху время от начала показа. Слева секунды от начала сцены. Светлый текст читай вслух, зелёный оставь себе. Цифры 1–9 открывают рубрики.')]
games=[
 ('Баллы     A  /  L  /  Z','A даёт балл «Мандаринам» слева, L команде «Оливье» справа. Z отменяет последний балл. Игры не влияют на награждение.'),
 ('С телефоном или без него','В суфлёре телефона кнопки −5 и +5 сдвигают время на пять секунд. При паузе останови оба таймера. В окне шоу Home ведёт в начало, End в финал.'),
 ('Ответы     Q  /  W  /  E','В блице и «Где мандарин?» выбери один из трёх вариантов. В сцене с актом действуют Q и W. Можно щёлкнуть мышью. Автопоказ работает и без выбора.'),
 ('Бонус     «Зажги ёлку»','Капитаны нажимают A и L. → запускает попытку. Фальстарт отдаёт раунд сопернику. При двух победах шоу само добавит балл за игру.'),
 ('Подсказки и эффекты','В ручном режиме S ставит отсчёт на паузу, T начинает заново. H увеличит фрагмент снимка. G встряхнёт снежный шар, C запустит конфетти.')]
parts=[]
for num,name in enumerate(data['chapters'],1):
    rows=[]
    for i,s in enumerate(slides):
        if s['part']!=num:continue
        if not rows or rows[-1]['block']!=s['block']:
            rows.append(dict(block=s['block'],n=i,at=fmt(s['sec']),ft=fmt(s['full']),bonus=s['bonus']))
        elif not s['bonus']:rows[-1]['bonus']=False
    assert rows
    parts.append(dict(num=num,name=name,rows=rows))
voice=data['voice']
assert len(voice)==N
for i,group in enumerate(voice):
    assert group and group[0]['at']==0,(i,group)
    assert all(a['at']<b['at'] for a,b in zip(group,group[1:])),(i,group)
    assert group[-1]['at']<slides[i]['len'],(i,group)
    for a in group:
        a['text']=clean(a['text'])
        assert a['text']
def instructions(s):
    extra='';typ=s['type']
    if typ=='spot':extra='Подскажи залу «'+s['hint'].rstrip('.')+'». '+s['label'].rstrip('.')+'.'
    if typ=='quiz':
        j=s['right'];extra='Верный ответ   '+'QWE'[j]+'   /   '+s['opts'][j]+'.'
    if typ=='mask':extra='Подскажи залу «'+s['hint'].rstrip('.')+'».'
    if typ=='shuffle':extra=str([3,5,8][s['k']-1])+' '+('перестановки' if s['k']==1 else 'перестановок')+'. Коробка с мандарином меняется от игры к игре.'
    if typ=='mime':extra='Игрок увидит задание «'+s['task'].rstrip('.')+'».'
    if typ=='duel':extra='Динара представляет КТЖ. Дана представляет Казатомпром. Первое место у Даны.'
    if typ=='car':extra='В автопоказе силуэт появится через 7 секунд. До раскрытия приза не переключай сцену.'
    if typ=='outro':extra='Оставь поздравление на экране, пока звучат аплодисменты.'
    t=s.get('t')
    title=s['action']
    if t:title='На ответ '+str(t)+' с. '+title
    return [[k,clean(v)] for k,v in [('note',title),('key',extra),('note',s.get('after',''))] if v]
cards=[dict(i=i,name=s['name'],part=s['part'],block=s['block'],at=fmt(s['sec']),ft=fmt(s['full']),len=s['len'],bonus=s['bonus'],text=instructions(s),voice=voice[i],sec=s['sec'],full=s['full']) for i,s in enumerate(slides)]
web=dict(cards=cards,quick=quick,parts=parts,auto=auto,full=full,manual=manual,games=games,n_auto=n_auto)
for n,f in [('voice','times'),('title','timesi'),('sans','segoeui'),('bold','segoeuib'),('uni','arial')]:
    fm.registerFont(TTFont(n,'C:/Windows/Fonts/'+f+'.ttf'))
W,H=396,708;X=25;V=W-X*2
stream=io.BytesIO()
c=canvas.Canvas(stream,pagesize=(W,H),pageCompression=1)
c.setTitle('Зерде TV • Памятка ведущего');c.setAuthor('Зерде')
gold='#f8d69d';ivory='#fff2dc';mint='#b2d9cb';pine='#0e231f';muted='#87ae9d';rule='#436b58';warm='#381a23';wine='#ffbd97'
def width(txt,f,z):return fm.stringWidth(txt,f,z)
def line(x,y,s,f='sans',z=15,col=ivory,anchor='left',maxw=V):
    if not s:return
    assert all(ord(a) in fm.getFont(f).face.charWidths for a in s),(s,f)
    w=width(s,f,z)
    if anchor=='right':x-=w
    if anchor=='center':x-=w/2
    assert w<=maxw+.15 and x>=0 and x+w<=W, (s,w,x,maxw)
    c.setFillColor(color(col));c.setFont(f,z);c.drawString(x,H-y,s)
def lines(txt,f,z,w=V):
    b=[]
    for a in txt.split():
        if not b or width(b[-1]+' '+a,f,z)>w:b.append(a)
        else:b[-1]+=' '+a
    return b
def fit(txt,f,z,m=V):
    return min(z,m/width(txt,f,1))
def link(key,x1,y1,x2,y2):c.linkAbsolute('',key,(x1,H-y2,x2,H-y1),thickness=0)
def hr(y):
    c.setLineWidth(.62);c.setStrokeColor(color(rule));c.line(X,H-y,W-X,H-y)
def header(id,title,left,right,isbonus=False):
    c.setFillColor(color(warm if isbonus else pine));c.rect(0,0,W,H,stroke=0,fill=1)
    c.bookmarkPage(id);c.addOutlineEntry(title,id)
    line(X,37,left,'bold',fit(left,'bold',12,241),gold)
    line(W-X,37,right,'bold',12,wine if isbonus else mint,'right')
    hr(53)
def footer(prev,next,tag='Дальше →',toc='top'):
    hr(651)
    line(X,684,'Клавиши' if toc=='plan0' else '← Назад','bold',14,gold)
    line(W*.5,684,'Содержание' if toc=='top' else 'План','sans',14,mint,'center')
    line(W-X,684,tag,'bold',14,gold,'right')
    link(prev,4,653,112,H);link(toc,113,653,273,H);link(next,274,653,W-4,H)
    c.showPage()
def drawbody(y,text,f,z,col):
    for t in lines(text,f,z):
        line(X,y,t,f,z,col);y+=z*1.28
    return y
header('top','Содержание','З Е Р Д Е    T V    /    Д И А С','2026')
line(X,105,'Диас, тебе слово','title',36)
line(X,138,'Автопоказ '+auto+'     /     Вручную '+full,'sans',17,mint)
line(X,179,'Перед выходом','bold',17,gold);line(W-X,179,'Запуск  →','sans',15,ivory,'right')
link('help',19,148,W-17,191)
line(X,217,'Игры и счёт','bold',17,gold);line(W-X,217,'Клавиши  →','sans',15,ivory,'right')
link('keys',19,192,W-17,229)
line(X,255,'План по минутам','bold',17,gold);line(W-X,255,'Все части  →','sans',15,ivory,'right')
link('plan0',19,230,W-17,270)
hr(277)
line(X,303,'ЦИФРЫ НА КЛАВИАТУРЕ','bold',11.5,mint)
for i,(k,t,n) in enumerate(quick):
    y=339+35*i;line(X,y,k,'bold',15,gold);line(61,y,t,'voice',19);line(W-X,y,'%02d'%(n+1),'sans',14,mint,'right')
    link('n'+str(n),15,y-22,W-14,y+10)
footer('help','n0','Начать →','plan0')
for ix,(rows,ttl,id) in enumerate([(manual,'Перед выходом','help'),(games,'Игры и счёт','keys')]):
    header(id,ttl,'З Е Р Д Е    T V    /    Д И А С',('01','02')[ix]+'   /   02')
    line(X,101,ttl,'title',32,gold);y=139
    for key,body in rows:
        line(X,y,key,'bold',fit(key,'bold',16.5),gold)
        y=drawbody(y+22,body,'sans',14.6,ivory)+11
    assert y<673,y
    footer('help' if ix else 'top','plan0' if ix else 'keys')
for page,chap in enumerate([parts[:3],parts[3:]]):
    title='План по минутам'
    header('plan'+str(page),title+' · '+str(page+1),'З Е Р Д Е    T V    /    Д И А С',str(page+1)+'   /   2')
    line(X,96,title,'title',30,gold)
    line(X,123,'Начало рубрики','sans',13.5,mint)
    line(288,123,'Авто','bold',13.5,mint,'right')
    line(W-X,123,'Вручную','bold',13.5,mint,'right')
    n=sum(len(ch['rows']) for ch in chap)
    step=min(29,(605-137-40*len(chap))/n)
    y=137
    for ch in chap:
        y+=30;line(X,y,str(ch['num'])+'   '+ch['name'],'bold',16,gold);y+=9
        for r in ch['rows']:
            y+=step
            line(X,y,'%02d'%(r['n']+1),'sans',12,muted)
            line(X+29,y,r['block'],'voice',fit(r['block'],'voice',16.8,178),ivory)
            line(288,y,'бонус' if r['bonus'] else r['at'],'sans',13,wine if r['bonus'] else mint,'right')
            line(W-X,y,r['ft'],'sans',13,ivory,'right')
            link('n'+str(r['n']),19,y-step+5,W-19,y+4)
    assert y<=611,(page,y,step)
    if page:
        y+=29
        hr(y-13)
        line(X,y+11,'Всего','bold',15,gold)
        line(288,y+11,auto,'bold',14,mint,'right')
        line(W-X,y+11,full,'bold',14,ivory,'right')
    else:line(X,631,'Автопоказ пропускает бонусы. Нажми рубрику для перехода.','sans',11.7,mint)
    footer('plan0' if page else 'keys','n0' if page else 'plan1','Начать →' if page else 'Дальше →')
sizes=[]
for i,d in enumerate(cards):
    tag='n'+str(i);bonus=d['bonus']
    at='БОНУС' if bonus else 'Авто  '+d['at']
    header(tag,'%02d   %s'%(i+1,d['name']),'ЧАСТЬ '+str(d['part'])+'   /   '+d['block'].upper(),'%02d   /   %02d'%(i+1,N),bonus)
    line(X,79,at,'bold',14,wine if bonus else mint)
    line(W/2,79,'Вручную  '+d['ft'],'sans',14,ivory,'center')
    line(W-X,79,str(d['len'])+' с','sans',14,gold,'right')
    fsize=30 if width(d['name'],'title',30)>V+49 else fit(d['name'],'title',30)
    y=drawbody(126,d['name'],'title',fsize,gold)+4
    tab=41
    y-=5
    jump=bool(i+1<N and not bonus and cards[i+1]['bonus'])
    bottom=599 if jump else 636
    for k in range(100,47,-1):
        flow=[];cursor=y
        for item in d['voice']:
            direction=item['cue']
            f='sans' if direction else 'voice';sz=round((17.2 if direction else 21.6)*k/100,1);ink=mint if direction else ivory
            cursor+=(10 if k>=78 else 5) if flow else 0
            when='+'+str(item['at'])
            for j,t in enumerate(lines(item['text'],f,sz,V-tab)):
                flow.append((cursor,t,f,sz,ink,when if j==0 else ''));cursor+=sz*1.23
            cursor+=3
        if flow[-1][0]+flow[-1][3]*.28<bottom:break
    assert flow[-1][0]+flow[-1][3]*.28<bottom,(i,d['name'],bottom)
    for j,t,f,sz,ink,when in flow:
        if when:line(X,j,when,'bold',fit(when,'bold',12.5,tab-6),gold)
        line(X+tab,j,t,f,sz,ink,maxw=V-tab)
    sizes.append((k,i))
    if jump:
        j=next((v for v in range(i+1,N) if not cards[v]['bonus']),None)
        if j:
            txt='По плану '+auto+'   →   %02d   %s'%(j+1,slides[j]['name'])
            line(X,627,txt,'bold',fit(txt,'bold',14),gold)
            link('n'+str(j),15,602,W-13,645)
    footer('n'+str(i-1) if i else 'top','n'+str(i+1) if i+1<N else 'top','Дальше →' if i+1<N else 'К началу')
c.save()
buf=stream.getvalue();pdf=PdfReader(io.BytesIO(buf))
assert len(pdf.pages)==N+5
assert len(pdf.outline)==len(pdf.pages)
alltext=[clean(p.extract_text()) for p in pdf.pages]
for i,d in enumerate(cards):
    text=alltext[5+i]
    assert clean(d['name']) in text,d['name']
    for item in d['voice']:
        assert clean(item['text']) in text,(i,d['name'],item['text'],text)
assert 'Жаңа жыл құтты болсын!' in alltext[-1]
assert all(len(p['/Annots'])>=3 for p in pdf.pages)
for p in pdf.pages:
    for annotation in p['/Annots']:
        assert annotation.get_object()['/Dest'][0].idnum in [x.indirect_reference.idnum for x in pdf.pages]
html=Path('work/guide-template.html').read_text(encoding='utf8').replace('%%TELE%%',Path('work/guide-tele.html').read_text(encoding='utf8')).replace('%%PAYLOAD%%',json.dumps(web,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
out=Path('work/guidesample.pdf' if data.get('mock') else 'work/Zerde_Dias.pdf')
try:out.write_bytes(buf)
except PermissionError:
    out=Path('work/Zerde_Dias_TV.pdf');out.write_bytes(buf)
Path('work/guidesample.html' if data.get('mock') else 'work/Zerde_Dias.html').write_text(html,encoding='utf8')
print('Guide ready',out,'Pages',len(pdf.pages),'Links',sum(len(p['/Annots']) for p in pdf.pages),'Scale min',min(sizes),'Automatic',n_auto,auto,'Full',N,full)

