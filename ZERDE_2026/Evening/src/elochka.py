# «В лесу родилась ёлочка» (муз. Л. Бекман) — варианты. Мелодия в D: ноты для МИДИ
import struct,subprocess,sys,os
PPQ=480
def vlq(n):
    b=[n&127]; n>>=7
    while n: b.append((n&127)|128); n>>=7
    return bytes(reversed(b))
class Mid:
    def __init__(s,bpm): s.ev=[]; s.bpm=bpm
    def pc(s,ch,p,t=0): s.ev.append((t,0,bytes([0xC0|ch,p])))
    def cc(s,ch,c,v,t=0): s.ev.append((int(t*PPQ),0,bytes([0xB0|ch,c,v])))
    def n(s,ch,k,t,d,v=80):
        s.ev.append((int(t*PPQ),2,bytes([0x90|ch,k,max(1,min(127,int(v)))])))
        s.ev.append((int((t+d)*PPQ),1,bytes([0x80|ch,k,0])))
    def save(s,f):
        ev=sorted(s.ev,key=lambda e:(e[0],e[1])); tr=b'\x00\xff\x51\x03'+int(60e6/s.bpm).to_bytes(3,'big'); last=0
        for t,_,m in ev: tr+=vlq(t-last)+m; last=t
        tr+=b'\x00\xff\x2f\x00'
        open(f,'wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,PPQ)+b'MTrk'+struct.pack('>I',len(tr))+tr)
# мелодия: (тон MIDI, длительность в четвертях), восьмые=0.5, затакт
D=[(69,.5), (78,.5),(78,.5),(76,.5),(78,.5), (74,.5),(69,.5),(69,.5),(69,.5), (78,.5),(78,.5),(79,.5),(76,.5), (81,1.5),(69,.5),
   (71,.5),(71,.5),(79,.5),(79,.5), (78,.5),(76,.5),(74,.5),(69,.5), (78,.5),(78,.5),(76,.5),(78,.5), (74,1.5)]
def mel(tr=0,last=True):
    t=0;o=[]
    for i,(k,d) in enumerate(D):
        if i==len(D)-1 and not last: break
        o.append((k+tr,t,d)); t+=d
    return o
# гармония по тактам 2/4 (после затакта .5): D  D/Bm  Em/A7  A  G  D/Bm  A7  D
CH=[('D',),('Bm',),('Em','A7'),('A',),('G','Em'),('D','Bm'),('A7',),('D',)]
T={'D':(50,[62,66,69]),'Bm':(47,[62,66,71]),'Em':(52,[64,67,71]),'A7':(45,[61,64,67]),'A':(45,[61,64,69]),'G':(43,[62,67,71]),
   'F#m':(42,[61,66,69]),'Gm':(43,[62,67,70]),'Bb':(46,[62,65,70]),'C':(48,[60,64,67])}
SF='/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
def render(mid,wav,gain=.7,rev=(.7,.4,.7,.5)):
    subprocess.run(['fluidsynth','-ni','-g',str(gain),'-r','44100','-o',f'synth.reverb.room-size={rev[0]}','-o',f'synth.reverb.damp={rev[1]}','-o',f'synth.reverb.width={rev[2]}','-o',f'synth.reverb.level={rev[3]}','-F',wav,SF,mid],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
import random; random.seed(7)
def bars(chords): # список (начало, длит, аккорд)
    o=[];t=.5
    for c in chords:
        d=2/len(c)
        for x in c: o.append((t,d,x)); t+=d
    return o
def shkat(): # шкатулка: 8 одиночных нот — отдельные лампочки
    for i,(k,d) in enumerate(D[:8]):
        m=Mid(60); m.pc(0,10); m.n(0,k+12,0,2.5,88); m.pc(1,8); m.n(1,k+12,0,2.5,46); m.save(f'b{i}.mid'); render(f'b{i}.mid',f'b{i}.wav',.9)
def marimba():
    m=Mid(116); m.pc(0,12); m.pc(1,12)
    for r in range(3):
        o=r*8.5
        for k,t,d in mel(0)[:15]: m.n(0,k,o+t,d,100); m.n(0,k-12,o+t,d,70)
        for t,d,c in bars(CH[:4]): m.n(1,T[c][0]+12,o+t,d,70); m.n(1,T[c][1][0],o+t+.5,.5,54); m.n(1,T[c][1][2],o+t+.5,.5,54)
    m.save('ring.mid'); render('ring.mid','ring.wav',.8,(.35,.4,.6,.25))
def piano(): # тёплая тема: 60 уд/мин, 4 проведения с развитием, ~2:50
    m=Mid(63); m.pc(0,0); m.pc(1,49); m.pc(2,48); m.pc(3,8); m.pc(4,42); m.pc(5,60)
    for ch,p,r in((0,64,60),(1,54,80),(2,74,80),(3,84,90),(4,44,70),(5,70,80)): m.cc(ch,10,p); m.cc(ch,91,r)
    def h(t,s=.012): return t+random.uniform(-s,s)
    alt=[('D',),('F#m',),('Em','A7'),('D','A'),('G','Gm'),('D','Bm'),('Em','A7'),('D',)]
    t0=1
    # вступление: арпеджио
    for i,(c) in enumerate(['D','Bm','G','A7']):
        for j,k in enumerate([T[c][0],T[c][1][0],T[c][1][1],T[c][1][2],T[c][1][1]+12 if False else T[c][1][2],T[c][1][1],T[c][1][0],T[c][1][1]]):
            m.n(0,k,h(t0+i*2+j*.25),.9,46+random.randint(-5,5))
    t0+=8
    for v in range(5):
        ch=CH if v in(0,2,4) else alt
        s=2.0 # растяжка: восьмая = четверть
        vel=[62,66,60,74,58][v]
        lastn = v==3
        ml=mel(0)
        for i,(k,t,d) in enumerate(ml):
            if v==4 and i>=15: break
            if v==4 and i==len(ml)-1: continue
            m.n(0,k+(0 if v!=2 else 12),h(t0+t*s),d*s*.98,vel+random.randint(-5,5)+(4 if i%4==1 else 0))
            if v==3: m.n(0,k-12,h(t0+t*s),d*s*.98,vel-16)
            if v in(2,): m.n(3,k+12,h(t0+t*s),d*s,40)
            if v in(1,3): m.n(4,k-12,h(t0+t*s,.02),d*s*1.02,54 if v==1 else 62)
        for t,d,c in bars(ch if v!=4 else ch[:4]):
            b,tr=T[c]; tt=t0+t*s; dd=d*s
            m.n(0,b,h(tt),dd,50); 
            pat=[tr[0],tr[1],tr[2],tr[1]]*int(max(1,dd/2))
            for j,k in enumerate(pat[:int(dd*2)-1]): m.n(0,k,h(tt+.5*(j+1)),.9,38+random.randint(-4,4))
            if v>=1:
                m.n(1,b,tt,dd*1.03,44+6*(v==3)); 
                for k in tr: m.n(1,k,tt,dd*1.03,36+10*(v==3))
            if v==3:
                m.n(5,tr[2],tt,dd,40)
        t0+= (8*2 if v!=4 else 4*2)*s+ (0 if v!=4 else 0)
    m.n(0,38,t0+1,6,40); m.n(1,50,t0+1,6,34); m.n(1,57,t0+1,6,34); m.n(1,64,t0+1,6,30)
    m.save('warm.mid'); render('warm.mid','warm.wav',.75,(.85,.3,.9,.6)); print('warm beats',t0, 'sec',t0*60/63)
def tutti(): # полночь: целиком, оркестр, 2 проведения, последняя нота долгая
    m=Mid(104)
    P={0:48,1:49,2:61,3:60,4:73,5:9,6:14,7:47,8:58,10:46}
    for c,p in P.items(): m.pc(c,p)
    for c,p in((0,50),(1,78),(2,74),(3,52),(4,60),(5,84),(6,64),(8,70),(10,40)): m.cc(c,10,p); m.cc(c,91,80)
    t0=0
    for v in range(2):
        full=v==1; s=1
        for i,(k,t,d) in enumerate(mel(0)):
            dd=d if i<len(D)-1 else (d if v==0 else 7)
            tt=t0+t
            m.n(0,k,tt,dd,88+20*full); m.n(0,k+12,tt,dd,70+24*full); m.n(5,k+12,tt,dd,72); m.n(4,k+12,tt,dd,70)
            if full: m.n(2,k,tt,dd,96); m.n(3,k-12,tt,dd,88); m.n(6,k,tt,dd,74)
        for t,d,c in bars(CH):
            b,tr=T[c]; tt=t0+t; last=(t>14) and v==1; dd=7 if last else d
            m.n(8,b-12 if b>44 else b,tt,dd,80+16*full); m.n(1,b,tt,dd,70+16*full)
            for k in tr: m.n(1,k,tt,dd,64+18*full); 
            if full:
                for k in tr: m.n(2,k,tt,dd,70)
                m.n(7,b-12 if b>=48 else b,tt,.9,104)
            for j,k in enumerate([tr[0],tr[1],tr[2],tr[0]+12]): m.n(10,k+12,tt+j*.25*d/1,.6,60)
        t0+=16
    # ударные
    for x in range(8): m.n(9,38,15+x*.125,.1,40+x*8)
    m.n(9,49,16.5,3,110); m.n(9,49,30.5,4,118); m.n(9,57,30.5,4,100)
    for b in range(28): m.n(9,83 if False else 54,16.5+b*.5,.2,46)
    m.save('tutti.mid'); render('tutti.mid','tutti.wav',.75,(.8,.3,.9,.6))
import threading
a=[threading.Thread(target=f) for f in(marimba,piano,tutti,shkat)]
[x.start() for x in a];[x.join() for x in a]
