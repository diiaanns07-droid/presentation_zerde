"""Reusable local reference cache for reviewing recordings. No downloads. """
from pathlib import Path
import sys, time, runpy, hashlib, base64
root=Path(__file__).resolve().parent
q=runpy.run_path(str(root/'review-sound.py'))
refs=root/'check-audio'
refs.mkdir(exist_ok=True)
def prepare():
    count=0; used=set();t=time.monotonic()
    for key in ('air','cat'):
        for rows in q['read'](root/(key+'-audio.json')):
            for cue in rows:
                audio=base64.b64decode(cue['src'].split(',')[1])
                h=hashlib.sha256(audio).hexdigest()[:28]
                dest=refs/(h+'.bin')
                if not dest.exists():
                    x=q['decode']('pipe:0',audio).tobytes()
                    assert len(x)>200 and len(x)%4==0
                    dest.write_bytes(x)
                used.add(h);count+=1
        print(key,'decoded',count,'cues,',len(used),'distinct.',round(time.monotonic()-t,2),'seconds',flush=True)
if __name__=='__main__':
    prepare()
    for name in sys.argv[1:]:
        if not name.startswith('--'):
            stamp=time.monotonic()
            q['inspect'](name,refs)
            print('Checked',name,'in',round(time.monotonic()-stamp,2),'seconds',flush=True)

