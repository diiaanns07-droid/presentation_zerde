const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--mute-audio','--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

const checks=require('node:assert/strict')
await p.context().setOffline(true)
p.on('console',m=>{if(m.type()==='warning'&&!m.text().includes('WebGL')&&!m.text().includes('GPU'))console.log(m.text().slice(0,90))})
await load();await key('Space');await wait(470)
const shots=process.argv.slice(2).map(x=>x.split('/').map(Number))
for(const [id,sec=0,rest=720] of shots){
 const mark=await ev(([id,u])=>{
  const i=slides.findIndex(s=>s.orig===id);if(i<0)return null
  const b=performance.now();go(i,u,true);timeline()
  return [Math.round(performance.now()-b),ZFestival.current.fxName]
 },[id,sec])
 if(!mark)continue
 await wait(rest)
 const current=await ev(()=>[info().orig,+pos().toFixed(2),ZFestival.current.loaded,elNow().classList.contains('fitted'),[...elNow().querySelectorAll('img')].filter(i=>!i.naturalWidth).length,elNow().querySelectorAll('canvas').length])
 console.log(id,'mount',mark,'state',current)
 await snap('final'+id+'s'+sec)
 checks.equal(current[0],id);checks.equal(current[4],0)
}
await key('Home')
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
