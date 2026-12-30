"""J. Pierpont — Jingle, Bells. Songs of Service (1918), no.139 p.226. Both endings from Sawyer (1911).
Instrumentation for this presentation made locally with GeneralUser GS.
"""
from pathlib import Path
import sys, os
os.chdir(Path(__file__).parent)
sys.path.insert(0,'audiolib')
import tinysoundfont as ts, random, numpy as np, subprocess as sp
from scipy.signal import fftconvolve
r=random.Random(20261230)
SR=48000
sf=ts.Synth(gain=-8,samplerate=SR)
h=sf.sfload('synth/node_modules/generaluser/GeneralUser.sf2')
for c,p,v,pan in [(0,0,80,58),(1,11,89,73),(2,32,99,64),(3,24,79,39),(4,45,65,81),(5,59,70,61),(6,8,67,52),(7,48,54,87),(8,4,72,78),(9,0,76,64),(10,5,55,74)]:
 sf.program_select(c,h,128 if c==9 else 0,p,c==9)
 sf.control_change(c,7,v);sf.control_change(c,10,pan)
e=[]
B=60/151.25
def note(ch,p,l,k,v=90):
 st=max(0,int(SR*(p*B+r.uniform(-.007,.008)+.012)))
 e.append((st,1,ch,k,max(1,min(127,int(v+r.uniform(-3,3))))))
 e.append((int(st+SR*B*l),0,ch,k,0))
A=[(71,1),(71,1),(71,2),(71,1),(71,1),(71,2),(71,1),(74,1),(67,1.5),(69,.5),(71,4),(72,1),(72,1),(72,1.5),(72,.5),(72,1),(71,1),(71,1)]
endings=[[(71,.5),(71,.5),(71,1),(69,1),(69,1),(67,1),(69,1),(74,3)],[(71,.5),(71,.5),(74,1),(74,1),(72,1),(69,1),(67,4)]]
for pp in range(4):
 b=pp*32
 for n,d in A+endings[pp%2]:
  nt=b+(.095 if b%1 else 0)
  vv=99 if not b%4 else 86
  note(0,nt,.79*d,n,vv+7);note(1,nt+.008,.69*d,n,vv-14)
  if pp in [0,3] or not b%4:note(6,nt,.71*d,n+12,vv-28)
  if pp>1:note(5,nt,.76*d,n-12,vv+8)
  if pp==1:note(4,nt,.54*d,n,vv+4)
  b+=d
 assert b==(pp+1)*32
harm=[
(31,[55,59,62,64]),(31,[54,59,62,67]),(31,[55,59,62,69]),(31,[55,59,62,64]),
(36,[55,60,64,69]),(31,[55,59,62,67]),(33,[55,60,64,69]),(38,[54,60,64,69])]
for j in range(32):
 p=j*4;last=j in [15,31]
 root,vo=(31,[55,59,62,69]) if last else harm[j%8]
 for q in range(4):
  k=p+q
  if last and j==31 and q>=1:continue
  note(2,k,.81,root if q==0 else root+7 if q==2 else root+12 if q==1 else root+9,108 if q%2==0 else 77)
  note(9,k,.22,36,83 if q%2==0 else 55)
  if q%2:note(9,k,.2,38,69)
  note(9,k,.18,42,51)
  note(9,k+.598,.17,42,44)
  note(9,k+.017,.19,54 if q%2 else 82,56 if q%2 else 43)
  if q in (1,3) or q==0 and last:
   for i,n in enumerate(vo):note(3,k+.029*i,.42 if not last else .81,n,72-i*4)
  elif j%2==0:
   for i,n in enumerate(vo[:3]):note(0,k+.012*i,.47,n-12,48)
 if j>=8:
  for n in vo:note(7,p+.025,3.55,n-12 if n<66 else n,54 if j>=23 else 39)
 if j%8==3:
  for i,n in enumerate([67,69,71,74]):note(1,p+2+.5*i,.38,n+12,47+5*i)
 if j%8==7:note(9,p,.74,51 if not last else 49,45)
e.sort()
a=[];now=0
for sm,on,c,k,v in e:
 if sm>now:a.append(bytes(sf.generate(sm-now)));now=sm
 if on:sf.noteon(c,k,v)
 else:sf.noteoff(c,k)
a.append(bytes(sf.generate(int((128*B+1)*SR)-now)))
mix=np.frombuffer(b''.join(a),np.float32).copy().reshape(-1,2)
t=np.arange(int(.94*SR))/SR
for c in range(2):
 ir=np.random.default_rng(400+c).normal(0,1,len(t))*np.exp(-t*6.5)
 ir[0:int(SR*.019)]=0;ir/=np.linalg.norm(ir)
 mix[:,c]+=.21*fftconvolve(mix[:,c],ir)[:len(mix)]
mix[-SR:]*=np.linspace(1,0,SR)[:,None]
sp.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar','48000','-ac','2','-i','-','-af','highpass=f=38,lowpass=f=15700,loudnorm=I=-17:LRA=9:TP=-2,aresample=48000','-c:a','pcm_s16le','snd/bells.wav'],input=mix.tobytes(),check=True)

