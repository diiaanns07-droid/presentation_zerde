// Audio master for the show. Start at project root with node work/festival/master.cjs.
const fs=require('node:fs'),{spawnSync}=require('node:child_process')
const dir=__dirname
const cuts=[96,132,118,104]
const originals=fs.readdirSync(dir)
const names=cuts.map(t=>originals.find(n=>n.startsWith('music-'+t+'s-')&&n.endsWith('.wav')))
const ins=[],filters=[]
for (let [i,file] of names.entries()) {
 if(!file) throw Error('Missing source '+cuts[i])
 const run=spawnSync('ffmpeg',['-hide_banner','-i',file,'-af','loudnorm=I=-15.5:TP=-1.5:LRA=9:print_format=json','-f','null','-'],{cwd:dir,encoding:'utf8',windowsHide:true})
 if(run.status!==0)throw Error(run.stderr.slice(-200))
 const r=JSON.parse(run.stderr.slice(run.stderr.lastIndexOf('{'),run.stderr.lastIndexOf('}')+1))
 console.log(i,cuts[i],'s  input',r.input_i,'peak',r.input_tp)
 const meter='loudnorm=I=-15.5:TP=-1.5:LRA=9:measured_I='+r.input_i+':measured_TP='+r.input_tp+':measured_LRA='+r.input_lra+':measured_thresh='+r.input_thresh+':offset='+r.target_offset+':linear=true'
 ins.push('-i',file)
 filters.push('['+i+':a]'+meter+',aresample=44100,apad,atrim=duration='+cuts[i]+',afade=t=in:d=0.04,afade=t=out:st='+(cuts[i]-.65)+':d=0.6[s'+i+']')
}
filters.push(cuts.map((_,i)=>'[s'+i+']').join('')+'concat=n='+cuts.length+':v=0:a=1[m]')
const r=spawnSync('ffmpeg',['-v','error','-y',...ins,'-filter_complex',filters.join(';'),'-map','[m]','-map_metadata','-1','-ar','44100','-b:a','160k','holiday.mp3'],{cwd:dir,encoding:'utf8',windowsHide:true})
if(r.status)throw Error(r.stderr.slice(-700))
console.log('Music ready',fs.statSync(dir+'/holiday.mp3').size)

