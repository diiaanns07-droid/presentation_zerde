"""Cross-check offline recordings against every spoken line in the programme.
Run from root with Python 3 + numpy, ffmpeg, and a capture made with capture.cjs.
python work/review-sound.py capture.air capture.cat
Use --sample when working on a 46 s rehearsal, --sound to skip video decode.
"""
from pathlib import Path
import base64, hashlib, json, os, re, sys, subprocess, tempfile
import numpy as np
base=Path(__file__).resolve().parent
sr=6000
def read(file):
    return json.loads(file.read_text(encoding='utf-8-sig'))
def call(args, data=None, level='error'):
    r=subprocess.run(['ffmpeg','-nostdin','-nostats','-v',level,'-hide_banner','-threads','2',*args],
        input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if r.returncode or (level=='error' and r.stderr):
        raise ValueError(r.stderr[-580:].decode('utf-8','replace'))
    return r.stdout,r.stderr.decode('utf-8','replace')
def decode(input, data=None):
    return np.frombuffer(call(['-i',input,'-map','0:a','-ac','1','-ar',str(sr),'-f','f32le','pipe:1'],data)[0],'<f4')
def motioncheck(file):
    call(['-xerror','-i',file,'-an','-map','0:v','-f','null','-'])
def match(a,b,t):
    center=int(round(t*sr))
    # Use silence-trimmed reference audio and compare its shape, not the volume of the music.
    hot=np.flatnonzero(np.abs(b)>max(.002,.035*np.max(np.abs(b))))
    start=max(0,hot[0]-36)
    stop=min(len(b),hot[-1]+36)
    clip=b[start:stop].astype('float64')
    clip-=clip.mean()
    n=len(clip)
    i0=max(0,center+start-int(sr*.48))
    part=a[i0:center+stop+int(sr*.48)].astype('float64')
    if len(part)<n: return (0.,0.,0.,0.)
    p=1 << int(len(part)+n-2).bit_length()
    dot=np.fft.irfft(np.fft.rfft(part,p)*np.fft.rfft(clip[::-1],p),n=p)[n-1:len(part)]
    sums=np.r_[0,np.cumsum(part*part)]
    corr=dot/np.sqrt(np.maximum((sums[n:]-sums[:-n])*np.dot(clip,clip),1.e-12))
    k=int(np.argmax(corr))
    delay=1000*(i0+k-center-start)/sr
    win=min(n,round(sr*.60))
    def piece(h):
        u,v=clip[h:h+win],part[k+h:k+h+win]
        return np.dot(u,v)/max(1e-8,np.linalg.norm(u)*np.linalg.norm(v))
    return round(delay,1),round(float(corr[k]),4),round(float(piece(0)),4),round(float(piece(n-win)),4)
def inspect(name,cache):
    if not re.fullmatch(r'[a-zA-Z0-9_.-]+',name):raise ValueError('local stem required')
    media=base/(name+'.mp4')
    log=read(base/(name+'.json'))
    key=log['variant']
    if key not in ('cat','air'):raise ValueError('unknown recording')
    origin=base/'backup0313' if '--reserve' in sys.argv else base
    script=read(origin/(key+'-script.json'))
    voice=read(origin/(key+'-audio.json'))
    duration=log['seconds']
    assert len(voice)==len(script)
    wave=decode(media)
    assert abs(len(wave)/sr-duration)<.05,('decode duration',len(wave)/sr)
    current=0
    qa={'variant':key,'duration':duration,'retained':log['retainedFps'],'periods':log['periods'],'voice':[]}
    for s,lines in zip(script,voice):
        if current>=duration:break
        for c in lines:
            time=current+c['at']
            if time+1.3>duration:continue
            mp3=base64.b64decode(c['src'].split(',')[1])
            temp=cache/(hashlib.sha256(mp3).hexdigest()[:28]+'.bin')
            if not temp.exists():temp.write_bytes(decode('pipe:0',mp3).tobytes())
            ref=np.fromfile(temp,dtype='<f4')
            delay,ratio,first,last=match(wave,ref,time)
            qa['voice'].append(dict(t=round(float(time),3),text=c['text'][:22],delayMs=delay,similarity=ratio,head=first,tail=last,id=s['id']))
        current+=s['len']
    _,trace=call(['-i',media,'-vn','-af','ebur128=peak=true','-f','null','-'],level='info')
    qa['level']=trace.split('Summary:')[-1]
    assert 'LUFS' in qa['level']
    result=qa['voice']
    warn=[x for x in result if x['similarity']<.70 or min(x['head'],x['tail'])<.52 or abs(x['delayMs'])>100]
    print(name,'lines',len(result),'min match',min(x['similarity'] for x in result),'review',len(warn),warn[:4],qa['level'].strip(),flush=True)
    if '--sound' not in sys.argv:
        motioncheck(media)
        qa['decodeErrors']=0
        print('video decoded',media.name,flush=True)
    suffix='.audit.json' if '--sample' in sys.argv else '.qa.json'
    (base/(name+suffix)).write_text(json.dumps(qa,ensure_ascii=False,indent=1),encoding='utf-8')
if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='voice-check-',dir=base) as d:
        for n in sys.argv[1:]:
            if not n.startswith('--'):inspect(n,Path(d))

