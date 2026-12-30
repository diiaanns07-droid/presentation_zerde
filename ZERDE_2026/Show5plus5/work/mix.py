import subprocess as sp, json, numpy as np, wave, os, sys, pathlib
from pathlib import Path
os.chdir(Path(__file__).parent);R=48000
sc=json.loads(Path('scenes.json').read_text(encoding='utf8'))
at={s['id']:s['start'] for s in sc}
length=sc[-1]['start']+sc[-1]['len']
# name, bed, initial position, entrance, gain
cues=[('burn','snow',0,1.55,.35),('welcome','home',0,0,.36),('wait','train',0,0,.48),('third','awards',0,0,.45),('pic001','dance',0,0,.50),('pic037','jingle',0,0,.47),('pic083','deck',0,0,.49)]
tracks=[{'page':pg,'k':k,'seek':seek,'delay':de,'start':at[pg]+de,'gain':v} for pg,k,seek,de,v in cues]
fx=[('burn',0,'burn',.54),('burn',10.32,'magic',.29),('title',3.8,'magic',.28),('ad',0,'rev',.53),('ad',12.72,'magic',.35),('third',.1,'magic',.30),('second',.1,'magic',.30),('first',.1,'magic',.33),('five',.55,'magic',.21)]
for s in sc:
 for x in s['b']:
  if x['effect']=='snap':fx.append((s['id'],max(0,x['at']-.05),'snap',.44))
events=[dict(page=pg,t=off,k=k,gain=vol) for pg,off,k,vol in fx]
env={'burn':[[0,.75],[6,1.18],[10,.84],[14,1]],'wait':[[0,1],[3.25,.50],[3.85,1.14],[7.3,.6],[7.8,1.08],[11,1]],'chase':[[0,1],[3.6,.49],[4.25,1.12],[12,1]],'ad':[[0,.68],[6,.9],[10.8,.88],[12.6,.16],[13.4,.25],[14.4,.96],[22,1]],'pic100':[[0,1],[.4,1],[3,0]]}
for s in sc:
 if s['id'] not in env:env[s['id']]=[[0,1],[s['len'],1]]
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

