const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

 const check=require('assert/strict')
 await p.addInitScript(()=>{
 window.excess=0
 const perf=performance.now.bind(performance)
 performance.now=()=>excess+perf()
 })
 await load()
 await wait(870)
 check(await p.locator('#lobby').isVisible())
 const [h]=await Promise.all([p.waitForEvent('popup',{timeout:5000}),p.locator('#promptkey').click()])
 await h.waitForLoadState()
 await p.locator('#viewkey').click();await wait(350)
 check(!(await p.locator('#lobby').isVisible()))
 check(!await ev(()=>started))
 console.log('Fullscreen',await ev(()=>!!document.fullscreenElement),'report ready')
 await h.keyboard.press('Space');await wait(240)
 check(await ev(()=>autoRun&&started&&pos()<2))
 await h.keyboard.press('Space')
 const a=await ev(()=>pos());await wait(249);check.equal(await ev(()=>pos()),a)
 await h.keyboard.press('Space')
 const log=await ev(async()=>{
 let logs=[],phases=[],cues=[],missing=[],loaded=[]
 const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 for(let k=0;k<78;k++){
 const s=info(),idx=now;logs.push(idx);markTime=TVClock.now()
 if(s.bonus)throw Error('bonus in auto')
 const at=async x=>{
 excess+=Math.max(0,1000*(x-pos()));timeline();sync()
 await paint()
 }
 for(const l of voice[idx]){
 if(true){markTime=TVClock.now()-1000*(l.at+.031);timeline();sync();if(board.line.textContent===l.text)cues.push(l.text);else if(now===idx)missing.push([idx,l.at,board.line.textContent.slice(0,15)])}
 }
 await at(s.len-1.12)
 if(s.type==="car"||s.type==='shuffle')await paint()
 if(s.type==='shuffle'&&shuff!=='done'){await at(s.len-.55)}
 if((s.steps&&phase<s.steps.length)||(s.type==='shuffle'&&shuff!=='done'))phases.push([idx,phase,shuff])
 if(s.type==="intro")loaded.push([idx,report.dataset.burn,players.aurora.paused])
 if(s.type==="car")loaded.push([idx,auto.dataset.carState])
 if(document.querySelectorAll('section.on').length!==1)throw Error('overlap sections')
 if(idx===now){excess+=1000*(s.len-pos()+.01);timeline();sync()}
 if(autoDone)break
 }
 return {logs:logs.length,unique:new Set(logs).size,last:now,phases,loaded,missing:missing.slice(0,4),cues:cues.length,done:autoDone,time:board.time.textContent}
 })
 console.log(log);check(log.done);check.equal(log.cues,await ev(()=>voice.reduce((n,v,i)=>n+(slides[i].bonus?0:v.length),0)));check.equal(log.phases.length,0);check.equal(log.unique,73);check.equal(log.time,'30:00 / 30:00')
 await h.close();await key('f');await wait(270);await key('Home');await wait(250);console.log('reset',await ev(()=>[started,foyer.hidden,now,autoRun]))
 await ev(()=>home());await wait(700);await p.locator('.launch').click({timeout:3500});console.log('click',await ev(()=>[started,foyer.hidden,now,autoRun]))
 await ev(()=>jump(slides.findIndex(s=>s.orig===65)));await wait(610);console.log('winner audio',await ev(()=>!players.win.paused))
 console.log('source images',await ev(()=>[Object.keys(media).length,Array.from(document.images).every(x=>x.naturalWidth>0),document.querySelector('video').readyState]))
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
