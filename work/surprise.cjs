const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

 const assert=require('node:assert/strict')
 process.env.TARGET='work/air.html'
 await load();await wait(1300);await key('Space');await wait(800)
 const start=(id)=>ev(id=>go(slides.findIndex(s=>s.orig===id),0,true),id)
 const snapshot=async(id,t)=>{
  await p.waitForFunction(([id,t])=>info().orig===id&&pos()>=t,[id,t],{timeout:24000})
  const data=await ev(()=>[info().orig,+pos().toFixed(2),phase,ZFestival.current.fxName,ZFestival.current.loaded])
  console.log(...data)
  await snap('prerelease'+id+'-'+t)
  if(t===20&&id===69)assert(data[2]>=2,'no iPhone after 20s')
 }
 await start(64)
 for(let t of [2.8,6.1,9.5,13.2,16.5,21.2,23.3]){
  await snapshot(64,t)
  assert.equal(await ev(()=>document.querySelector('.du-head').textContent),t<5?'Финал':t<12?'За Динару!':t<20?'За Дану!':'За обеих!')
 }
 await start(67)
 for(let t of [.9,4.3,7.7])await snapshot(67,t)
 for(let t of [.6,2.3,4.8,9.7,17.1,30.6])await snapshot(68,t)
 for(let t of [2.2,8.2,14,17.9,20,27.3,40.7])await snapshot(69,t)
 await key('Home')
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
