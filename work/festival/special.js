// All film cues use the same clock as the dialogue. The scene number is the stable source id.
;window.ZFestival=(()=>{
 const isCat=variant==='cat', backing=players.disco, ranges=[[0,96],[96,228],[228,346],[346,450]]
 const base=variant==='host'?.39:.48
 let track=-1, frame=0, bgJob=0, pending=false, source=null,layer=null,root=null,cur=-1,ride=null,fxName='',cut=false,prev=-1,last=0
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
   if(s.orig===63){
    ride=document.createElement('div')
    ride.className='zride'
    ride.style.backgroundImage='url("'+media.mandarinRide+'")'
    ride.innerHTML='<div class="notice"><div class="tag">Мандарин &nbsp; / &nbsp; Тест-драйв</div><h1>С места<br><i>до кухни</i></h1><p>За четыре секунды.</p></div><small>Фотофантазия &nbsp; • &nbsp; ИИ</small>'
    page.appendChild(ride)
   }
 }
 function removeEffect(){
   if(frame)TVClock.stop(frame);frame=0
   if(source)try{source.destroy()}catch(e){console.warn('Завершение сцены',e.message)}
   root?.classList.remove('zfeature','finale-photos')
   layer?.remove();source=null;layer=null;fxName='';ride?.classList.remove('show')
 }
 function effectAt(t){
   if(fxName==='ZLens')return t-info().steps[0]+.91
   return Math.min(t,info().len-.01)
 }
 function draw(){
   frame=0
   if(!started||elNow()!==root)return
   const t=pos(),t0=isCat?11.6:13.15,t1=isCat?18.45:19.15
   if(cur===63){
    ride.classList.toggle('show',t>=t0&&t<t1)
    if(t>=t0&&t<t1&&!cut){Foley('shutter');cut=true}
   }
   if(source){
    let at=effectAt(t)
    if(fxName==='ZMidnight')root.classList.toggle('finale-photos',t>=7.3&&t<17.7)
    if(fxName==='ZLens'){
     if(at>2.22){removeEffect();return}
     if(at>=.9&&!cut){Foley('shutter');cut=true}
    }
    if(at>=0&&Math.abs(last-at)>.0005){
     last=at
     try{source.draw(at)}catch(e){console.warn(fxName,e.message);removeEffect();return}
    }
   }
   if(t>info().len+.1&&fxName!=='ZLens')return
   if(fxName==='ZLens'&&effectAt(t)<-.1)frame=TVClock.delay(draw,53)
   else if(!source&&cur===63){if(t<t1)frame=TVClock.delay(draw,42)}
   else if(source)frame=TVClock.frame(draw)
 }
 function enter(){
   removeEffect();prev=cur;cur=info().orig;cut=false;last=-1;root=elNow()
   switchCue(cur)
   if(!started)return
   fxName=({10:'ZRailNight',57:'ZLetter',74:'ZMidnight'})[cur]||(info().type==='spot'?'ZLens':'')
   if(fxName&&window[fxName]&&!reduced){
      source=window[fxName]
      layer=document.createElement('canvas');layer.className='festival-canvas';layer.width=1600;layer.height=900;layer.setAttribute('aria-hidden','true')
      root.appendChild(layer)
      try{source.mount(layer);root.classList.add('zfeature')}catch(e){console.warn('Сцена',fxName,e.message);removeEffect();return}
   }
   if(source||cur===63)draw()
 }
 return { enter, get current(){return {cur,track,fxName,loaded:!!source}} }
})()
