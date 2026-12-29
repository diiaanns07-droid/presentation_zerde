const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

for(let variant of ['cat','air','ready']){
 process.env.TARGET='work/'+variant+'.html'
 await load();await wait(1000)
 console.log(variant,await ev(()=>[typeof NightSound,typeof ZPulse,typeof ZThunder,typeof ZFork,typeof ZPilot,typeof nightCompare, document.querySelectorAll('section').length,document.querySelectorAll('img[src="undefined"]').length]))
 if(err.length)break
 await snap(variant+'lobby')
 await p.locator('#audio-check').click({timeout:2900})
 await wait(300)
 await p.locator('.launch').click()
 await wait(620)
 console.log(await ev(()=>[now,started,variant,!!audioCtx,musicBus.gain.value,showMaster.gain.value,voiceBus.gain.value]))
 if(variant==='cat'){
 await key('k');await wait(100);await snap('cctest')
 for(const id of [4,6,80,83,24,25,26,27,28,64,69,74]){
 await ev(i=>go(slides.findIndex(s=>s.orig===i)),id)
 await wait(1300);await snap('n'+id)
 if(id>=24&&id<=28){await key('ArrowRight');await wait(2100);await snap('n'+id+'a')}
 }
 await key('k')
 }
 const r=await ev(async()=>{
 const bad=[];for(let i=0;i<slides.length;i++){
   go(i,0,true);timeline()
   const s=slides[i];await Promise.all([...elNow().querySelectorAll('img')].map(a=>a.decode().catch(()=>{})));const invalid=[...elNow().querySelectorAll('img')].filter(i=>!i.naturalWidth);if(invalid.length)bad.push([i,invalid.map(a=>a.className)])
   if(s.steps)for(let j=0;j<s.steps.length;j++)setSteps(j+1)
   if(!voice[i]?.[0]?.text)bad.push('voice'+i)
   await new Promise(r=>setTimeout(r,10))
 }
 home();return bad
 });console.log('Problems',r);if(r.length)err.push('image or cue trouble')
 if(err.length)break
}
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
