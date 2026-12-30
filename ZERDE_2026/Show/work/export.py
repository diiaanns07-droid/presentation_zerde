from pathlib import Path
import subprocess as sp, json, time, os, math
sc=json.loads(Path('work/scenes.json').read_text(encoding='utf-8'))
files=[];tags=[';FFMETADATA1','title=Зерде • Год, который не поместился в отчёт','artist=Учебный центр «Зерде»']
for s in sc:
 p=Path('work/segments/%02d_%s.mp4'%(s['i'],s['id']))
 assert p.exists(),p
 dur=float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]))
 assert abs(dur-s['len'])<.003,(p,dur)
 files.append("file '"+p.relative_to('work').as_posix()+"'")
 tags+=['[CHAPTER]','TIMEBASE=1/1000','START='+str(int(s['start']*1000)),'END='+str(int((s['start']+dur)*1000)),'title='+s['name']]
Path('work/all.txt').write_text('\n'.join(files)+'\n',encoding='ascii')
Path('work/chapters.meta').write_text('\n'.join(tags)+'\n',encoding='utf8')
op=Path('work/master.mp4')
sp.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i','work/all.txt','-i','work/mix.wav','-i','work/chapters.meta','-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-c:v','copy','-af','volume=-1.8dB','-c:a','aac','-b:a','256k','-movflags','+faststart',str(op)],check=True)
os.replace(op,'outputs/Zerde_2026.mp4')
print('muxed',flush=True)
sp.run(['ffmpeg','-v','error','-xerror','-i','outputs/Zerde_2026.mp4','-map','0:v','-map','0:a','-f','null','-'],check=True)
print('decoded',flush=True)
