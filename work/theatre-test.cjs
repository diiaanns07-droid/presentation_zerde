/* Run from any working directory. Uses the real mask renderer and the same TVClock. */
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const local=name=>path.join(__dirname,name)
const read=name=>fs.readFileSync(local(name),'utf8')
function load(name){
  try{return require(name)}catch(e){
    const file=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/selected-framework')
    return require(path.join(fs.readFileSync(file,'utf8').trim(),'dependencies/node/node_modules',name))
  }
}
const {chromium}=load('playwright'),sharp=load('sharp')
const slides=require('./night-act.cjs')('air').slides.filter(s=>s.type==='mask')
const media={}
for(const id of ['tree','stage',...slides.flatMap(s=>[s.id,s.src])]){
  const ext=id==='tree'?'webp':'jpg'
  media[id]='data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+fs.readFileSync(local('art-'+id+'.'+ext)).toString('base64')
}
const css=['winter','show-extra','tv-look','tv-game','tv-finish','night-game','night','theatre'].map(n=>read(n+'.css')).join('\n')
const init=read('tv-art.js').split('const pages=slides.map(render)')[0]
const html='<!doctype html><html lang="ru"><meta charset="UTF-8"><style>'+css+
  '\nsection{transition:none!important}</style><body><main id="stage"></main><script>'+
  'const media='+JSON.stringify(media)+',slides='+JSON.stringify(slides)+',variant="air",ZPilot={mount(){}};\n'+
  read('tv-clock.js')+'\n;'+read('theatre.js')+'\n;'+init+'\n;'+[
    'const pages=slides.map(render);stage.insertAdjacentHTML("beforeend",\'<div id="brand" class="up">\'+img("tree")+"</div>");',
    'let index=0,phase=0,t=0,setup=[];',
    'function switchTo(i){ZTheatre.stop();pages[index].classList.remove("on");index=i;phase=t=0;const el=pages[i];el.classList.remove("hinted","known");el.classList.add("on");el.setAttribute("aria-hidden","false");const a=performance.now();ZTheatre.start(el,slides[i],()=>t,()=>phase);setup.push(performance.now()-a)}',
    'function setAt(x,p=x>=21?2:x>=10?1:0){t=x;phase=p;const el=pages[index];el.classList.toggle("hinted",p>0);el.classList.toggle("known",p===2);const n=el.querySelector(".clock"),bar=el.querySelector(".track");n.hidden=bar.hidden=p===2;n.textContent=Math.max(0,Math.ceil(21-t));bar.style.transform="scaleX("+Math.max(0,(21-t)/21)+")";return new Promise(r=>TVClock.frame(r))}',
    'function measure(){const el=pages[index],img=el.querySelector(".maskbox img");const boxes=[".ask",".ask p",".answer",".identity",".maskbox"].map(q=>{const node=el.querySelector(q),css=getComputedStyle(node),b=node.getBoundingClientRect();return [q,css.opacity,Math.round(b.left),Math.round(b.right),Math.round(b.top),Math.round(b.bottom)]});return {scale:new DOMMatrix(getComputedStyle(img).transform).a,broken:[...el.querySelectorAll("img")].some(x=>!x.naturalWidth),boxes}}'
  ].join('\n')+'</script></body></html>'
;(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:[
    '--mute-audio','--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  try{
    const p=await browser.newPage({viewport:{width:1280,height:720},offline:true})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message.slice(0,260))})
    p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,160));console.log('ERROR',m.text().slice(0,160))}})
    await p.setContent(html)
    await p.evaluate(async()=>Promise.all([...document.images].map(im=>im.decode())))
    await p.evaluate(()=>new Promise(resolve=>requestIdleCallback(()=>resolve(),{timeout:650})))
    const select=i=>p.evaluate(i=>switchTo(i),i),at=x=>p.evaluate(async x=>{await setAt(x);return measure()},x)
    const shot=()=>p.screenshot({type:'jpeg',quality:94})
    async function sheet(items,cols,w,name){
      const h=Math.round(w*9/16)
      const list=await Promise.all(items.map(async(im,i)=>({
        input:await sharp(im).resize(w,h).toBuffer(),left:(i%cols)*(w+3),top:Math.floor(i/cols)*(h+3)
      })))
      await sharp({create:{width:(w+3)*cols,height:(h+3)*Math.ceil(list.length/cols),channels:3,background:'#2e2520'}}).composite(list).jpeg({quality:91}).toFile(local(name))
    }
    const gallery=[],animation=[]
    for(let i=0;i<4;i++){
      await select(i)
      const stages=i===0?[.54,.91,1.32,2.58,5,9.91,10.27,10.77,11.27,12.8,18.44,20.93,21.1,21.25,21.38,21.53,21.71,21.91,22.12,22.36,23.67,25.1,30,32.9]:[5,12.8,22.36,30]
      for(const t of stages){
        const stats=await at(t)
        assert.equal(stats.broken,false)
        if(t<10)assert.ok(Math.abs(stats.scale-[1.97,1.46,1.7,2.66][i])<.005)
        if(t>=12.45)assert.ok(Math.abs(stats.scale-1)<.005)
        if(t===12.8||t===30){
          const [ask,hint,answer,id,mask]=stats.boxes
          assert.ok(mask[5]<700&&mask[2]>620&&mask[3]<1200)
          if(t===12.8)assert.ok(hint[5]<624&&hint[3]<636&&hint[1]==='1')
          if(t===30)assert.ok(answer[5]<624&&answer[3]<636&&id[3]<580&&answer[1]==='1')
          console.log('mask',i+1,t,stats.boxes)
        }
        const pic=await shot()
        if(i===0)animation.push(pic)
        if([5,12.8,22.36,30].includes(t)){
          fs.writeFileSync(local('theatre-'+(i+1)+'-'+t+'.jpg'),pic)
          gallery.push(pic)
        }
      }
    }
    await sheet(gallery,4,408,'theatre-sheet.jpg')
    await sheet(animation,4,380,'theatre-reveal.jpg')
    await select(0);await at(10.38)
    const stopped=await p.evaluate(async()=>{
      const node=pages[0].querySelector('.zt-silk')
      function hash(){return node.toDataURL('image/jpeg',.5).slice(-2300)}
      TVClock.freeze(true);const a=hash(),before=measure().scale
      await new Promise(r=>setTimeout(r,150))
      const freeze=a===hash()&&measure().scale===before
      TVClock.freeze(false)
      await setAt(12)
      switchTo(0);await setAt(.34)
      const replay=pages[0].querySelectorAll('canvas').length===2&&measure().scale>1.9
      ZTheatre.stop();await Promise.resolve()
      return {freeze,replay,clean:!pages[0].querySelector('canvas'),setup}
    })
    console.log('transport',stopped);assert.ok(stopped.freeze&&stopped.replay&&stopped.clean)
    await p.emulateMedia({reducedMotion:'reduce'})
    await select(2);await at(.14)
    const cut=await at(10.05);assert.equal(cut.scale,1)
    const immediate=await at(21.01);assert.equal(immediate.boxes[2][1],'1')
    await p.screenshot({path:local('theatre-reduced.jpg'),quality:90,type:'jpeg'})
    assert.deepEqual(errors,[])
    if(process.argv.includes('--bench')){
      await p.emulateMedia({reducedMotion:'no-preference'})
      await select(0)
      const perf=await p.evaluate(async()=>{
        const intervals=[]
        for(let j=0;j<331;j++){
          const t0=performance.now()
          await setAt(j*.1)
          intervals.push(performance.now()-t0)
        }
        const a=intervals.sort((a,b)=>a-b)
        return [a.reduce((x,y)=>x+y)/a.length,a[165],a[314],a.at(-1)]
      })
      console.log('Frame interval mean, median, p95, max',perf)
    }
    console.log('PASS')
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,340));process.exitCode=1})
