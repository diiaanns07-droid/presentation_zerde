import subprocess as sp, json, numpy as np, wave, os, sys, pathlib
from pathlib import Path
os.chdir(Path(__file__).parent);R=48000
sc=json.loads(Path('scenes.json').read_text(encoding='utf8'))
at={s['id']:s['start'] for s in sc}
length=sc[-1]['start']+sc[-1]['len']
# name, bed, initial position, entrance, gain
cues=[('burn','snow',0,4.25,.86),('wait','train',0,0,.75),('london','bells',0,0,.74),('kost','jingle',0,0,.8),('home','home',0,0,.67),('quiet','deck',0,0,.74),('shoot','dance',12,0,.81),('honours','awards',0,0,.87),('ad','awards',44,13,.92),('seats','home',82,0,.69),('last','dance',50,0,.96)]
tracks=[{'page':pg,'k':k,'seek':seek,'delay':de,'start':at[pg]+de,'gain':v} for pg,k,seek,de,v in cues]
fx=[('burn',0,'burn',.93),('ad',0,'rev',.91),('ad',12.59,'magic',.34),('daughter',0,'magic',.43),('quiet',7.95,'snap',.68),('burn',10.43,'magic',.42),('title',9.22,'magic',.27),('third',.2,'magic',.31),('second',.2,'magic',.31),('first',.2,'magic',.36),('welcome',9.5,'snap',.65),('stamp',2.65,'snap',.57),('stamp',6.05,'snap',.62),('japan',3.46,'snap',.59),('trips',6.52,'magic',.26),('canyon',13.55,'snap',.54),('five',9.5,'magic',.44),('last',0,'snap',.62),('last',16.7,'magic',.52)]
for s in sc:
 for b in s['b']:
  if b['effect']=='snap' and s['id']!='daughter':fx.append((s['id'],max(0,b['at']-.05),'snap',.84))
events=[dict(page=pg,t=off,k=k,gain=vol) for pg,off,k,vol in fx]
env={'burn':[[0,1],[6,1.12],[10,.94],[15,1],[18.8,1.11]],'title':[[0,1.12],[4,1.11],[8,.88]],'wait':[[0,1],[5,.85],[6.3,.67],[10.9,.51],[11.45,.32],[11.95,1.14],[15,1.12],[19,.79]],'daughter':[[0,.83],[6,.91],[8,.68],[14,.8]],'strength':[[0,1],[3.8,.88],[4.6,.38],[5.25,1.15],[11,1.08],[14,.95]],'chase':[[0,.84],[2.15,.33],[2.55,1.21],[7.35,.75],[9,1.15],[11,1],[13,.42]],'quiet':[[0,.89],[6,.94],[7.95,.41],[8.69,1.09],[13,1],[18,1]],'first':[[0,1.1],[5,1],[17,.86],[21.78,0]],'ad':[[0,1],[13,1],[17.45,1.01],[19,1.08],[24.97,.92]],'thanks':[[0,.98],[8,1],[13,.89],[16,.5]],'heart':[[0,.93],[8.5,.92],[13,.93],[17,.95]],'five':[[0,.95],[8,.96],[11.9,.64]],'last':[[0,.83],[6,1],[11,.87],[16.8,.65],[17.7,1.05],[26,1.04],[28,.91],[31,0]]}
for s in sc:
 if s['id'] not in env:env[s['id']]=[[0,1.05 if s.get('accent') else .96],[4,1.0],[s['len']-.8,1]]
cfg=dict(tracks=tracks,events=events,env=env)
Path('sound.json').write_text(json.dumps(cfg,ensure_ascii=False),encoding='utf8')
def audio(k):
 with wave.open('snd/'+k+'.wav') as w:
  assert w.getframerate()==R and w.getnchannels()==2 and w.getsampwidth()==2
  return np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype('f4')/32768
def encode(k):
 mp=Path('snd/'+k+'.mp3')
 if not mp.exists() or mp.stat().st_mtime<Path('snd/'+k+'.wav').stat().st_mtime:sp.run(['ffmpeg','-loglevel','error','-y','-i','snd/'+k+'.wav','-c:a','libmp3lame','-b:a','192k',str(mp)],check=True)
for k in set(m['k'] for m in tracks+events if m['k']):encode(k)
if 'skip' in sys.argv:sys.exit()
out=np.memmap('program.f32',dtype='f4',mode='w+',shape=(length*R,2))
out[:]=0
for j,m in enumerate(tracks):
 if not m['k']:continue
 a=audio(m['k'])
 stop=at[tracks[j+1]['page']] if j+1<len(tracks) else length
 start,seek=m['start'],m['seek'];fade=0 if j==len(tracks)-1 or tracks[j+1]['page'] in ('ad','five') else 1.25
 n=round((stop-start+fade)*R)
 val=a[seek*R:seek*R+n]
 if len(val)<(stop-start)*R-1:raise Exception(m,len(val)/R)
 f=min(len(val),int((1.55 if j==0 else 2.6 if m['page']=='ad' else .67 if m['page']=='london' else 1.24)*R))
 val[:f]*=np.linspace(0,1,f,dtype='f4')[:,None]
 if fade>0:
  f=int(fade*R);val[-f:]*=np.linspace(1,0,f,dtype='f4')[:,None]
 val*=m['gain']
 i=round(start*R)
 out[i:i+len(val)]+=val
 del val,a
for s in sc:
 start=s['start']*R;n=s['len']*R;a=env[s['id']]
 out[start:start+n]*=np.interp(np.arange(n)/R,*zip(*a))[:,None]
for e in events:
 a=audio(e['k']);i=round((at[e['page']]+e['t'])*R)
 out[i:i+len(a)]+=e['gain']*a
out.flush()
sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i','program.f32','-af','volume=1.12,alimiter=limit=0.89:attack=5:release=100:level=0:latency=1','-c:a','pcm_s16le','mix.wav'],check=True)
print('mix',length,len(events),flush=True)

