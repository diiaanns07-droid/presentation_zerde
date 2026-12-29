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
process.env.TARGET='work/detective.html'
await load();await wait(710);if(err.length)throw Error(err[0]);await snap('lf00')
const checkOne=async (at,snapN,ready=true)=>{
 await ev(n=>seek(n),at);await wait(448);if(ready)await snap('lf'+snapN)
}
console.log('intro',await ev(()=>[story.voice.length,story.list.map(s=>s.ready.naturalWidth),story.voice.filter(s=>s.dur+s.at>180).length,atlas.naturalWidth]))
await p.locator('#start').click({timeout:2900});await wait(650)
check(await ev(()=>!sample.paused&&!music.paused&&!paused&&active))
await key('Space');await wait(70);const pt=await ev(()=>t);await wait(370);check.equal(pt,await ev(()=>t))
await key('Space');await key('k');await wait(245);await snap('lf01');await key('k')
const list=await ev(()=>story.list.map(s=>[s.at,s.len,s.x,s.y]))
const overlaps=await ev(()=>glanceAt.flat().filter(t=>story.voice.some(v=>v.at<t+.88&&v.at+v.dur>t)))
check.deepEqual(overlaps,[],'photo comparison should not interrupt hints')
for(const tt of [21.7,44.8,50.5,70.3,76.4,100.4,108.4,141.9,149.4]){
 await checkOne(tt,0,false)
 check.equal(await ev(()=>state),'before')
}
for(const [i,[at,len,x,y]] of list.entries()){
 await checkOne(at+1,i+'before',i===0)
 check.equal(await ev(()=>state),'learn')
 await checkOne(at+5.8,i+'new')
 check.equal(await ev(()=>state),'seek')
 if(!i){await key('h');await wait(98);check.equal(await ev(()=>state),'before');await wait(1300)}
 const rect=await p.locator('#field').boundingBox()
 if(!rect)throw Error('No image')
 await p.mouse.click(rect.x+rect.width*x,rect.y+rect.height*y)
 check(await ev(i=>hit.has(i),i),'click on '+i)
 await checkOne(at+len-5.2,i+'found')
 check.equal(await ev(()=>state),'answer')
 check(await ev(()=>document.querySelector('#task').getBoundingClientRect().bottom<document.getElementById('caption').getBoundingClientRect().top))
}
await checkOne(165,98);await checkOne(173,99);await checkOne(179.87,100);check(await ev(()=>done&&!paused&&hit.size===5))
await key('Space');await wait(200);check(await ev(()=>active&&!done&&!paused&&hit.size===0&&idx===-1))
await key('Home');await wait(250);check(await ev(()=>!active&&!done&&sample.paused&&music.paused))
console.log('Five answers, loupe, restart, clock OK')
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
