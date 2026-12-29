const {chromium}=require('playwright'),sharp=require('sharp'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:720}}),err=[]
 p.on('pageerror',e=>{if(err.length<5)console.log(e.message.slice(0,200),e.stack.slice(-320));err.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){if(err.length<5)console.log(m.text().slice(0,220));err.push(m.text().slice(0,120))}})
 p.on('request',q=>{if(q.url().startsWith('http'))err.push('network')})
 const load=async()=>p.goto(pathToFileURL(path.resolve(process.env.TARGET||'work/ready.html')).href)
 const snap=async name=>p.screenshot({path:'work/z'+name+'.jpg',type:'jpeg',quality:88})
 const ev=(f,x)=>p.evaluate(f,x),wait=ms=>p.waitForTimeout(ms),key=s=>p.keyboard.press(s)

 process.env.TARGET='work/START.html'
 await load();await wait(1220);await snap('channels')
 for(const [w,h] of [[1280,720],[1920,1080],[1024,768],[900,540],[390,844],[430,722],[360,780]]){
 await p.setViewportSize({width:w,height:h})
 const result=await ev(()=>[document.body.scrollHeight,document.body.scrollWidth,Math.round(document.querySelector('footer').getBoundingClientRect().bottom)])
 console.log(w,h,result)
 if(w===390)await snap('channels-phone')
 }
 console.log('errors',err.length);if(err.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e.stack.slice(0,500));process.exitCode=1})
