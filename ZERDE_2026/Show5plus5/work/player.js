(()=>{
'use strict'
const elem=n=>document.getElementById(n),cnv=elem('projection'),help=elem('help'),file=elem('local'),flame=elem('flame'),lamp=elem('lamp')
const $=JSON.parse(elem('data').textContent),list=$.scenes,a=$.audio,assets={fire:flame},last=list.length-1
let mode=false,paused=false,active=0,old=null,oldTime=0,at=0,held=0,generation=0,loading=false,frame=0,started=false,armedAt=-5000,scheduled=null,version=0
const album=33;let usedNavigation=false,lag=0;const reads=new Map(),createCanvas=(w,h)=>{const m=document.createElement('canvas');m.width=w;m.height=h;return m}
const screen=theatre(cnv,assets,createCanvas)
function blob(key,type){
 const raw=atob(key),b=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i)
 return new Blob([b],{type})
}
function ready(k){
 if(!k)return Promise.resolve()
 if(reads.has(k))return reads.get(k)
 if(!$.images[k]){console.warn('Фото не найдено',k);return Promise.resolve()}
 const tag=new Image()
 tag.decoding='async';assets[k]=tag
 let entry=new Promise((ok,nok)=>{tag.onload=ok;tag.onerror=()=>nok(Error('Файл '+k))})
 tag.src='data:image/jpeg;base64,'+$.images[k];reads.set(k,entry)
 return entry
}
function preload(n){
 const s=list[n];if(!s||n<4)return Promise.resolve()
 let keys=s.b.flatMap(b=>b.pic.split(' '))
 if(n===4)keys.push('laugh2')
 if(s.id==='ad')keys.push('wheel','lights')
 if(s.id==='strength')keys.push('W03');if(s.id==='chase')keys.push('W29')
 return Promise.all([...new Set(keys)].map(ready))
}
function alertLine(msg,sec=1250){
 elem('msg').textContent=msg;elem('msg').style.opacity='1'
 clearTimeout(scheduled);scheduled=setTimeout(()=>elem('msg').style.opacity='0',sec)
}
let ctx,bus,music=null,cache={},fx=[],gain=.9,silent=false,custom=null,customLabel=''
// Only files supplied locally for this performance. No remote player or network fetch.
const library=[]
const supportedFiles=[
 [27,['Last Christmas.mp3','01.mp3','01.m4a','01.wav','Mix.mp3','Mix.m4a']],
 [233,['All I Want for Christmas Is You.mp3','02.mp3','02.m4a','02.wav']],
 [450,['Jana jyl.mp3','03.mp3','03.m4a','03.wav','Final.mp3']]
]
function sourceRow(cue,el){
 const item={cue,el,ok:false,playing:false,failed:false,amp:0,i:0,a0:0,dur:0,begin:0,to:0,trim:1}
 el.preload='auto';el.loop=true;el.volume=0;library.push(item)
 el.addEventListener('loadeddata',()=>{item.ok=true;if(ctx&&active>3)updateLocal(list[active])})
 return item
}
if(typeof location!=='undefined'&&location.protocol==='file:'&&typeof Audio==='function'){
 for(const [cue,files] of supportedFiles){
  const e=sourceRow(cue,new Audio())
  e.el.addEventListener('error',()=>{e.ok=false;e.failed=false;e.playing=false;e.i++;if(files[e.i])e.el.src='./'+encodeURIComponent(files[e.i])})
  e.el.src='./'+encodeURIComponent(files[0])
 }
}
function cueFade(e,to,duration){
 e.a0=e.amp;e.to=to;e.dur=duration;e.begin=ctx.currentTime
}
function updateLocal(s){
 const want=s.i<4||custom?null:library.findLast(e=>e.ok&&!e.failed&&s.start>=e.cue)
 const crossing=library.some(a=>a.playing&&a!==want)
 for(const e of library){
  if(s.i<4||custom){
   e.el.volume=0;e.el.pause();e.playing=false;e.amp=e.to=0;e.dur=0
   continue
  }
  if(e===want&&e.playing)continue
  if(e===want){
   e.el.volume=0;e.el.currentTime=0;e.playing=true
   cueFade(e,1,crossing?7.2:2.65)
   e.el.play().catch(()=>{e.playing=false;e.failed=true;e.amp=0;e.to=0})
  }else if(e.playing){e.playing=false;cueFade(e,0,7.2)}
 }
}
function volumeLocal(s,q,level){
 let on=false
 for(const e of library){
  if(!e.ok)continue
  let p=e.dur?Math.max(0,Math.min(1,(ctx.currentTime-e.begin)/e.dur)):1
  const k=Math.sin(.5*Math.PI*p),j=Math.cos(.5*Math.PI*p)
  e.amp=Math.hypot(e.a0*j,e.to*k)
  if(p>=1)e.amp=e.to
  const albumGain=.15+.048*Math.min(1,Math.max(0,(s.start+q-298)/6))
  e.el.volume=silent||s.i<4?0:Math.max(0,Math.min(.52,e.amp*albumGain*gain*level*e.trim))
  if(e.playing)on=true
  if(!e.playing&&e.amp<.0001&&!e.el.paused)e.el.pause()
 }
 return on
}
function loadSlot(name) {
 let n=name.toLowerCase().replace(/[\s_.,'’\-()]/g,'')
 if(/^(01|1)(mp3|wav|m4a|ogg|flac)$|wham|lastchristmas|^mix/.test(n))return 0
 if(/^(02|2)(mp3|wav|m4a|ogg|flac)$|mariah|alliwant|кэри/.test(n))return 1
 if(/^(03|3)(mp3|wav|m4a|ogg|flac)$|2rar|turar|janaj|жаңа|жанаж|тұрар/.test(n))return 2
 return -1
}
async function localFiles(items){
 if(!items.length)return
 beginAudio();if(!ctx)return
 const picked=new Set()
 for(const [n,f] of Array.from(items).entries()){
  let slot=loadSlot(f.name)
  if(slot<0)slot=n
  if(slot>2||picked.has(slot))continue
  const e=library[slot];if(!e)continue
  try{
   const data=await ctx.decodeAudioData(await f.arrayBuffer())
   const samples=data.getChannelData(0),step=Math.floor(data.sampleRate*.4),blocks=[]
   for(let t=0;t+step<samples.length;t+=step){let n=0;for(let i=t;i<t+step;i+=6)n+=samples[i]*samples[i];blocks.push(Math.sqrt(6*n/step))}
   blocks.sort((a,b)=>a-b)
   const loud=blocks[Math.floor(.8*blocks.length)]||.16
   e.trim=Math.min(2.4,Math.max(.35,.16/loud))
   e.el.pause();e.amp=e.to=0;e.failed=false;e.ok=e.playing=false
   if(e.url)URL.revokeObjectURL(e.url)
   e.url=URL.createObjectURL(f);e.el.src=e.url;e.el.load()
   picked.add(slot)
  }catch(err){alertLine('Не удалось прочитать '+f.name,3500)}
 }
 if(picked.size){custom=null;customLabel='';alertLine('Музыка подключена · '+picked.size,1800)}
}
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{e.preventDefault();localFiles(e.dataTransfer.files)})

const trackFor=n=>a.tracks.findLast(c=>list[n].start>=list.find(x=>x.id===c.page).start)
function beginAudio(){
 try{
 if(ctx){if(!paused&&ctx.state!=='running')ctx.resume();return}
 ctx=new AudioContext({latencyHint:'interactive'});bus=ctx.createGain()
 bus.gain.value=silent?0:gain;bus.connect(ctx.destination)
 ctx.resume()
 for(let k of ['burn','snap','magic','rev','snow'])decode(k)
 }catch(e){alertLine('Для звука откройте этот файл в Chrome или Edge',4200)}
}
function decode(k){
 if(k==='local')return Promise.resolve(custom)
 if(!k||!ctx)return Promise.resolve(null)
 if(!cache[k])cache[k]=blob($.sound[k],'audio/mpeg').arrayBuffer().then(ab=>ctx.decodeAudioData(ab))
 return cache[k]
}
function levelAt(page,t){
 let e=a.env[page]
 if(!e)return 1
 for(let i=1;i<e.length;i++){
 let [p,from]=e[i-1],[q,to]=e[i]
 if(t<=q)return from+(to-from)*Math.max(0,(t-p)/(q-p))
 }
 return e.at(-1)[1]
}
function drop(sound,delay){
 if(!sound||!ctx)return
 const t=ctx.currentTime
 try{
 let p=sound.node.gain;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t);p.linearRampToValueAtTime(0,t+delay)
 sound.src.stop(t+delay+.05)
 }catch(e){}
}
function scheduleFX(s,time){
 for(let p of fx)drop(p,.045);fx=[]
 let stamp=generation
 if(!ctx)return
 for(const ev of a.events.filter(v=>v.page===s.id&&v.t+.03>=time)){
 let when=ctx.currentTime+ev.t-time
 decode(ev.k).then(buf=>{
  if(generation!==stamp)return
  let src=ctx.createBufferSource(),node=ctx.createGain()
  src.buffer=buf;src.connect(node);node.gain.value=ev.gain;node.connect(bus)
  src.start(Math.max(ctx.currentTime,when));fx.push({src,node})
 }).catch(err=>console.error(err))
 }
}
function playMusic(s,time,restart){
 if(!ctx)return
 const c=trackFor(s.i),stamp=++version,k=c?.k?(custom?'local':c.k):''
 updateLocal(s)
 if(!k){drop(music,.27);music=null;return}
 if(music&&k===music.k&&(!restart||s.i>=album||k==='local'))return
 drop(music,s.id==='ad'?.18:s.i<5?.2:1.18);music=null
 const wait=Math.max(0,c.start-s.start-time)
 const base=ctx.currentTime
 decode(k).then(buf=>{
 if(stamp!==version||!buf)return
 let src=ctx.createBufferSource(),node=ctx.createGain(),dyn=ctx.createGain()
 src.buffer=buf;src.loop=true;src.connect(node);node.connect(dyn);dyn.connect(bus)
 let play=Math.max(base+wait,ctx.currentTime+.009)
 let pos=(s.start+time-c.start),seek=k==='local'?0:c.seek+Math.max(0,pos)
 const volume=k==='local'?.17:c.gain
 node.gain.value=0
 node.gain.setValueAtTime(0,play);node.gain.linearRampToValueAtTime(volume,play+(s.id==='ad'?2.55:s.id==='burn'?1.42:c.page==='london'?.53:1.15))
 dyn.gain.value=library.some(e=>e.playing)?0:levelAt(s.id,time)
 src.start(play,seek%buf.duration)
 music={src,node,dyn,page:c.page,k}
 }).catch(e=>alertLine('Не удалось открыть музыку. Нажмите R для повтора.',3400))
}
function ahead(){
 if(active>=album){for(let j=album;j<=last;j++){const key=list[j].b[0].pic;if(Math.abs(j-active)>4&&assets[key]){delete assets[key];reads.delete(key)}}if(active>album)preload(active-1).catch(()=>{})}
 for(let j=1;j<=2;j++)preload(active+j).catch(console.error)
 if(ctx&&!custom){
 let t=trackFor(active+1>last?last:active+1),c=trackFor(active)
 if(t?.k)decode(t.k).catch(console.error)
 for(let k of Object.keys(cache))if(!['burn','snap','magic','rev',t?.k,c?.k].includes(k))delete cache[k]
 }
}
const now=()=>performance.now()/1000
function setPaused(on){
 if(on===paused)return
 paused=on
 if(on){
 held=now()-at
 if(ctx)ctx.suspend();for(let e of library)if(!e.el.paused)e.el.pause()
 if(active===4)flame.pause()
 }else{
 at=now()-held
 if(ctx)ctx.resume();for(let e of library)if(e.playing||e.amp>.0001)e.el.play().catch(()=>e.playing=false)
 if(active===4&&held<6)flame.play().catch(()=>{})
 }
 elem('pause').hidden=!paused||!help.hidden
}
function full(){
 if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{})
 else document.exitFullscreen?.()
}
function describe(){
 let s=list[active]
 elem('position').textContent=(active+1)+' / '+list.length+'     ·     '+s.name+'     ·     '+s.len+' с'
 elem('status').textContent=(mode?'Автоматически':'Вручную')+'   ·   '+(silent?'Без звука':Math.round(100*gain)+' %')+(custom?'   ·   '+customLabel:'')
}
function info(){
 if(help.hidden){help.hidden=false;describe();setPaused(true)}
 else{help.hidden=true;setPaused(false)}
}
function show(n,offset=0,again=false,byTime=false){
 n=Math.max(0,Math.min(last,n))
 if(!help.hidden)help.hidden=true
 if(paused)setPaused(false)
 const asked=now();const token=++generation
 loading=true
 const launch=()=>{
 if(token!==generation)return
 old=list[active];oldTime=Math.max(0,Math.min(old.len,now()-at));let from=active;active=n
 const s=list[active]
 if(active===4&&offset<6){
  flame.currentTime=offset;flame.play().catch(()=>{})
 }else flame.pause()
 if(from===active||Math.abs(from-active)>1||(!byTime&&offset>0))old=null
 if(byTime)offset=Math.min(offset+Math.max(0,now()-asked),.25);at=now()-offset;frame=-1;held=0;loading=false;armedAt=now()
 playMusic(s,offset,again||from>=active||Math.abs(from-active)>1)
 scheduleFX(s,offset)
 lamp.hidden=true
 describe();setTimeout(ahead,40)
 }
 if(n<4)launch();else preload(n).then(launch).catch(e=>{loading=false;alertLine('Не удалось открыть кадр. Нажмите стрелку для повтора.');console.error(e)})
}
function next(dir){
 if(loading||now()-armedAt<(active>=album?.22:.4))return
 const s=list[active],elapsed=now()-at
 if(dir>0&&((s.id==='ad'&&elapsed<14.55)||(s.id==='burn'&&elapsed<6.8)))return
 if(dir>0&&active===last)return
 if(dir<0&&(active===0||active===album))return
 if(!usedNavigation&&dir>0){usedNavigation=true;mode=true}
 if(active===1&&dir<0){mode=false;usedNavigation=false}
 show(active+dir)
}
function update(){
 requestAnimationFrame(update)
 const s=list[active]
 if(loading||paused)return
 let t=Math.max(0,now()-at)
 if((mode||active>=album)&&t>=s.len&&active<last){show(active+1,Math.min(.18,t-s.len),false,true);return}
 if(active<4&&frame>0)return
 const done=t>=s.len
 if(done&&active<4&&frame>0)return
 let q=Math.min(t,s.len)
 if(frame<0||t-frame>=1/62){
 screen.draw(s,q,old,null,oldTime,Math.max(0,t-q))
 let level=levelAt(s.id,q);const external=volumeLocal(s,q,level)
 if(music&&ctx)music.dyn.gain.setTargetAtTime(external?0:level,ctx.currentTime,external?.18:.11)
 frame=t||.001
 if(done&&active===last){mode=false;if(music){drop(music,.08);music=null}for(let a of library){a.el.pause();a.playing=false;a.amp=a.to=a.dur=0}}
 lamp.hidden=mode||!done||active<4||active>=album
 }
}
const jumps={Digit1:'r1',Digit2:'burn',Digit3:'wait',Digit4:'japan',Digit5:'family',Digit6:'welcome',Digit7:'third',Digit8:'ad',Digit9:'pic001'}
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(e.repeat&& !['Equal','Minus'].includes(e.code)){e.preventDefault();return}
 let k=e.code
 if(!help.hidden&&k!=='KeyF'){if(['Escape','KeyH','Space','Enter'].includes(k))info();e.preventDefault();return}
 if(k==='Escape')return
 if(k==='F5'){e.preventDefault();beginAudio();if(!document.fullscreenElement)full();return}
 beginAudio()
 if(['Space','ArrowRight','PageDown','ArrowDown','Enter','NumpadEnter','KeyN'].includes(k)){e.preventDefault();if(paused)setPaused(false);else next(1)}
 else if(['ArrowLeft','PageUp','ArrowUp','Backspace'].includes(k)){e.preventDefault();next(-1)}
 else if(k==='KeyF')full()
 else if(k==='KeyH'||k==='F1'){e.preventDefault();info()}
 else if(k==='KeyP'||k==='KeyB')setPaused(!paused)
 else if(k==='KeyR')show(active,0,true)
 else if(k==='Home'){mode=false;usedNavigation=false;show(0)}
 else if(k==='End'){mode=false;show(last,0)}
 else if(k==='KeyA'){usedNavigation=true;mode=!mode;if(paused)setPaused(false);if(mode&&(active<4||now()-at>=list[active].len)){if(active<4)at=now();else if(active!==last)show(active+1);else show(0)}alertLine(mode?'Автопоказ':'Ручной показ')}
 else if(k==='KeyM'||k==='Minus'||k==='Equal'||k==='NumpadAdd'||k==='NumpadSubtract'){
 if(k==='KeyM')silent=!silent
 else{silent=false;gain=Math.min(1,Math.max(.02,gain+(['Equal','NumpadAdd'].includes(k)?.07:-.07)))}
 if(ctx)bus.gain.setTargetAtTime(silent?0:gain,ctx.currentTime,.05)
 alertLine(silent?'Без звука':'Громкость '+Math.round(100*gain)+' %')
 }
 else if(k==='KeyL'){if(e.shiftKey){custom=null;customLabel='';playMusic(list[active],now()-at,true);alertLine('Музыка показа')}else file.click()}
 else if(jumps[k]){usedNavigation=k!=='Digit1';mode=usedNavigation;show(list.findIndex(b=>b.id===jumps[k]))}
})
file.addEventListener('click',e=>e.stopPropagation())
file.addEventListener('change',async()=>{
 const f=file.files[0];if(!f||!ctx)return
 try{custom=await ctx.decodeAudioData(await f.arrayBuffer());customLabel=f.name;playMusic(list[active],now()-at,true);alertLine('Музыка подключена · '+f.name,2700)}
 catch(e){alertLine('Этот файл не удалось прочитать. Встроенная музыка сохранена.',2700)}
 file.value=''
})
document.addEventListener('click',e=>{if(!help.hidden){info();return}beginAudio();if(paused)setPaused(false);else next(1)})
document.addEventListener('contextmenu',e=>{e.preventDefault();next(-1)})
flame.muted=true;flame.preload='auto';flame.src=URL.createObjectURL(blob($.fire,'video/mp4'));flame.load()
describe();screen.draw(list[0],0)
preload(4);preload(5);['world','glass','optics','fir','train'].forEach((k,i)=>setTimeout(()=>{if(active<4)screen.warm(k)},650+i*860))
at=now();armedAt=-5000;frame=.0001
requestAnimationFrame(update)
})()

