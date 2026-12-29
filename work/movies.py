"""Add selectable Russian subtitles and chapter stops to the two stand-alone movies.
Run python work/movies.py air cat after node work/capture.cjs --full both.
Add --test to use the short capture.cjs rehearsal files. Originals are preserved.
"""
from pathlib import Path
import base64, hashlib, json, os, re, subprocess, sys
W=Path(__file__).resolve().parent
OUT=W/'movies'
OUT.mkdir(exist_ok=True)
labels={0:'Годовой отчёт',6:'Зерде TV',7:'Новости «Зерде»',19:'Свои в офисе',
    80:'Одна из двух',20:'Офисная кухня',23:'Мандарины и Оливье',24:'Пять фото',
    29:'Следим за подарками',33:'Вокруг света',40:'Кто под маской?',44:'Блиц',50:'Сверим счёт',
    51:'Круг своих',57:'Три слова на будущий год',60:'Слово команде',61:'Награждение',
    64:'Две финалистки',67:'Главная пауза',69:'Главный приз',70:'Все в кадр',72:'Последний лист',74:'С Новым годом!'}
names={'air':('Zerde_Air_2026','Зерде TV · Прямой эфир'),'cat':('Zerde_Mandarin_2026','Зерде TV · Кто пустил кота в эфир?')}
def load(f):
    return json.loads(f.read_text(encoding='utf-8-sig'))
def execfile(*args):
    return subprocess.run(args,check=True,stdout=subprocess.PIPE,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)).stdout.decode('utf-8','replace')
def stamp(n):
    return f'{n//3600000:02d}:{n//60000%60:02d}:{n//1000%60:02d},{n%1000:03d}'
def wrap(t):
    if len(t)<=39:return t
    points=[m.start() for m in re.finditer(r'\s+',t)]
    def penalty(i):
        a,b=t[:i],t[i+1:]
        return abs(len(a)-len(b))+14*(len(a.split()[-1])<3)+28*b.startswith(('—','и '))+20*(max(len(a),len(b))>42)-4*a.endswith(('.','!','?',','))
    k=min(points,key=penalty)
    return t[:k]+'\n'+t[k+1:]
def prepare(key, test):
    root,title=names[key]
    stub='capture.'+key+('.test' if test else '')
    if test:root+='_test'
    stats=load(W/(stub+'.json'))
    total=stats['seconds']*1000
    script=load(W/(key+'-script.json'))
    clips=load(W/(key+'-audio.json'))
    if len(clips)!=len(script) or stats['variant']!=key:raise ValueError(key)
    if not test and (total!=sum(s['len'] for s in script)*1000 or [s['id'] for s in script]!=[s['orig'] for s in stats['scenes']]):
        raise ValueError('Different programme')
    current=0
    chapters=[]
    speech=[]
    for scene,group in zip(script,clips):
        if current>=total:break
        if scene['id'] in labels:chapters.append((current,labels[scene['id']]))
        for row in group:
            start=current+round(row['at']*1000)
            if start>=total:continue
            if not any(c['text']==row['text'] and c['at']==row['at'] for c in scene['voice']):
                raise ValueError('Unexpected speech at '+str(start))
            speech.append((start,round(row['dur']*1000),row['text']))
        current+=scene['len']*1000
    srt=OUT/(root+'.srt')
    cues=[]
    for i,(a,d,text) in enumerate(speech):
        lim=speech[i+1][0]-40 if i<len(speech)-1 else total
        b=min(lim,a+max(d+190,860,min(5200,len(text)*52)))
        if b<=a:raise ValueError((a,b))
        cues.append(f'{i+1}\n{stamp(a)} --> {stamp(b)}\n{wrap(text)}\n\n')
    srt.write_text(''.join(cues),encoding='utf-8-sig')
    meta=OUT/(root+'.ffmeta')
    data=f';FFMETADATA1\ntitle={title}\nartist=Зерде TV\n'
    for i,(at,chapter) in enumerate(chapters):
        end=chapters[i+1][0] if i+1<len(chapters) else total
        data+=f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={at}\nEND={end}\ntitle={chapter}\n'
    meta.write_text(data,encoding='utf-8')
    if '--text' in sys.argv:
        print('Subtitles and chapters',root,len(speech),len(chapters))
        return
    dst=OUT/(root+'.mp4')
    temp=OUT/(root+'.making.mp4')
    src=W/(stub+'.mp4')
    if stats.get('bytes')!=src.stat().st_size:raise ValueError('Input mismatch')
    execfile('ffmpeg','-hide_banner','-nostdin','-v','error','-y','-i',src,'-i',srt,'-f','ffmetadata','-i',meta,
        '-map','0:v:0','-map','0:a:0','-map','1:0','-map_metadata','2','-map_chapters','2',
        '-metadata:s:a:0','language=rus','-metadata:s:s:0','language=rus','-metadata:s:s:0','handler_name=Русские субтитры',
        '-c:v','copy','-c:a','copy','-c:s','mov_text','-disposition:s:0','0','-movflags','+faststart',temp)
    info=json.loads(execfile('ffprobe','-v','error','-show_chapters','-show_streams','-of','json',temp))
    assert [c['tags']['title'] for c in info['chapters']]==[title for _,title in chapters]
    vi,au,sub=info['streams'][:3]
    assert vi['codec_name']=='h264' and au['codec_name']=='aac' and sub['codec_name']=='mov_text'
    assert vi['nb_frames']==str(stats['videoN']) and int(au['sample_rate'])==stats['sr'] and au['channels']==2
    assert abs(float(vi['duration'])-total/1000)<.03 and abs(float(au['duration'])-total/1000)<.06
    subs=execfile('ffmpeg','-v','error','-i',temp,'-map','0:s:0','-f','srt','pipe:1')
    check_srt=lambda s:re.sub(r'\s+',' ',s).strip()
    assert check_srt(subs)==check_srt(''.join(cues)),'subtitle text or timing mismatch'
    # Encoded programme material must remain bit-for-bit intact after the remux.
    def verify(f):
        return execfile('ffmpeg','-v','error','-i',f,'-map','0:v:0','-map','0:a:0','-c','copy','-f','streamhash','-hash','sha256','pipe:1')
    if verify(src)!=verify(temp):raise ValueError('Media hash mismatch')
    os.replace(temp,dst)
    print(dst.name,dst.stat().st_size,'bytes',len(cues),'subtitles',len(chapters),'chapters',total/1000,'s, audio and video identical')
if __name__=='__main__':
    for key in sys.argv[1:]:
        if key in names:prepare(key,'--test' in sys.argv)

