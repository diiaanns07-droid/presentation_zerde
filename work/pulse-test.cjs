const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright'),sharp=require('sharp')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const css=['winter','show-extra','tv-look','tv-game','tv-finish','pulse'].map(f=>read(f+'.css')).join('\n')
const bg=fs.readFileSync(path.join(__dirname,'art-stage.jpg')).toString('base64')
const src='<!doctype html><html lang="ru"><meta charset="utf-8"><style>'+css+'</style><body><main id="stage"><section class="on pulse"><div class="back" style="background-image:url(data:image/jpeg;base64,'+bg+')"></div><div class="pulse-host"></div></section></main><script>'+
  'let elapsed=0,step,calls=0,outs=0,bufs=[]; const ctx=new OfflineAudioContext(2,48000,48000);const orig=ctx.createBufferSource.bind(ctx);ctx.createBufferSource=()=>{outs++;const x=orig();bufs.push(x);return x};'+
  'const bus=()=>{calls++;return{ctx,out:ctx.destination}};const host=document.querySelector(".pulse-host");const jump=t=>{elapsed=t;step()};'+
  '(function(requestAnimationFrame,cancelAnimationFrame){'+read('pulse.js')+'})(fn=>{step=fn;return 1},()=>{step=null}); ZPulse.start(host,()=>elapsed,bus);</script></body></html>'
;(async()=>{
  const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-first-run','--disable-background-networking','--disable-sync'],headless:true})
  try{
    const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[]
    p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    await p.setContent(src)
    const shots=[],frames=process.argv.length>2?process.argv.slice(2).map(Number):[.95,1.57,2.91,4.9,6.04,6.65,7.18,10.19,11.68,14.46,18.96,20.88,25.66,30.11,33.99,35.15,37.98,39.45,40.9,41.5,46.3,48.42,51.8,53.12]
    for(const t of frames){
      const data=await p.evaluate(t=>{jump(t);return document.querySelector('.pulse-host').textContent},t)
      const ss=await p.screenshot({path:'work/pulse-'+t+'.jpg',type:'jpeg',quality:93})
      const input=await sharp(ss).resize(452,254).jpeg({quality:88}).toBuffer()
      console.log(t,data)
      shots.push({input,left:shots.length%3*455,top:Math.floor(shots.length/3)*257})
    }
    await sharp({create:{width:1365,height:Math.ceil(shots.length/3)*257,channels:3,background:'#303030'}}).composite(shots).jpeg({quality:91}).toFile('work/pulse-sheet.jpg')
    const audio=await p.evaluate(async()=>{
      elapsed=0;calls=0;outs=0;bufs=[]
      ZPulse.start(host,()=>elapsed,bus)
      for(let i=0;i<=540;i++){jump(i/10);if(i===155)for(let j=0;j<24;j++)jump(i/10)}
      const amps=bufs.map(x=>Math.max(...x.buffer.getChannelData(0).map(Math.abs)))
      const values={calls,outs,min:Math.min(...amps),max:Math.max(...amps)}
      ZPulse.stop()
      elapsed=0;ZPulse.start(host,()=>elapsed,()=>null)
      jump(6);jump(9.2);jump(41.2);jump(54)
      values.silent=outs===values.outs
      ZPulse.stop()
      return values
    })
    console.log(audio)
    assert.equal(audio.calls,75)
    assert.equal(audio.outs,79)
    assert.ok(audio.silent&&audio.max<=1&&audio.min>.99)
    if(process.env.PULSE_BENCH){
      const times=await p.evaluate(async()=>{
        elapsed=0;calls=0;outs=0;bufs=[];const costs=[],deltas=[]
        const begin=performance.now()
        ZPulse.start(host,()=>elapsed,bus)
        const setup=performance.now()-begin
        let prev=performance.now()
        for(let i=0;i<=324;i++){
          await new Promise(resolve=>requestAnimationFrame(resolve))
          const start=performance.now()
          deltas.push(start-prev);prev=start
          jump(i/6)
          costs.push(performance.now()-start)
        }
        ZPulse.stop()
        function stats(a){
          a.sort((a,b)=>a-b)
          return [a.reduce((a,b)=>a+b)/a.length,a[Math.floor(a.length*.95)],a.at(-1)].map(n=>Math.round(n*10)/10)
        }
        return {setup,frame:stats(deltas),draw:stats(costs)}
      })
      console.log(times)
    }
    assert.deepEqual(errors,[])
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
