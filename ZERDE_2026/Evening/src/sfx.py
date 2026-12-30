"""Звуковые эффекты показа: синтез (NumPy) и инструменты MuseScore_General (MIT) через FluidSynth."""
import numpy as np, wave, sys, os, random, threading
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
os.chdir(sys.argv[1]); SR=44100; rng=np.random.default_rng(31)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'elochka.py')).read().split('import threading')[0]; exec(src)
def save(n,x,peak=.8):
    x=np.asarray(x,float); x=x if x.ndim==2 else np.stack([x,x],1); x=x/np.abs(x).max()*peak
    k=min(200,len(x)//10); x[:20]*=np.linspace(0,1,20)[:,None]; x[-k:]*=np.linspace(1,0,k)[:,None]
    w=wave.open(n+'.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
def load(n):
    w=wave.open(n); a=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)/32768; return a
T_=lambda d:np.arange(int(d*SR))/SR
nz=lambda d:rng.standard_normal(int(d*SR))
def flt(x,lo,hi):
    F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); F*=1/(1+(lo/np.maximum(f,1))**4)/(1+(f/hi)**4); return np.fft.irfft(F,len(x))
def put(b,x,t,g=1): i=int(t*SR); n=min(len(x),len(b)-i); b[i:i+n]+=x[:n]*g
# часы: тик-так, ровно 2 с, петля
def click(f,d=.05): t=T_(d); return np.sin(2*np.pi*f*t)*np.exp(-t*130)+.5*flt(nz(d),1500,7000)*np.exp(-t*220)
b=np.zeros(2*SR); put(b,click(1900),.02); put(b,click(1450),1.02,.85); save('tick',b,.42)
# удар часов: ре
def strike():
    t=T_(5); f=293.66/2; x=sum(a*np.sin(2*np.pi*f*r*t+i)*np.exp(-t*k) for i,(r,a,k) in enumerate([(1,.9,.55),(2,1,.7),(2.4,.45,1.1),(3,.5,1.2),(4.05,.4,1.7),(5.2,.25,2.4),(6.8,.18,3.4)]))
    return x*(1-np.exp(-t*900))+.25*flt(nz(5),800,5000)*np.exp(-t*90)
save('strike',strike(),.75)
# телевизор и канал
t=T_(1.6); x=.9*flt(nz(1.6),300,6000)*np.exp(-t*2.2)*np.minimum(1,t*8)+.25*np.sin(2*np.pi*(80+3000*(1-np.exp(-t*4)))*t)*np.exp(-t*5); put(x,click(700,.08),0,4); save('tvon',x,.55)
t=T_(.42); x=.6*flt(nz(.42),500,7000)*np.exp(-t*7); put(x,click(520,.08),0,4.5); save('chan',x,.5)
# ключи
b=np.zeros(int(1.3*SR))
for _ in range(16):
    t=T_(.35); f=rng.uniform(3200,7800); put(b,sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*rng.uniform(16,40)) for r in(1,1.47,2.09)),rng.uniform(0,.85),rng.uniform(.3,1))
save('keys',b,.42)
# дверь машины, посох
t=T_(.7); x=np.sin(2*np.pi*(52*t+9*(1-np.exp(-t*18))))*np.exp(-t*9)+.35*flt(nz(.7),120,1400)*np.exp(-t*26); put(x,.25*flt(nz(.2),900,3500)*np.exp(-T_(.2)*60),.05); save('cardoor',x,.85)
b=np.zeros(int(2.3*SR))
for i in range(3): t=T_(.5); put(b,np.sin(2*np.pi*(95*t+4*(1-np.exp(-t*30))))*np.exp(-t*13)+.3*flt(nz(.5),200,1800)*np.exp(-t*45),i*.62,1)
save('staff',b,.8)
# мотор на холостых 22 с
t=T_(22); w=1+.03*np.sin(2*np.pi*.23*t)+.012*np.cumsum(rng.standard_normal(len(t)))/SR**.5
ph=2*np.pi*np.cumsum(38*w)/SR; x=sum(np.sin(ph*k+k)*a for k,a in((1,.8),(2,1),(3,.55),(4,.5),(6,.28),(8,.18),(10,.08)))*(1+.25*np.sin(ph/2))+.35*flt(nz(22),60,420)
x*=np.minimum(1,t/.5)*np.minimum(1,(22-t)/1.2); save('motor',x,.42)
# парктроник: ускоряется 8.6 с и сплошной тон
b=np.zeros(int(10.4*SR)); p=0
def beep(d): t=T_(d); return (np.sin(2*np.pi*1318*t)+.25*np.sin(2*np.pi*2636*t))*np.minimum(1,t*400)*np.minimum(1,(d-t)*400)
while p<8.3: gap=.78*(1-p/8.6)**1.15+.105; put(b,beep(min(.1,gap*.55)),p); p+=gap
put(b,beep(1.55),8.45); save('park',b,.3)
# вибрация телефона на столе
b=np.zeros(int(2.4*SR))
for i in(0,1.15): t=T_(.75); x=np.sign(np.sin(2*np.pi*148*t))*.4+np.sin(2*np.pi*148*t)+.5*np.sin(2*np.pi*296*t); put(b,flt(x,80,1500)*np.minimum(1,t*30)*np.minimum(1,(.75-t)*30)*(1+.3*np.sin(2*np.pi*23*t)),i)
save('vib',b,.5)
# машинка для бороды
t=T_(2.9); x=flt(np.sign(np.sin(2*np.pi*104*t+.4*np.sin(2*np.pi*1.7*t)))+.35*nz(2.9),130,3200)*(1+.12*np.sin(2*np.pi*2.6*t))*np.minimum(1,t*20)*np.minimum(1,(2.9-t)*14); put(x,click(900,.06),0,3); save('trim',x,.36)
# поезд: стыки рельсов и ложечка в стакане, 10 с
b=np.zeros(int(10*SR)); 
def thud(f,g): t=T_(.22); return g*(np.sin(2*np.pi*f*t)*np.exp(-t*24)+.5*flt(nz(.22),150,1200)*np.exp(-t*36))
for i in range(9):
    for d,f,g in((0,82,1),(.17,74,.8),(.52,82,.7),(.69,74,.55)): put(b,thud(f,g),i*1.1+d)
    for _ in range(3): t=T_(.5); f=rng.uniform(3600,4400); put(b,.13*np.sin(2*np.pi*f*t)*np.exp(-t*14)+.06*np.sin(2*np.pi*f*2.6*t)*np.exp(-t*24),min(9.4,i*1.1+rng.uniform(0,1)))
b+=.12*flt(nz(10),50,500); t=T_(10); b*=np.minimum(1,t/.6)*np.minimum(1,(10-t)/2); save('train',b,.6)
# бокалы
b=np.zeros(int(1.8*SR))
for s,f in((0,2350),(.035,2810)): t=T_(1.7); put(b,sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for r,a,k in((1,1,3.2),(2.32,.5,5),(4.1,.25,9))),s)
save('clink',b,.4)
# снимок ложится на стол
t=T_(.34); save('paper',flt(nz(.34),700,5200)*np.sin(np.pi*t/.34)**2*np.exp(-t*5),.3)
# камин 14 с петля
b=.10*flt(nz(14),40,260)
for _ in range(120): t=T_(.03); put(b,flt(nz(.03),900,9000)*np.exp(-t*240),rng.uniform(0,13.9),rng.exponential(.55))
b[:SR]=b[:SR]*np.linspace(0,1,SR)+b[-SR:]*np.linspace(1,0,SR); save('hearth',b[:-SR],.34)
# сигналы времени
save('pip',beep(.12),.32); save('pipl',beep(.6),.36)
# инструменты
def mid(name,bpm,f,gain=.8,rev=(.6,.3,.8,.4)): m=Mid(bpm); f(m); m.save(name+'.mid'); render(name+'.mid',name+'.wav',gain,rev)
def bell(m): m.pc(0,14); m.cc(0,91,50); m.n(0,78,0,1.4,104); m.n(0,74,.62,2.2,100)
def gliss(m):
    m.pc(0,46); sc=[0,2,4,5,7,9,11]; k=[50+12*o+s for o in range(4) for s in(0,2,4,5,7,9,11)][:26]
    for i,x in enumerate(k): m.n(0,x,i*.065,1.2,58+i*1.6)
    for i in range(10): m.n(9,84 if i==0 else 83,1.55+i*.09,1,60-i*3)
def sleigh(m):
    for i in range(18): m.n(9,83,i*.25,.2,96 if i%2==0 else 62)
def roll(m):
    m.pc(9,48); m.pc(1,47)
    for i in range(92): m.n(9,38,i/32*1.35,.05,26+i*.9)
    for i in range(62): m.n(1,43,i/16,.08,24+i*1.1)
def fan(m): # до мажор
    for c,p in((0,56),(1,61),(2,60),(3,47),(4,58),(5,49)): m.pc(c,p); m.cc(c,91,70)
    m.pc(9,48)
    for t,d,k in((0,.3,67),(.33,.3,67),(.66,.3,67),(1,.95,72),(2,.45,71),(2.5,.45,74),(3,4,76)):
        m.n(0,k,t,d*.92,112); m.n(1,k-5 if k!=72 else 67,t,d*.92,98); m.n(2,k-12,t,d*.92,92)
    for k in(48,55,60,64,67,72): m.n(5,k,3,4.4,84)
    m.n(4,36,1,.9,100); m.n(4,43,2,.9,96); m.n(4,36,3,4,110); m.n(3,36,1,.4,110); m.n(3,43,2,.4,104); m.n(3,36,3,1.2,122); m.n(9,49,3,4,116); m.n(9,49,1,2,80)
J=[('door',60,bell,.9),('gliss',60,gliss,.9),('sleigh',60,sleigh,1.1),('roll',60,roll,.85),('fan',126,fan,.75)]
th=[threading.Thread(target=mid,args=j) for j in J]; [x.start() for x in th]; [x.join() for x in th]
print('ok')
