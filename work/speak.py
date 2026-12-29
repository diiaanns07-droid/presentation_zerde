"""Synthesize the two local Russian voice tracks. Run from the workspace root."""
import base64, hashlib, json, os, re, subprocess, sys, time
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from voicetest import load, SynthesisConfig
import numpy as np

W = Path('work')
CACHE = W / 'speak-cache'
CACHE.mkdir(exist_ok=True)
RATE = 22050
CHECK = 'Раз, два. Зерде, как меня слышно на последнем ряду?'
MODEL = {'air': 'irina', 'cat': 'dmitri'}
VOICE = {'air': (.97, .58, .62), 'cat': (1.078, .59, .65)}

# Spell out codes for Russian eSpeak. Original spelling stays in subtitles.
READ = {'Dreame L50 Ultra':'Дрими эл пятьдесят ультра',
        'Dreame Z40 AquaCycle Pro':'Дрими зэт сорок аква сайкл про',
        'LRT':'эл эр ти','PECB':'пи и си би','iPhone':'айфон','Excel':'Эксель',
        'аға':'ага', 'Жаңа жыл құтты болсын':'Жанга жыл кутты болсын',
        'ИИ':'и-и', '«Б»':'бэ','«В»':'вэ','«А»':'а'}
SOUNDS = {
    'ʑˈerdʲi':'zɛrdˈɛ', 'dʲˈiʌs':'dʲiˈɑs', 'dʲˈimʌʃ':'dʲimˈɑʃ',
    'danˈɑ':'dˈɑna', 'ɡˈuɭnʌr':'ɡuɭnˈɑr','ˈɑjym':'ajˈym',
    'ˈɑjfʌn':'ajfˈon','ˈɛksʲiɭ':'ɛksˈɛɭʲ', 'ʒˈɑnɡa ʒˈyɭ kˈutty bˈoɭsyn':'ʒanɡˈɑ ʒˈyɭ kuttˈy bˈoɭsyn',
    'kʌzaxtʲˈeɭʲikʌm':'kʌzaxtʲiɭʲikˈom','kʌzatˈomprʌm':'kʌzatˌomprˈom',
    'kʌzaxtʲɪɭʲikˈoma':'kʌzaxtʲiɭʲikˈoma', 'rʲˈɑdu':'rʲʌdˈu',
    'aɭˈɑkʌɭ':'aɭakˈoɭʲ','ajsˈuɭu':'ajsuɭˈu','ʒajdˈɑrɭy':'ʒajdarɭˈy',
    'aˈjauɭy':'ajauɭˈy',
    'kʌkʃˈɛtʌu':'kʌkʃɛtˈɑu', 'pʌɭumˈɑrʌfʌn':'pʌɭumarʌfˈon',
    'vʲibʲˈinʌrʲi':'vʲibʲinˈɑrʲi','zˈɛt sʌrˈok':'zˈɛt sˈorʌk',
    'sammʲˈitʲi':'sˈɑmʲitʲi',
    'tʲipʲˈerɪ^':'tʲipʲˈerʲ',
}
def spoken(v, text):
    for k, rep in READ.items():
        text = text.replace(k, rep)
    text = text.replace('…','...').replace('«','').replace('»','').replace('?!','?')
    out = []
    for phonemes in v.phonemize(text):
        ph = ''.join(phonemes).strip()
        for k, rep in SOUNDS.items():
            ph = ph.replace(k, rep)
        if 'и-и' in text:
            ph = ph.replace(' ɪɪ ', ' ˈi ˈi ').replace(' ɪˈi.', ' ˈi ˈi.')
        if 'Очные занятия по и-и' in text:
            # Keep both letters audible between the prepositions.
            ph = ph.replace('pˈo ˈi ˈi f', 'pʌ ˈi, ˈi f')
        if 'Улики у него во рту' in text:
            ph = ph.replace('vˈo rtˈu', 'vʌrtˈu')
        if ph.strip('.,! ?;:'):
            out.append(ph)
    return out

def read_script(key):
    return json.loads((W / (key + '-script.json')).read_text(encoding='utf-8-sig'))

def digest(obj):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False).encode()).hexdigest()[:24]

def trim(x):
    win = 220
    peak = np.abs(x)
    hot = np.flatnonzero(peak > .007 * peak.max())
    if len(hot):
        x = x[max(0,hot[0]-win*4):hot[-1]+win*7]
    return x

def synth(v, key, text):
    # The long dash produces a half-second pause in this particular voice.
    # Keep the printed punctuation but read the beat cues as single phrases.
    if key == 'air' and text.startswith(('Вилки в сторону!', 'Мандарины — хлоп!')):
        text = text.replace(' — ', ' ')
    ph = spoken(v, text)
    dst = CACHE / (key+'-'+digest([MODEL[key], VOICE[key], ph, 'raw1'])+'.npy')
    if not dst.is_file():
        speed, ns, nw = VOICE[key]
        cfg = SynthesisConfig(length_scale=speed, noise_scale=ns, noise_w_scale=nw)
        chunks = []
        for sent in ph:
            if chunks:
                chunks.append(np.zeros(int(RATE*.11), np.float32))
            raw = v.phoneme_ids_to_audio(v.phonemes_to_ids(list(sent)), cfg)
            assert np.isfinite(raw).all() and np.abs(raw).max() > 1.e-4, (text, ph)
            chunks.append(trim(raw / np.abs(raw).max()).astype(np.float32))
        x = np.concatenate(chunks)
        tmp = dst.with_suffix('.'+str(os.getpid())+'.npy')
        np.save(tmp, x)
        tmp.replace(dst)
    return dst

def prime(key):
    v = load(MODEL[key])
    assert v.config.sample_rate == RATE
    script = read_script(key)
    texts = list(dict.fromkeys([CHECK] + [r['text'] for s in script for r in s['voice'] if not r.get('cue')]))
    t = time.monotonic()
    paths = {}
    for i, text in enumerate(texts, 1):
        paths[text] = synth(v,key,text)
        if i % 25 == 0 or i == len(texts):
            print(key, 'speech', i, '/', len(texts), round(time.monotonic()-t,1),'s',flush=True)
    return key, paths, script

# BS.1770 K-weighting, then 400 ms blocks on a 100 ms hop. The extra FFT
# padding lets the filter decay. Mono measurement, no dual-mono compensation.
@lru_cache(maxsize=36)
def k_curve(size, rate):
    z = np.exp(-2j*np.pi*np.fft.rfftfreq(size))
    k = np.tan(np.pi*1681.974450955533/rate)
    q = .7071752369554196
    h = 10**(3.999843853973347/20)
    b = h**.4996667741545416
    curve = (h*(1-z)**2 + b*k/q*(1-z*z)+k*k*(1+z)**2) / (
        (1-z)**2+k/q*(1-z*z)+k*k*(1+z)**2)
    k = np.tan(np.pi*38.13547087602444/rate)
    q = .5003270373238773
    return curve * (1-z)**2*(1+k/q+k*k) / ((1-z)**2+k/q*(1-z*z)+k*k*(1+z)**2)

def lufs(x, fs=RATE):
    hop = round(.1*fs)
    n = max(len(x),hop*4)
    size = 1 << (n+round(.06*fs)-1).bit_length()
    z = np.fft.irfft(np.fft.rfft(x,n=size)*k_curve(size,fs))[:n]
    e = np.concatenate(([0], np.cumsum(z*z)))
    p = (e[4*hop::hop]-e[:-4*hop:hop])/(4*hop)
    p = p[p>1.17e-7]
    if not len(p):
        raise ValueError('Silent utterance')
    p = p[p>p.mean()*.1]
    return float(-.691+10*np.log10(p.mean()))

FF = ['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-threads','1','-filter_threads','1']
def ff(args, data=None):
    p = subprocess.run(FF+list(map(str,args)),input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,
        creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),timeout=24)
    if p.returncode:
        raise RuntimeError(p.stderr.decode('utf-8','replace'))
    return p.stdout

def count_in(parts, beat):
    out = np.zeros(round(beat*3*RATE),np.float32)
    for i, part in enumerate(parts):
        n = round(i*beat*RATE)
        if len(part) > (.985*beat)*RATE:
            part = np.frombuffer(ff(['-f','f32le','-ar',RATE,'-ac','1','-i','pipe:0',
                '-af','atempo=%.5f'%(len(part)/(.94*beat*RATE)), '-f','f32le','pipe:1'],part.tobytes()),'<f4')
        end = min(len(out),n+len(part))
        out[n:end] = part[:end-n]
    return out

def master(task):
    key, index, at, slot, text, src, numbers = task
    rate = round(RATE*(1.042 if key=='cat' else 1))
    beat = ({9.2:.8,23.5:2/3,39.85:.45}.get(at) if index==83 else None)
    code = digest([src.stem, 'mix2', slot, rate, beat])
    target = CACHE / (code+'.mp3')
    report = CACHE / (code+'.json')
    if report.exists() and target.exists():
        meta = json.loads(report.read_text())
    else:
        if beat and text == 'Три! Два! Один!':
            x = count_in([np.load(f) for f in numbers],beat*rate/RATE)
        else:
            x = np.load(src)
        natural = len(x)/rate
        tempo = max(1.,natural/max(.4,slot-.19))
        x[:200] *= np.sin(np.linspace(0,np.pi/2,200))**2
        x[-460:] *= np.cos(np.linspace(0,np.pi/2,460))**2
        gain = -14.42-lufs(x,rate)
        data = x.astype('<f4',copy=False).tobytes()
        for attempt in range(4):
            af = ['highpass=f=68']
            if tempo > 1.001:
                af += ['atempo=%.6f'%tempo]
            af += ['aresample=44100', 'volume=%.4fdB'%gain, 
                   'alimiter=limit=.799:attack=5:release=57:level=0:latency=1',
                   'aresample=22050']
            ff(['-y','-f','f32le','-ar',rate,'-ac','1','-i','pipe:0',
                '-af',','.join(af),'-codec:a','libmp3lame','-b:a','64k','-ar',RATE,'-ac','1',
                '-write_xing','1','-map_metadata','-1',target],data)
            pcm = np.frombuffer(ff(['-i',target,'-ar','44100','-ac','1','-f','f32le','pipe:1']),'<f4')
            dur = len(pcm)/44100
            level = lufs(pcm,44100)
            peak = float(abs(pcm).max())
            if dur >= slot-.06:
                tempo *= dur/(slot-.17)
            elif peak>.979:
                gain -= 1.25
            elif abs(level+15) > .72 and attempt<2:
                gain += -15-level
            else:
                break
        assert dur<slot and peak<1 and -19<level<-11, (key,index,at,peak,level,dur,slot)
        meta = dict(dur=round(dur,4),lufs=round(level,2),peak=round(peak,4),
                    rate=round(tempo,3),natural=round(natural,3),file=target.name)
        report.write_text(json.dumps(meta),encoding='utf-8')
    if index==-1:
        (W/('check-'+key+'.mp3')).write_bytes(target.read_bytes())
    return dict(key=key,id=index,at=at,slot=slot,text=text,**meta)

def encode(result):
    tasks = {}
    for key, paths, script in result:
        v = load(MODEL[key])
        num = [synth(v,key,w) for w in ('Три!','Два!','Один!')]
        tasks[key] = [(key,-1,0,10,CHECK,paths[CHECK],num)]
        for s in script:
            lines = [r for r in s['voice'] if not r.get('cue')]
            for line, end in zip(lines,[a['at'] for a in lines[1:]]+[s['len']]):
                t, text = line['at'],line['text']
                if s['id']==83:
                    end = {4.1:6.,18:19.52}.get(t,end)
                tasks[key].append((key,s['id'],t,round(end-t,4),text,paths[text],num))
    total = sum(map(len,tasks.values()))
    queue = [rows[n] for n in range(max(map(len,tasks.values()))) for rows in tasks.values() if n<len(rows)]
    start = time.monotonic()
    ready = {key:[] for key in tasks}
    with ThreadPoolExecutor(6) as pool:
        for i, row in enumerate(pool.map(master,queue),1):
            key = row['key']
            ready[key].append(row)
            if i%30==0 or i==total:
                print('master',i,'/',total, round(time.monotonic()-start,1),'s',flush=True)
            if len(ready[key]) == len(tasks[key]):
                script = next(r[2] for r in result if r[0]==key)
                rows = ready[key]
                payload = [[dict(at=r['at'],text=r['text'],dur=r['dur'],
                    src='data:audio/mpeg;base64,'+base64.b64encode((CACHE/r['file']).read_bytes()).decode())
                    for r in rows if r['id']==s['id']] for s in script]
                data = json.dumps(payload,ensure_ascii=False,separators=(',',':'))
                (CACHE/(key+'-meter.json')).write_text(json.dumps(rows,ensure_ascii=False),encoding='utf-8')
                tmp = CACHE / (key+'-complete.json')
                tmp.write_text(data,encoding='utf-8')
                tmp.replace(W/(key+'-audio.json'))
                print(key,'ready',len(payload),'scenes',len(rows)-1,'phrases',
                      'mean LUFS', round(np.mean([r['lufs'] for r in rows]),2),
                      'peak',max(r['peak'] for r in rows),'tempo',max(r['rate'] for r in rows),flush=True)

def main():
    with ThreadPoolExecutor(2) as pool:
        result = list(pool.map(prime, MODEL))
    if '--prime' not in sys.argv:
        encode(result)

if __name__ == '__main__':
    main()
    # Some Windows eSpeak builds wait forever during DLL teardown when the
    # synthesizer was created on a worker. All files and pools are closed now.
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)
