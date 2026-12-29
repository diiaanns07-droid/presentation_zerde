// node work/playthrough.cjs           real time, air then cat, ~49 minutes
// node work/playthrough.cjs --smoke   first 5.75 s, then jump to the full outro
'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {createHash}=require('node:crypto')
const local=f=>path.join(__dirname,f)
function load(name){
  try{return require(name)}catch(e){
    const pin=path.join(process.env.USERPROFILE||'','.cache/codex-runtimes/codex-primary-runtime/selected-framework')
    if(!fs.existsSync(pin))throw e
    return require(path.join(fs.readFileSync(pin,'utf8').trim(),'dependencies/node/node_modules',name))
  }
}
const {chromium}=load('playwright'),sharp=load('sharp')
const smoke=process.argv.includes('--smoke'),cut=5750,tolerance=2200
const clock=ms=>new Date(ms).toISOString()
const simplify=s=>String(s).replace(/data:[^,\s]+,[^\s"']+/g,'[inline data]').slice(0,300)
const rmsDb=levels=>levels.length?Math.round(10*Math.log10(levels.reduce((sum,v)=>sum+10**(v/10),0)/levels.length)):-120
const maximum=(xs,base=0)=>xs.reduce((a,b)=>Math.max(a,b),base)
const minimum=(xs,base=Infinity)=>xs.reduce((a,b)=>Math.min(a,b),base)
const unique=items=>[...new Set(items)]

// This runs inside the file: page. Keep the app clock, transport, sound routing,
// and browser volume as shipped. Only the smoke run seeks, once, via jump().
async function inspect(){
  const plan=slides.map((s,index)=>({
    index,id:s.orig,type:s.type,name:s.name,startMs:s.sec*1000,lenMs:s.len*1000,
    steps:(s.steps||[]).map(t=>t*1000),bonus:!!s.bonus,
    clips:(narration[index]||[]).map(c=>({at:Math.round(c.at*1000),dur:Math.round(c.dur*1000),srcOk:!!c.src?.startsWith('data:audio/')}))
  }))
  const bad=[]
  let count=0
  for(const [key,src] of Object.entries(media)){
    if(typeof src!=='string'){bad.push(key+':invalid');continue}
    if(src.startsWith('data:video/')||src.startsWith('data:audio/'))continue
    if(!src.startsWith('data:image/')){bad.push(key+':missing inline data');continue}
    const pic=new Image()
    pic.src=src
    try{await pic.decode();if(!pic.naturalWidth||!pic.naturalHeight)throw Error('empty')}
    catch{bad.push(key+':undecodable')}
    count++
  }
  return {variant,totalMs:total*1000,plan,domScenes:pages.length,narratedScenes:narration.length,
    images:{inline:count,bad},lobby:document.querySelector('.launch')?.innerText||''}
}
function install({smoke,cut}){
  let origin=0,firstJump=null,doneAt=null,lastIndex=-1,lastPhase=-1,lastState='',lastAudit=-1
  let voiceTap,musicTap,frames=[],events=[],status=[],interval
  const elapsed=()=>Math.round(performance.now()-origin)
  const problem=(msg)=>{if(!status.includes(msg))status.push(msg)}
  function tap(node){
    const a=audioCtx.createAnalyser()
    a.fftSize=2048
    a.smoothingTimeConstant=0
    // An analyser is a passive parallel tap. Its output stays unconnected.
    node.connect(a)
    const samples=new Float32Array(a.fftSize)
    return ()=>{
      a.getFloatTimeDomainData(samples)
      let power=0
      for(let i=0;i<samples.length;i++)power+=samples[i]*samples[i]
      return Math.round(10*Math.log10(Math.max(1e-12,power/samples.length)))
    }
  }
  function audit(root,idx){
    for(const el of root.querySelectorAll('img')){
      if(!el.hasAttribute('src')&&!el.getAttribute('srcset'))continue
      if(!el.complete||!el.naturalWidth||!el.naturalHeight)problem('image '+idx+' '+el.className+' '+(el.complete?'broken':'incomplete'))
    }
    const malformed=root.querySelector('[src="undefined"],[src="null"],[src=""],[style*="url(undefined"],[style*="url(null"]')
    if(malformed)problem('missing URL '+idx+' '+malformed.tagName+' '+malformed.className)
    for(const el of root.querySelectorAll('video'))if(el.error)problem('video '+idx+' error '+el.error.code)
  }
  function sceneState(s,el){
    if(s.type==='shuffle')return shuff
    if(s.type==='car')return auto.dataset.carState
    if(s.type==='pulse')return el.querySelector('.zp-title')?.textContent||''
    if(s.type==='forkgame')return Number(el.querySelector('.fg-reveal')?.style.opacity)>.9?'answer':'poll'
    if(s.type==='spot')return el.classList.contains('known')?'answer':el.classList.contains('helping')?'hint':'play'
    return ''
  }
  function sample(){
    if(!started||!origin||doneAt!==null)return
    const wall=elapsed(),at=Math.round(pos()*1000),s=info(),el=elNow()
    if(!voiceTap&&audioCtx&&voiceBus&&musicBus){
      voiceTap=tap(voiceBus);musicTap=tap(musicBus)
    }
    if(!voiceTap||audioCtx.state!=='running'){
      if(wall>550)problem('audio state '+now+' '+(audioCtx?.state||'absent'))
    }
    if(!autoRun||paused||muted||showMaster?.gain.value===0)problem('unexpected transport or mute at '+now)
    const state=sceneState(s,el)
    if(now!==lastIndex||phase!==lastPhase||state!==lastState){
      events.push({index:now,id:s.orig,wall,at,phase,state})
      if(lastIndex!==now){
        if(lastIndex>=0)audit(pages[lastIndex],lastIndex)
        lastAudit=-1
      }
      lastIndex=now;lastPhase=phase;lastState=state
    }
    if(at>=950&&at-lastAudit>=950){
      audit(el,now);lastAudit=at
      const visible=el.classList.contains('on')&&getComputedStyle(el).visibility==='visible'&&Number(getComputedStyle(el).opacity)>.5
      if(!visible||document.querySelectorAll('#stage > section.on').length!==1)problem('inactive or overlapping scene '+now)
    }
    frames.push([now,at,wall,voiceTap?.()??-120,musicTap?.()??-120,Math.round((musicBus?.gain.value??0)*1000)])
    if(autoDone){doneAt=wall;audit(el,now);clearInterval(interval)}
  }
  document.querySelector('.launch').addEventListener('click',()=>{
    origin=performance.now()
    interval=setInterval(sample,35)
    if(smoke)setTimeout(()=>{
      if(started&&!autoDone){firstJump=elapsed();jump(slides.length-1);sample()}
    },cut)
  },{once:true,capture:true})
  window.__playthroughRead=()=>{
    const data={wall:origin?elapsed():0,firstJump,doneAt,status,events,frames,index:now,
      mediaErrors:window.__playthroughMedia.splice(0),sampleRate:audioCtx?.sampleRate,clockAt:Math.round(pos()*1000)}
    status=[];events=[];frames=[]
    return data
  }
}

function inspectFinal(){
  const el=elNow()
  const visible=node=>{
    if(!node)return false
    const r=node.getBoundingClientRect()
    if(r.width<1||r.height<1||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return false
    for(let a=node;a;a=a.parentElement){
      const s=getComputedStyle(a)
      if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<.1)return false
    }
    return true
  }
  return {autoDone,started,paused,autoRun,muted,index:now,type:type(),active:visible(el),
    title:visible(el.querySelector('.postscript h1'))?el.querySelector('.postscript h1').innerText:'',
    greeting:visible(el.querySelector('.postscript p'))?el.querySelector('.postscript p').innerText:'',
    photos:[...el.querySelectorAll('.lastPair img')].filter(p=>visible(p)&&p.complete&&p.naturalWidth>0).length,
    lobbyHidden:!visible(document.querySelector('#lobby')),domImages:document.images.length,
    badImages:[...document.images].filter(i=>i.hasAttribute('src')&&(!i.complete||!i.naturalWidth)).map(i=>i.className)}
}
async function pixels(page){
  const shot=await page.screenshot({type:'png',timeout:10000})
  const lum=await sharp(shot).resize(160,90).greyscale().raw().toBuffer()
  const mean=lum.reduce((n,x)=>n+x,0)/lum.length
  const deviation=Math.sqrt(lum.reduce((n,x)=>n+(x-mean)**2,0)/lum.length)
  return {mean:Math.round(mean),deviation:Math.round(deviation),
    litPercent:Math.round(100*lum.filter(x=>x>45).length/lum.length),
    sha256:createHash('sha256').update(shot).digest('hex')}
}

function summarise(s,observed,planned,duration,report,partial){
  const {events,frames}=observed,first=events[0],last=frames.at(-1)
  const fail=msg=>report.errors.push(s.index+' '+s.type+' '+msg)
  const warn=msg=>report.warnings.push(s.index+' '+s.type+' '+msg)
  const rec={index:s.index,id:s.id,type:s.type,name:s.name,planMs:planned,entryMs:first.wall,
    driftMs:first.wall-planned,firstLocalMs:first.at,lastLocalMs:last[1],durationMs:duration,
    sampleCount:frames.length,transitions:events.map(({wall,at,phase,state})=>({wall,at,phase,state}))}
  if(first.id!==s.id||Math.abs(rec.driftMs)>tolerance||first.at>tolerance)fail('incorrect entry or timing '+rec.driftMs+' ms')
  if(!partial&&Math.abs(duration-s.lenMs)>tolerance)fail('duration '+duration+' ms, expected '+s.lenMs)
  if(!partial){
    for(const [idx,at] of s.steps.entries()){
      const event=events.find(e=>e.phase===idx+1)
      if(!event||Math.abs(event.at-at)>tolerance)fail('step '+(idx+1)+' missing or late at '+at+' ms')
    }
    if(s.type==='car'){
      for(const [state,at] of [['running',7000],['gift',18500],['done',21800]]){
        const event=events.find(e=>e.state===state)
        if(!event||Math.abs(event.at-at)>tolerance)fail('car '+state+' missing or late')
      }
    }
    if(s.type==='shuffle'&&(!events.some(e=>e.state==='moving')||!events.some(e=>e.state==='done')))fail('shuffle did not finish')
    if(['forkgame','spot'].includes(s.type)&&!events.some(e=>e.state==='answer'))fail('answer not shown')
    if(s.type==='pulse'&&events.filter(e=>e.state==='Слушаем!').length!==3)fail('expected three pulse rounds')
  }
  rec.maxPollGapMs=maximum(frames.slice(1).map((f,i)=>f[2]-frames[i][2]))
  if(rec.maxPollGapMs>tolerance)fail('sampling stalled for '+rec.maxPollGapMs+' ms')
  else if(rec.maxPollGapMs>450)warn('sampling gap '+rec.maxPollGapMs+' ms')
  const active=frames.filter(f=>f[3]>=-57)
  const voiced=active.filter(f=>s.clips.some(c=>f[1]>=c.at+165&&f[1]<c.at+c.dur-75))
  const spaces=frames.filter(f=>s.clips.every(c=>f[1]<c.at-90||f[1]>c.at+c.dur+250))
  const stray=spaces.filter(f=>f[3]>=-50)
  const music=frames.filter(f=>f[4]>=-68)
  const simultaneous=voiced.filter(f=>f[4]>=-68)
  const unattenuated=simultaneous.filter(f=>f[5]>540)
  const steady=spaces.filter(f=>f[4]>=-68)
  rec.audio={
    voicePeakDb:maximum(active.map(f=>f[3]),-120),musicPeakDb:maximum(frames.map(f=>f[4]),-120),
    musicSamples:music.length,spokenMusicSamples:simultaneous.length,unduckedSamples:unattenuated.length,
    musicDuringVoiceDb:rmsDb(simultaneous.map(f=>f[4])),voiceOverMusicDb:rmsDb(simultaneous.map(f=>f[3])),
    musicBetweenLinesDb:rmsDb(steady.map(f=>f[4])),gapVoiceSamples:stray.length,
    musicGainDuringVoice:simultaneous.length?minimum(simultaneous.map(f=>f[5]))/1000:null,
    peakGainBetweenLines:steady.length?maximum(steady.map(f=>f[5]))/1000:null
  }
  if(unattenuated.length>=6&&unattenuated.length>simultaneous.length*.2)fail('music not attenuated during speech')
  if(stray.length>10)warn('voice detected outside narration windows, '+stray.length+' samples')
  rec.clips=[]
  for(const [idx,c] of s.clips.entries()){
    if(partial&&c.at+c.dur>last[1]+100)continue
    const end=c.at+c.dur
    const range=frames.filter(f=>f[1]>=c.at&&f[1]<end)
    const speech=range.filter(f=>f[3]>=-57)
    const sound=speech.map(f=>f[1])
    const first=sound[0],final=sound.at(-1)
    const gap=maximum(sound.slice(1).map((at,i)=>at-sound[i]))
    const result={idx,atMs:c.at,durMs:c.dur,samples:range.length,heard:sound.length,
      firstVoiceMs:first??null,lastVoiceMs:final??null,longestInternalGapMs:gap,
      voicePeakDb:maximum(range.map(f=>f[3]),-120),voiceRmsDb:rmsDb(range.map(f=>f[3])),
      musicRmsDb:rmsDb(range.map(f=>f[4])),minMusicGain:minimum(range.map(f=>f[5]),1000)/1000}
    rec.clips.push(result)
    if(!c.srcOk||!speech.length||result.voicePeakDb< -52||speech.length<range.length*.06)fail('missing or silent speech '+idx+' at '+c.at+' ms')
    else{
      if(gap>1150||first-c.at>850||end-final>970)warn('long speech pause in clip '+idx+' at '+c.at+' ms')
      if(gap>2300||first-c.at>1900||end-final>2000)fail('possible speech dropout in clip '+idx)
      if(result.minMusicGain>.58)fail('ducking missing for speech '+idx)
    }
  }
  return rec
}

async function play(browser,key,seconds){
  const file=local(key+'.html'),log=local('play-'+key+(smoke?'.smoke':'')+'.json')
  const report={variant:key,mode:smoke?'smoke':'real-time',input:path.basename(file),startedAt:clock(Date.now()),
    browser:browser.version(),mutedBrowser:true,expectedMs:seconds*1000,toleranceMs:tolerance,
    audioMethod:{tap:'voiceBus and musicBus',fftSize:2048,pollMs:35,voiceDbThreshold:-57,musicDbThreshold:-68},
    state:'running',errors:[],warnings:[],scenes:[]}
  const fail=msg=>{const str=simplify(msg);if(!report.errors.includes(str)&&report.errors.length<240)report.errors.push(str)}
  function write(){
    report.updatedAt=clock(Date.now())
    report.completedScenes=report.scenes.length
    report.verifiedClips=report.scenes.reduce((n,s)=>n+s.clips.length,0)
    fs.writeFileSync(log,JSON.stringify(report,null,1)+'\n')
  }
  const context=await browser.newContext({viewport:{width:1280,height:720},offline:true,serviceWorkers:'block'})
  const page=await context.newPage()
  let closed=false
  page.on('crash',()=>{closed=true;fail('Chrome page crashed')})
  page.on('close',()=>{closed=true})
  page.on('pageerror',e=>fail('page error '+e.message))
  page.on('console',m=>{if(m.type()==='error')fail('console error '+m.text().slice(0,340))})
  page.on('request',r=>{if(/^https?:/i.test(r.url()))fail('external request '+new URL(r.url()).hostname)})
  page.on('requestfailed',r=>fail('request failed '+r.resourceType()+' '+r.failure()?.errorText))
  try{
    const source=fs.readFileSync(file)
    report.inputHash=createHash('sha256').update(source).digest('hex')
    write()
    await page.addInitScript(()=>{
      window.__playthroughMedia=[]
      window.addEventListener('error',e=>{
        if(['AUDIO','VIDEO','IMG','SOURCE'].includes(e.target?.tagName))window.__playthroughMedia.push(e.target.tagName+' '+e.target.className)
      },true)
    })
    await page.goto(pathToFileURL(file).href,{timeout:65000,waitUntil:'load'})
    const meta=await page.evaluate(inspect),plan=meta.plan
    report.images=meta.images;report.totalScenes=plan.length;report.totalClips=plan.reduce((a,s)=>a+s.clips.length,0)
    if(meta.variant!==key||meta.totalMs!==report.expectedMs||meta.domScenes!==plan.length||meta.narratedScenes!==plan.length)fail('version or timing metadata mismatch')
    if(meta.images.bad.length)fail('broken embedded images '+meta.images.bad.join(', '))
    const reference=local(key+'-script.json')
    const script=fs.existsSync(reference)?JSON.parse(fs.readFileSync(reference,'utf8')):null
    if(script&&script.length!==plan.length)fail('reference scene count differs')
    let cursor=0
    for(const s of plan){
      if(s.bonus||s.startMs!==cursor||!s.clips.length||s.lenMs<=0)fail('non-contiguous or unvoiced scene '+s.index)
      if(script&&(script[s.index]?.id!==s.id||script[s.index]?.len*1000!==s.lenMs))fail('scene differs from reference '+s.index)
      s.clips.forEach((c,i)=>{
        if(!c.srcOk||c.at<0||c.dur<=0||c.at+c.dur>(s.clips[i+1]?.at??s.lenMs)+170)fail('invalid clip '+s.index+' / '+i)
      })
      cursor+=s.lenMs
    }
    if(cursor!==report.expectedMs||plan.at(-1)?.type!=='outro')fail('bad schedule or missing outro')
    const selected=smoke?[plan[0],plan.at(-1)]:plan
    report.expectedOrder=selected.map(s=>s.id)
    report.plannedWallMs=smoke?cut+plan.at(-1).lenMs:report.expectedMs
    report.plannedClips=selected.reduce((n,s)=>n+s.clips.filter(c=>!smoke||s.index||c.at+c.dur<=cut).length,0)
    await page.evaluate(install,{smoke,cut})
    const began=Date.now()
    await page.locator('.launch').click({timeout:10000})
    console.log(key,'launch',report.mode,selected.length,'scenes,',report.plannedClips,'clips')
    let lastSave=0,current=null,doneAt=null
    const finish=(wall)=>{
      if(!current)return
      const s=plan[current.index]
      const rec=summarise(s,current,smoke&&s.index?report.jumpAtMs:s.startMs,wall-current.events[0].wall,report,smoke&&s.index===0)
      report.scenes.push(rec)
      console.log(key,rec.index,rec.type,'entry',rec.entryMs,'drift',rec.driftMs,'ms,',rec.clips.length,'clips, errors',report.errors.length)
      current=null
    }
    while(!closed&&Date.now()-began<report.plannedWallMs+25000){
      await page.waitForTimeout(750)
      const read=await page.evaluate(()=>window.__playthroughRead())
      report.playing={index:read.index,localMs:read.clockAt,wallMs:read.wall}
      report.sampleRate=read.sampleRate;report.jumpAtMs=read.firstJump
      for(const problem of read.status)fail(problem)
      for(const bad of read.mediaErrors)fail('broken media '+bad)
      const before=report.scenes.length
      for(const f of read.frames){
        if(current?.index!==f[0]){
          finish(f[2])
          const expected=selected[report.scenes.length]
          if(expected?.index!==f[0])fail('unexpected scene '+f[0]+', expected '+expected?.index)
          current={index:f[0],events:[],frames:[]}
        }
        while(read.events.length&&read.events[0].wall<=f[2]&&read.events[0].index===f[0])current.events.push(read.events.shift())
        current.frames.push(f)
      }
      if(read.doneAt!==null){doneAt=read.doneAt;finish(doneAt);break}
      if(before!==report.scenes.length||read.wall-lastSave>10000){lastSave=read.wall;write()}
    }
    if(doneAt===null)throw Error('autoplay did not reach its end before the deadline')
    report.actualMs=doneAt
    report.wallDriftMs=doneAt-report.plannedWallMs
    if(Math.abs(report.wallDriftMs)>tolerance)fail('total wall clock drift '+report.wallDriftMs+' ms')
    if(report.scenes.length!==selected.length)fail('scene count mismatch')
    const heard=report.scenes.reduce((n,s)=>n+s.clips.length,0)
    if(heard!==report.plannedClips)fail('expected '+report.plannedClips+' speech windows, got '+heard)
    report.audioTotals={}
    for(const k of ['musicSamples','spokenMusicSamples','unduckedSamples','gapVoiceSamples']){
      report.audioTotals[k]=report.scenes.reduce((n,s)=>n+s.audio[k],0)
    }
    if(!report.audioTotals.musicSamples||!report.audioTotals.spokenMusicSamples)fail('music bus silent or no overlap during speech')
    await page.waitForTimeout(450)
    const final=report.final=await page.evaluate(inspectFinal)
    final.pixels=await pixels(page)
    if(!final.autoDone||!final.started||!final.autoRun||final.paused||final.muted||final.index!==plan.length-1||
       final.type!=='outro'||!final.active||!final.lobbyHidden||!final.title||!final.greeting||final.photos<2||
       final.badImages.length||final.pixels.deviation<14||final.pixels.litPercent<7)fail('final frame is incomplete or not held')
    if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==report.inputHash)report.warnings.push('source changed after this playback started')
  }catch(e){fail(e.stack||e.message)}
  finally{
    await context.close().catch(()=>{})
    report.endedAt=clock(Date.now())
    report.state=report.errors.length?'failed':'passed'
    write()
    console.log(key,report.state,path.basename(log),report.errors.slice(0,7))
  }
  return !report.errors.length
}
;(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--mute-audio','--no-first-run','--disable-sync','--disable-background-networking','--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--enable-unsafe-swiftshader']})
  try{
    for(const [key,seconds] of [['air',1800],['cat',1124]]){
      if(!await play(browser,key,seconds))process.exitCode=1
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(simplify(e.stack));process.exitCode=1})
