const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--mute-audio','--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:960,height:540}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

process.env.TARGET='work/detective.html';await p.context().setOffline(true);await load()
const count=await ev(()=>{
 const log=window.testLog={seen:[],shown:[],answers:[],music:[],weak:[],maxGap:0}
 let last=0,prev=''
 const loop=()=>{
 if(done){log.end=t;log.zero=zero;return}
 if(active){
   if(last>0)log.maxGap=Math.max(log.maxGap,t-last);last=t
   if(idx>=0&&idx<5){
    if(state==='answer'&&!log.answers.includes(idx))log.answers.push(idx)
    if(state==='seek'&&!log.shown.includes(idx))log.shown.push(idx)
   }
   if(!sample.paused&&spoken&&sample.currentTime>0&&prev!==spoken.at){
    log.seen.push([spoken.at,+((t-spoken.at-sample.currentTime)*1000).toFixed(1)])
    prev=spoken.at
   }
   const sec=Math.floor(t)
   if(sec!==log.music.at(-1)){log.music.push(sec);if(t>2&&music.paused&&t<179)log.weak.push(sec)}
 }
 requestAnimationFrame(loop)
 }
 loop();return cues.length
})
await p.locator('#start').click({timeout:4000})
for(let j=0;j<19;j++){
 await wait(j===18?1650:10000);let x=await ev(()=>testLog)
 fs.writeFileSync('work/bonus/report.json',JSON.stringify(x))
 console.log(x.seen.length,count,x.shown.length,x.answers.length,x.end||x.music.at(-1))
 if(x.end){
 if(x.seen.length!==count||x.answers.length!==5||x.weak.length||x.shown.length!==5||err.length||x.end>180.9)throw Error('lost timeline')
 console.log('Verified 180 seconds, max gaps',x.maxGap,Math.max(...x.seen.map(x=>Math.abs(x[1]))));break
 }
 if(j===18)throw Error('missed ending')
}
console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
