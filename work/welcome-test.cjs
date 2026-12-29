const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--mute-audio','--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

const check=require('node:assert/strict')
if(!process.env.TARGET){
 fs.mkdirSync('work/standby',{recursive:true});fs.copyFileSync('work/START.html','work/standby/START.html')
 fs.copyFileSync('work/festival/welcome.mp4','work/standby/Zerde_Welcome_2026.mp4')
 process.env.TARGET='work/standby/START.html'
}
await p.context().setOffline(true)
await load();await wait(650)
check.equal(await p.locator('.spot').count(),4)
await p.locator('#hold').click({timeout:3000});await wait(1560)
check(await ev(()=>dialog.open&&!film.paused&&film.loop&&film.currentTime>.3))
await key('f');await wait(380)
console.log('full',await ev(()=>!!document.fullscreenElement))
await key('f');await wait(380)
await ev(()=>{film.currentTime=29.70});await wait(1050)
check(await ev(()=>!film.paused&&film.currentTime<2))
await key('Escape');await wait(390)
check(await ev(()=>film.paused&&!dialog.open))
console.log('guest film OK')
if(!process.env.TARGET.includes('standby')){
 const urls=await ev(()=>Array.from(document.links,a=>a.getAttribute('href')))
 for(let f of urls){if(!fs.existsSync(path.join(path.dirname(process.env.TARGET),f)))throw Error(f)}
 console.log('verified links',urls.length)
}
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
