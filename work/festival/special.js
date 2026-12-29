// All film cues use the same clock as the dialogue. The scene number is the stable source id.
;window.ZFestival=(()=>{
 const isCat=variant==='cat', backing=players.disco, ranges=[[0,96],[96,228],[228,346],[346,450]]
 const base=variant==='host'?.39:.48
 let track=-1, frame=0, bgJob=0, pending=false, source=null,layer=null,root=null,cur=-1,ride=null,fxName='',cut=false,last=0
 let stillId=0, activePrint=null, printTime=-1
 let lensPlate=null
 const reveals={
   25:['Crumbs',19.72,'Скрытая камера &nbsp; / &nbsp; Кухня','«Я только<br><i>понюхал»</i>',''],
   26:['Harbor',24.35,'Паспортный контроль &nbsp; / &nbsp; Нью-Йорк','Цель<br><i>визита?</i>','Погладиться.'],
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
   if(known&&printTime<0)printTime=autoRun?reveals[cur][1]:t+4.7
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
   root?.classList.remove('zfeature','finale-photos')
   layer?.remove();source=null;layer=null;fxName='';ride?.classList.remove('show')
 }
 function effectAt(t){
   if(fxName==='ZLens')return !autoRun&&!phase?-1:t-info().steps[0]+.91
   if(fxName==='ZPie'&&!phase&&!autoRun)return Math.min(t,12.96)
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
    if(fxName==='ZMidnight')root.classList.toggle('finale-photos',(t>=7.3&&t<17.7)||t>=28)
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
   if(t>info().len+.1&&fxName!=='ZLens'&&!(fxName==='ZPie'&&!phase&&!autoRun))return
   if(fxName==='ZPie'&&!phase&&!autoRun&&t>12.96){frame=TVClock.delay(draw,50);return}
   if(fxName==='ZLens'&&effectAt(t)<-.1)frame=TVClock.delay(draw,53)
   else if(!source&&cur===63){if(t<t1)frame=TVClock.delay(draw,42)}
   else if(source)frame=TVClock.frame(draw)
 }
 function enter(){
   TVClock.stop(stillId);stillId=0;activePrint?.classList.remove('developed');activePrint=null;printTime=-1
   removeEffect(started&&info().type==='spot');cur=info().orig;cut=false;last=-1;root=elNow()
   switchCue(cur)
   if(!started)return
   if(reveals[cur]){activePrint=root.querySelector('.zprint');develop()}
   fxName=({10:'ZRailNight',20:'ZPie',57:'ZLetter',63:'ZParcel',66:'ZParcel',74:'ZMidnight'})[cur]||(info().type==='spot'?'ZLens':'')
   if(fxName&&window[fxName]&&!reduced){
      source=window[fxName]
      const reuse=fxName==='ZLens'&&lensPlate
      layer=reuse||document.createElement('canvas')
      if(!reuse){layer.className='festival-canvas';layer.width=1600;layer.height=900;layer.setAttribute('aria-hidden','true')}
      root.appendChild(layer)
      try{
        if(!reuse)source.mount(layer)
        if(fxName==='ZLens')lensPlate=layer
        root.classList.add('zfeature')
      }catch(e){console.warn('Сцена',fxName,e.message);removeEffect();return}
   }
   if(source||cur===63)draw()
 }
 return { enter, get current(){return {cur,track,fxName,loaded:!!source}} }
})()
