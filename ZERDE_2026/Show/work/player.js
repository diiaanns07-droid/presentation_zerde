(()=>{
'use strict'
const elem=n=>document.getElementById(n),cnv=elem('projection'),help=elem('help'),file=elem('local'),flame=elem('flame'),lamp=elem('lamp')
const $=JSON.parse(elem('data').textContent),list=$.scenes,a=$.audio,assets={fire:flame},last=list.length-1
let mode=false,paused=false,active=0,old=null,oldTime=0,at=0,held=0,generation=0,loading=false,frame=0,started=false,armedAt=-5000,scheduled=null,version=0
const reads=new Map(),createCanvas=(w,h)=>{const m=document.createElement('canvas');m.width=w;m.height=h;return m}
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
 if(!k){drop(music,.27);music=null;return}
 if(music&&c.page===music.page&&k===music.k&&!restart){return}
 drop(music,s.id==='ad'?.18:s.i<5?.2:1.18);music=null
 const wait=Math.max(0,c.start-s.start-time)
 const base=ctx.currentTime
 decode(k).then(buf=>{
 if(stamp!==version||!buf)return
 let src=ctx.createBufferSource(),node=ctx.createGain(),dyn=ctx.createGain()
 src.buffer=buf;src.loop=true;src.connect(node);node.connect(dyn);dyn.connect(bus)
 let play=Math.max(base+wait,ctx.currentTime+.009)
 let pos=(s.start+time-c.start),seek=k==='local'?0:c.seek+Math.max(0,pos)
 const volume=c.gain*(k==='local'?.84:1)
 node.gain.value=0
 node.gain.setValueAtTime(0,play);node.gain.linearRampToValueAtTime(volume,play+(s.id==='ad'?2.55:s.id==='burn'?1.42:c.page==='london'?.53:1.15))
 dyn.gain.value=levelAt(s.id,time)
 src.start(play,seek%buf.duration)
 music={src,node,dyn,page:c.page,k}
 }).catch(e=>alertLine('Не удалось открыть музыку. Нажмите R для повтора.',3400))
}
function ahead(){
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
 if(ctx)ctx.suspend()
 if(active===4)flame.pause()
 }else{
 at=now()-held
 if(ctx)ctx.resume()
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
function show(n,offset=0,again=false){
 n=Math.max(0,Math.min(last,n))
 if(!help.hidden)help.hidden=true
 if(paused)setPaused(false)
 const token=++generation
 loading=true
 const launch=()=>{
 if(token!==generation)return
 old=list[active];oldTime=Math.max(0,Math.min(old.len,now()-at));let from=active;active=n
 const s=list[active]
 if(active===4&&offset<6){
  flame.currentTime=offset;flame.play().catch(()=>{})
 }else flame.pause()
 if(from===active||Math.abs(from-active)>1||offset>0)old=null
 at=now()-offset;frame=-1;held=0;loading=false;armedAt=now()
 playMusic(s,offset,again||from>=active||Math.abs(from-active)>1)
 scheduleFX(s,offset)
 lamp.hidden=true
 describe();setTimeout(ahead,40)
 }
 if(n<4)launch();else preload(n).then(launch).catch(e=>{loading=false;alertLine('Не удалось открыть кадр. Нажмите стрелку для повтора.');console.error(e)})
}
function next(dir){
 if(loading||now()-armedAt<.46)return
 const s=list[active],elapsed=now()-at
 if(dir>0&&((s.id==='ad'&&elapsed<20.3)||(s.id==='burn'&&elapsed<6.8)))return
 if(dir>0&&active===last)return
 show(active+dir)
}
function update(){
 requestAnimationFrame(update)
 const s=list[active]
 if(loading||paused)return
 let t=Math.max(0,now()-at)
 if(mode&&t>=s.len&&active<last){show(active+1);return}
 if(active<4&&frame>0)return
 const done=t>=s.len
 if(done&&active<4&&frame>0)return
 let q=Math.min(t,s.len)
 if(frame<0||t-frame>=1/62){
 screen.draw(s,q,old,null,oldTime,Math.max(0,t-q))
 if(music&&ctx)music.dyn.gain.setTargetAtTime(levelAt(s.id,q),ctx.currentTime,.047)
 frame=t||.001
 if(done&&active===last)mode=false
 lamp.hidden=mode||!done||active<4||active===last
 }
}
const jumps={Digit1:'r1',Digit2:'burn',Digit3:'wait',Digit4:'kost',Digit5:'home',Digit6:'wheel',Digit7:'honours',Digit8:'ad',Digit9:'last'}
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(e.repeat&& !['Equal','Minus'].includes(e.code)){e.preventDefault();return}
 let k=e.code
 if(!help.hidden&&k!=='KeyF'){if(['Escape','KeyH','Space','Enter'].includes(k))info();e.preventDefault();return}
 if(k==='Escape')return
 if(k==='F5'){e.preventDefault();if(!document.fullscreenElement)full();return}
 beginAudio()
 if(['Space','ArrowRight','PageDown','ArrowDown','Enter','NumpadEnter','KeyN'].includes(k)){e.preventDefault();if(paused)setPaused(false);else next(1)}
 else if(['ArrowLeft','PageUp','ArrowUp','Backspace'].includes(k)){e.preventDefault();next(-1)}
 else if(k==='KeyF')full()
 else if(k==='KeyH'||k==='F1'){e.preventDefault();info()}
 else if(k==='KeyP'||k==='KeyB')setPaused(!paused)
 else if(k==='KeyR')show(active,0,true)
 else if(k==='Home'){mode=false;show(0)}
 else if(k==='End'){mode=false;show(last,10)}
 else if(k==='KeyA'){mode=!mode;if(paused)setPaused(false);if(mode&&(active<4||now()-at>=list[active].len)){if(active<4)at=now();else if(active!==last)show(active+1);else show(0)}alertLine(mode?'Автопоказ':'Ручной показ')}
 else if(k==='KeyM'||k==='Minus'||k==='Equal'||k==='NumpadAdd'||k==='NumpadSubtract'){
 if(k==='KeyM')silent=!silent
 else{silent=false;gain=Math.min(1,Math.max(.02,gain+(['Equal','NumpadAdd'].includes(k)?.07:-.07)))}
 if(ctx)bus.gain.setTargetAtTime(silent?0:gain,ctx.currentTime,.05)
 alertLine(silent?'Без звука':'Громкость '+Math.round(100*gain)+' %')
 }
 else if(k==='KeyL'){if(e.shiftKey){custom=null;customLabel='';playMusic(list[active],now()-at,true);alertLine('Музыка показа')}else file.click()}
 else if(jumps[k])show(list.findIndex(b=>b.id===jumps[k]))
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
screen.draw(list[0],0)
preload(4);preload(5);['world','glass','optics','fir','train'].forEach((k,i)=>setTimeout(()=>{if(active<4)screen.warm(k)},650+i*860))
at=now();armedAt=-5000;frame=.0001
requestAnimationFrame(update)
})()

