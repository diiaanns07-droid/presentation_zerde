// All film cues use the same clock as the dialogue. The scene number is the stable source id.
;window.ZFestival=(()=>{
 const isCat=variant==='cat', backing=players.disco, ranges=[[0,96],[96,228],[228,346],[346,450]]
 const base=variant==='host'?.39:.48
 let track=-1, frame=0, bgJob=0, pending=false, source=null,layer=null,root=null,cur=-1,ride=null,fxName='',cut=false,last=0
 let stillId=0, activePrint=null, printTime=-1
 let lensPlate=null
 const effects={10:'ZRailNight',20:'ZPie',21:'ZGuard',57:'ZLetter',63:'ZParcel',66:'ZParcel',67:'ZCurtain',74:'ZMidnight'}
 const moduleFor = s => s&&(effects[s.orig]||(s.type==='spot'?'ZLens':''))
 let queued=null
 // Compile textures without blocking speech or the first frame of a new scene.
 // The worker only draws the approved canvas animation. The show's clock remains authoritative.
 function drawOnThread(name,build){
   const scope={}
   build(scope,{createElement(kind){
     if(kind!=='canvas')throw Error('Only canvas surfaces are available')
     return new OffscreenCanvas(1,1)
   }})
   const frame=new OffscreenCanvas(1600,900)
   const animation=scope[name]
   animation.mount(frame)
   self.onmessage=e=>{
     const t=e.data
     animation.draw(t)
     const picture=frame.transferToImageBitmap()
     self.postMessage({picture,t},[picture])
   }
   self.postMessage({ready:true})
 }
 function register(name,build){
   build(window,document)
   if(!window.OffscreenCanvas||!window.Worker||reduced)return
   const sync=window[name]
   let job=null,url=null,target=null,first=null,ink=null,useSync=false
   let ready=false,request=null,desired=0,visible=-1,blocked=false
   function revoke(){if(url){URL.revokeObjectURL(url);url=null}}
   function release(){
     if(job)job.terminate()
     job=null;revoke()
     if(first)first.close()
     first=null;ready=false;request=null
   }
   function direct(){
     if(!target||useSync)return
     sync.mount(target);useSync=true
     sync.draw(desired);visible=desired
   }
   function fallback(){
     blocked=true;release();direct()
   }
   function paint(bitmap,t){
     ink=ink||target.getContext('2d',{alpha:true})
     ink.clearRect(0,0,target.width,target.height)
     ink.drawImage(bitmap,0,0)
     // A direct chapter jump can bypass the preceding scene. Dissolve into the
     // moving image from the existing winter backdrop once textures are ready.
     if(visible<0&&t>.12&&['ZLetter','ZMidnight','ZRailNight','ZPie'].includes(name)){
       target.animate?.([{opacity:0},{opacity:1}],{duration:340,easing:'ease-out'})
     }
     bitmap.close();visible=t
   }
   // Keep at most one frame in flight. If several ticks pass, render the newest time.
   function pull(){
     if(!ready||request!==null||visible===desired)return
     request=desired;job.postMessage(desired)
   }
   function warm(){
     if(job||blocked||useSync)return
     try{
       const code='('+drawOnThread.toString()+')('+JSON.stringify(name)+','+build.toString()+')'
       url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
       const worker=job=new Worker(url,{name:'Zerde '+name})
       worker.onmessage=e=>{
         const {picture,t}=e.data
         if(worker!==job){picture?.close();return}
         if(e.data.ready){revoke();ready=true;pull();return}
         request=null
         if(!target){first?.close();first=picture;visible=t;return}
         if(t<=desired)paint(picture,t)
         else picture.close()
         pull()
       }
       worker.onerror=e=>{e.preventDefault();if(job===worker)fallback()}
     }catch{fallback()}
   }
   window[name]={
    warm,
    mount(canvas){
      target=canvas
      if(blocked){direct();return}
      if(first){paint(first,visible);first=null}
      // Direct jumps can start without a previous scene to prepare them.
      if(!job&&['ZParcel','ZCurtain','ZGuard'].includes(name)){direct();return}
      warm();pull()
    },
    draw(at){
      desired=at
      if(useSync){sync.draw(at);visible=at;return}
      pull()
    },
    destroy(){
      if(useSync)sync.destroy()
      useSync=false;target=ink=null;desired=0;visible=-1;release()
    },
    get state(){return [useSync?'direct':ready?'worker':blocked?'fallback':'waiting',visible]}
   }
 }
 function ahead(){
   if(queued&&queued!==source)queued.destroy()
   queued=null
   if(!started||reduced)return
   const after=slides.slice(now+1).find(s=>withBonus||!s.bonus)
   const next=window[moduleFor(after)]
   if(!next?.warm||next===source||next===window.ZLens&&lensPlate)return
   queued=next
   const lead=after.orig===74?9.5:5.25
   timed(()=>{if(queued===next)next.warm()},autoRun?Math.max(.16,info().len-lead):.18)
 }
 // The glass clock has twelve mechanical strikes. Match each strike to the city
 // lights, then give the distant fireworks a short acoustic delay across the river.
 let midnightBus=null
 function midnightSounds(){
   const c=audioCtx
   if(!c||!sfxBus||!buffer)return
   const bus=midnightBus=c.createGain(), start=pos(), speech=narration[now]||[]
   bus.connect(sfxBus)
   function cue(t,fn){
     if(start>t+.06)return
     const underVoice=speech.some(v=>t>v.at-.42&&t<v.at+v.dur+.08)
     timed(()=>{
       if(midnightBus!==bus||paused||muted||Math.abs(pos()-t)>.16)return
       const level=underVoice?.38:variant==='host'?.68:1
       fn(c.currentTime,level)
     },t)
   }
   function hit(src,out,time,amp,len){
     const env=c.createGain()
     env.gain.setValueAtTime(.00001,time)
     env.gain.linearRampToValueAtTime(amp,time+.007)
     env.gain.exponentialRampToValueAtTime(.00001,time+len)
     src.connect(env);env.connect(bus)
     out.start(time);out.stop(time+len+.015)
   }
   function metal(t,hz,level,len){
     const o=c.createOscillator()
     o.frequency.value=hz
     hit(o,o,t,level,len)
   }
   function crack(t,hz,level,len){
     const n=c.createBufferSource(),filter=c.createBiquadFilter()
     n.buffer=buffer;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.74
     n.connect(filter);hit(filter,n,t,level,len)
   }
   for(let i=0;i<12;i++)cue(4+.45*i,(t,g)=>{
     // Inharmonic bronze overtones, progressively farther away as the camera pulls out.
     const k=g*(i===0?1.14:i===11?1:.96-i*.035)
     for(const [f,a,d] of [[196,.032,1.23],[392,.06,1.56],[394.3,.022,1.31],[470,.018,.89],[785,.027,.75],[1071,.016,.41],[1608,.009,.32]])
       metal(t,f,k*a,d)
     crack(t,1920,k*.044,.09)
   })
   for(const [flash,strength] of [[10.5,.57],[11.85,.62],[14.4,.72],[15.1,.42],[17.25,.6],[19.5,.77],[21.1,.52],[25.95,1.1]]){
     cue(flash+.16,(t,g)=>{
       const k=g*strength,o=c.createOscillator()
       o.frequency.setValueAtTime(132,t)
       o.frequency.exponentialRampToValueAtTime(53,t+.28)
       hit(o,o,t,k*.088,.57)
       crack(t,620,k*.22,.33)
       crack(t+.073,183,k*.33,.94)
       for(let j=0;j<5;j++)crack(t+.14+j*.074+(j%2)*.034,2610+j*320,k*.024,.15)
     })
   }
 }
 const reveals={
   24:['Olivier',15.16,'По списку &nbsp; / &nbsp; Один гость','«Немного.<br><i>На пробу»</i>',''],
   25:['Crumbs',19.72,'Скрытая камера &nbsp; / &nbsp; Кухня','«Я только<br><i>понюхал»</i>',''],
   26:['Harbor',24.35,'Паспортный контроль &nbsp; / &nbsp; Нью-Йорк','Цель<br><i>визита?</i>','Погладиться.'],
   27:['Florist',28.44,'Памятка по уходу','Не<br><i>поливать!</i>','Гладить дважды в день.'],
   28:isCat?['Staff',36.66,'Отдел кадров &nbsp; / &nbsp; Зерде','Кандидат<br><i>месяца</i>','Собеседование длится <time></time>']:
      ['Staff',36.66,'Доска почёта &nbsp; / &nbsp; Зерде','Сотрудник<br><i>месяца</i>','Стаж в компании <time></time>']
 }
 const startOfGame=slides.find(s=>s.orig===24)?.sec||0
 const cueOffsets=[0,0,0,0]
 const others=Object.keys(players).filter(name=>!['disco','ding'].includes(name))
 // Each programme chapter can cut from the running music bed to its own synchronised musical sting.
 function choice(id){
   if(id===83||id===67||id===74)return -1
   if([0,4,1,2,3,18,19,20,21,22,80,81,82].includes(id))return 1
   if((id>=24&&id<=32)||(id>=40&&id<=49)||id===73)return 3
   if((id>=33&&id<=39)||(id>=51&&id<=60)||(id>=70&&id<=72))return 2
   return 0
 }
 function updateMusic(){
   if(!started||autoDone){if(!backing.paused)backing.pause();return}
   if(paused)return
   const playing=others.some(k=>{const a=players[k];return !a.paused&&!a.ended&&a.volume>.012})
   const t=pos(), stop=track<0||cur===69&&phase<3||cur===4&&t>9.9||cur===73&&t>16||cur===0&&variant==='host'&&t<5.4
   if(stop||playing){
     if(!backing.paused){
       backing.volume=Math.max(0,backing.volume-.165)
       if(backing.volume<.025){backing.pause();backing.volume=0}
     }
     return
   }
   const [lo,hi]=ranges[track]
   if(backing.currentTime<lo-.1||backing.currentTime>hi-.07||backing.ended){backing.currentTime=lo+.025;backing.volume=0}
   const tail=Math.min(1,(hi-backing.currentTime)/.58), setup=cur===0||cur===4
   const limit=base*(setup?.62:1)*Math.max(0,tail)
   if(backing.paused&&!pending){
     backing.volume=0;backing.muted=muted;pending=true
     backing.play().then(()=>{pending=false}).catch(()=>{pending=false})
   }
   backing.volume=Math.max(0,Math.min(1,backing.volume+Math.max(-.06,Math.min(.045,limit-backing.volume))))
 }
 function musicTick(){
   bgJob=0;updateMusic()
   if(started&&!autoDone)bgJob=TVClock.delay(musicTick,55)
 }
 function switchCue(id){
   if(bgJob)TVClock.stop(bgJob);bgJob=0
   if(started&&players.bells&&(id===5||id===71)){
     // The photo roll gets one phrase. Bring back the same refrain for the audience's own photograph.
     const at=pos(),finish=id===5?15:27.6
     if(at<finish){
       play('bells',variant==='host'?.255:.335,true,at)
       timed(()=>fadeOff(players.bells,id===5?735:1330),finish-.58)
     }
   }
   const next=choice(id)
   if(next!==track||!started){
    if(track>=0&&backing.currentTime>ranges[track][0])cueOffsets[track]=backing.currentTime-ranges[track][0]
    backing.pause();backing.volume=0
    if(!started){track=-1;cueOffsets.fill(0);return}
    track=next
    if(track>=0){
     const [a,b]=ranges[track], off=cueOffsets[track]
     backing.currentTime=a+((off>0&&off<b-a-2)?off:.025)
    }
   }
   musicTick()
 }
 // Pre-set the cat news studio before the first cue to avoid a one-frame flash.
 for(const [i,s] of slides.entries()){
   const page=pages[i]
   if(isCat&&s.type==='studio'&&media.mandarinStudio){
    page.classList.add('zstudio')
    const b=page.querySelector('.back')
    if(b)b.style.backgroundImage='url("'+media.mandarinStudio+'")'
   }
   if(variant!=='host')for(const el of page.querySelectorAll('.ticker span')){
    el.textContent=el.textContent.replaceAll('В студии Диас',isCat?'В студии кот Мандарин':'В эфире Астана и Алматы')
    el.dataset.repeat=el.textContent
   }
   if(reveals[s.orig]){
    const [name,at,tag,title,sub]=reveals[s.orig]
    const print=document.createElement('aside')
    print.className='zprint z'+name
    print.style.backgroundImage='url("'+media['mandarin'+name]+'")'
    print.innerHTML='<div class="print-copy"><div class="print-cap">'+tag+'</div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div><small>Фотошутка &nbsp; • &nbsp; ИИ</small>'
    page.append(print)
   }
   if(s.orig===63){
    ride=document.createElement('div')
    ride.className='zride'
    ride.style.backgroundImage='url("'+media.mandarinRide+'")'
    ride.innerHTML='<div class="notice"><div class="tag">Мандарин &nbsp; / &nbsp; Тест-драйв</div><h1>С места<br><i>до кухни</i></h1><p>За четыре секунды.</p></div><small>Фотофантазия &nbsp; • &nbsp; ИИ</small>'
    page.appendChild(ride)
   }
 }
 // On manual playback the still must never give away the answer, even if the host waits longer than the countdown.
 function develop(){
   stillId=0
   if(!started||elNow()!==root||!activePrint)return
   const t=pos(), known=root.classList.contains('known')
   if(!known)printTime=-1
   // The host's click sets markTime to the answer cue. Keep the reveal tied
   // to that click even when the GPU needs extra frames to draw the lens.
   if(known&&printTime<0)printTime=autoRun?reveals[cur][1]:info().steps[0]+4.7
   const show=known&&t>=printTime
   if(show&&!activePrint.classList.contains('developed'))Foley(cur===28?'ding':'shutter')
   activePrint.classList.toggle('developed',show)
   if(show&&cur===28){
     const time=Math.max(0,Math.floor(info().sec+t-(isCat?0:startOfGame)))
     const digits=[Math.floor(time/3600),Math.floor(time/60)%60,time%60].map(x=>String(x).padStart(2,'0')).join(':')
     const node=activePrint.querySelector('time')
     if(node.textContent!==digits)node.textContent=digits
   }
   stillId=TVClock.delay(develop,show?123:48)
 }
 function removeEffect(keepLens=false){
   if(frame)TVClock.stop(frame);frame=0
   try{
     if(source&&source!==window.ZLens)source.destroy()
     if(lensPlate){
       if(keepLens)window.ZLens.draw(0)
       else{window.ZLens.destroy();lensPlate=null}
     }
   }catch(e){lensPlate=null;console.warn('Завершение сцены',e.message)}
   root?.classList.remove('zfeature','clock-intro','finale-photos','finale-card')
   layer?.remove();source=null;layer=null;fxName='';ride?.classList.remove('show')
 }
 function effectAt(t){
   if(fxName==='ZCurtain')return cur===68?Math.min(12,8+t):Math.min(7.999,t)
   if(fxName==='ZLens')return !autoRun&&!phase?-1:t-info().steps[0]+.91
   if((fxName==='ZPie'||fxName==='ZGuard')&&!phase&&!autoRun)return Math.min(t,info().steps[0]-.04)
   return Math.min(t,info().len-.01)
 }
 function draw(){
   frame=0
   if(!started||elNow()!==root)return
   const t=pos(),t0=isCat?11.6:variant==='air'?16.8:13.15,t1=isCat?18.45:variant==='air'?21.04:19.15
   if(cur===63){
    ride.classList.toggle('show',t>=t0&&t<t1)
    if(t>=t0&&t<t1&&!cut){Foley('shutter');cut=true}
   }
   if(source){
    let at=effectAt(t)
    if(cur===68&&fxName==='ZCurtain'&&t>=4.01){removeEffect();return}
    if(fxName==='ZMidnight'){
      root.classList.toggle('clock-intro',t<6.3)
      root.classList.toggle('finale-photos',(t>=7.3&&t<17.7)||t>=27.35)
      root.classList.toggle('finale-card',t>=22.7)
    }
    if(fxName==='ZParcel'){
     if(at>5.58){
       removeEffect();cut=false
       if(cur===63)frame=TVClock.delay(draw,112)
       return
     }
     if(at>=2.82&&!cut){Foley('paper');cut=true}
    }
    if(fxName==='ZLens'){
     if(at>2.22){removeEffect(true);return}
     if(at>=.9&&!cut){Foley('shutter');cut=true}
    }
    if(at>=0&&Math.abs(last-at)>.0005){
     last=at
     try{source.draw(at)}catch(e){console.warn(fxName,e.message);removeEffect();return}
    }
   }
   if((fxName==='ZPie'||fxName==='ZGuard')&&!phase&&!autoRun&&t>info().steps[0]-.04){frame=TVClock.delay(draw,50);return}
   if(t>info().len+.1&&fxName!=='ZLens')return
   if(fxName==='ZLens'&&effectAt(t)<-.1)frame=TVClock.delay(draw,53)
   else if(!source&&cur===63){if(t<t1)frame=TVClock.delay(draw,42)}
   else if(source)frame=TVClock.frame(draw)
 }
 function enter(){
   if(midnightBus){midnightBus.gain.setTargetAtTime(0,audioCtx.currentTime,.014);midnightBus=null}
   TVClock.stop(stillId);stillId=0;activePrint?.classList.remove('developed');activePrint=null;printTime=-1
   // Move the actual curtain, already closed, to the winner's stage. A jump directly to
   // the portrait bypasses it. A host who holds the previous shot can wait indefinitely.
   if(started&&cur===67&&info().orig===68&&fxName==='ZCurtain'&&layer&&source){
     if(frame)TVClock.stop(frame)
     frame=0;last=-1;cut=false;cur=68
     root.classList.remove('zfeature')
     root=elNow();root.classList.add('zfeature')
     root.appendChild(layer)
     switchCue(cur);ahead();draw();return
   }
   root?.classList.remove('box-take')
   removeEffect(started&&info().type==='spot');cur=info().orig;cut=false;last=-1;root=elNow()
   switchCue(cur)
   if(!started){ahead();return}
   if(reveals[cur]){activePrint=root.querySelector('.zprint');develop()}
   fxName=moduleFor(info())
   if(fxName&&window[fxName]&&!reduced){
      source=window[fxName]
      const reuse=fxName==='ZLens'&&lensPlate
      layer=reuse||document.createElement('canvas')
      if(!reuse){layer.className='festival-canvas';layer.width=1600;layer.height=900;layer.setAttribute('aria-hidden','true')}
      root.appendChild(layer)
      try{
        if(!reuse)source.mount(layer)
        if(fxName==='ZLens')lensPlate=layer
        if(fxName==='ZParcel'){
          root.style.setProperty('--box-clock',(-pos())+'s')
          root.classList.add('box-take')
        }
        root.classList.add('zfeature')
      }catch(e){console.warn('Сцена',fxName,e.message);removeEffect();return}
   }
   if(fxName==='ZMidnight'&&source)midnightSounds()
   ahead()
   if(source||cur===63)draw()
 }
 return { register,enter, get current(){return {cur,track,fxName,loaded:!!source,mode:source?.state}} }
})()
