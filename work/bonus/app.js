'use strict'
const $=id=>document.getElementById(id),step=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k)},clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
const stage=$('stage'),field=$('field'),photo=$('photo'),addition=$('addition'),timer=$('clock'),place=$('place'),pin=$('pin'),reticle=$('reticle')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const names=['Пингвин<br><i>с блюдом</i>','Красный<br><i>биплан</i>','Суши<br><i>на ветке</i>','Зеркальный<br><i>шар</i>','Жёлтая<br><i>уточка</i>']
const fit=()=>stage.style.setProperty('--fit',Math.min(innerWidth/1600,innerHeight/900))
fit();addEventListener('resize',fit)
const signals=new Set(), hit=new Set(),tried=new Set(), cues=story.voice
let music=new Audio(story.music),sample=new Audio(),ctx,noise,vol=.98,quiet=false,spoken=null,captions=false,active=false,done=false,paused=false,zero=0,frozen=0,t=0,idx=-1,state='',round=null,forceOriginal=0,liftUntil=0,lastTime=0,lastClock=-1,mouse,muteJob,awake
const play=e=>e.play().catch(err=>{if(err.name==='NotAllowedError'){captions=true}})
function tickSound(k){
 if(!ctx||quiet||paused)return
 const tc=ctx.currentTime
 for(const [delay,hz,dur] of (k==='flip'?[[0,900,.053],[.096,1650,.09]]:k==='yes'?[[0,1160,.17],[.094,1700,.33]]:[[0,1320,.07]])){
  const a=k==='flip'?ctx.createBufferSource():ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter()
  if(k==='flip')a.buffer=noise;else a.frequency.value=hz
  f.type='bandpass';f.Q.value=k==='flip'?1.2:.9;f.frequency.value=hz
  g.gain.setValueAtTime(0,tc+delay);g.gain.linearRampToValueAtTime(vol*(k==='flip'?.28:.049),tc+delay+.006);g.gain.exponentialRampToValueAtTime(.00005,tc+delay+dur)
  a.connect(f);f.connect(g);g.connect(ctx.destination);a.start(tc+delay);a.stop(tc+delay+dur+.025)
 }
}
function hear(at,dt){
 const c=cues.find(e=>at>=e.at&&at<e.at+e.dur)
 if(c!==spoken){
  sample.pause();spoken=c
  if(c){sample.src=c.src;sample.volume=vol;sample.muted=quiet;sample.currentTime=Math.min(c.dur-.05,Math.max(0,at-c.at-.024));play(sample)}
 }
 const txt=$('subs');txt.hidden=!captions||!c;if(c&&txt.textContent!==c.text)txt.textContent=c.text
 const duck=c||cues.some(e=>at>=e.at-.23&&at<=e.at+e.dur+.15)
 const gain=vol*(duck?.113:.42)
 music.volume=clamp(music.volume+(gain-music.volume)*step(0,duck?.144:.58,Math.sqrt(dt)*.7),0,1)
 if(music.readyState>=2&&Math.abs(music.currentTime-at)>.56&&at<179.82)music.currentTime=at
}
function status(x){$('status').hidden=false;$('status').textContent=x;clearTimeout(muteJob);muteJob=setTimeout(()=>$('status').hidden=true,1420)}
async function requestLock(){try{if(!awake&&active&&!done&&!paused&&!document.hidden&&navigator.wakeLock){awake=await navigator.wakeLock.request('screen');awake.addEventListener('release',()=>awake=null)}}catch{}}
function releaseLock(){awake?.release().catch(()=>{});awake=null}
addEventListener('visibilitychange',requestLock)
function captionToggle(){captions=!captions;$('captionToggle').setAttribute('aria-pressed',captions);$('subs').hidden=!captions||!spoken;status(captions?'Субтитры включены':'Субтитры выключены')}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{status('Полный экран — F11')}}
function initAudio(){
 try{ctx??=new AudioContext()
  if(!noise){noise=ctx.createBuffer(1,ctx.sampleRate*.25,ctx.sampleRate);const data=noise.getChannelData(0);for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1}
  ctx.resume().catch(()=>{})
 }catch{}
}
function showIntro(){
 stage.classList.remove('play','final');$('case').hidden=true;$('intro').hidden=false
 $('headline').dataset.fin='';$('headline').innerHTML='Отдел<br><i>находок</i>';$('rules').innerHTML='Пять фотографий. В каждой появится<br>одна новая деталь. Заметите все пять?'
 $('start').innerHTML='Начать игру <span>03:00</span>';$('lobby').hidden=active;$('openprogress').style.display=active?'block':'none';$('freeze').hidden=!active
}
function start(){
 if(active&&!done)return
 initAudio();active=true;paused=done=false;spoken=null;idx=-1;round=null;hit.clear();tried.clear();signals.clear();lastClock=-1;sourceReset()
 music.volume=.1*vol;music.currentTime=0;music.muted=quiet;play(music);zero=performance.now();t=0;showIntro();requestLock()
}
function sourceReset(){
 forceOriginal=0;liftUntil=0;state='';sample.pause();spoken=null;$('subs').hidden=true
}
function home(){
 active=done=paused=false;music.pause();sourceReset();t=0;idx=-1;round=null;$('paused').hidden=true;stage.classList.remove('still')
 $('freeze').textContent='Ⅱ';releaseLock();showIntro()
}
function pause(){
 if(!active||done)return start()
 paused=!paused;$('paused').hidden=!paused;$('freeze').textContent=paused?'▶':'Ⅱ'
 if(paused){frozen=performance.now();sample.pause();music.pause();ctx?.suspend().catch(()=>{});stage.classList.remove('still');releaseLock()}
 else{zero+=performance.now()-frozen;initAudio();play(music);if(spoken)play(sample);requestLock()}
}
function seek(at){
 if(!active||done)start()
 if(paused)pause()
 sourceReset();t=clamp(at,0,179.90);zero=performance.now()-t*1000;music.currentTime=t;lastClock=-1
}
function stepTo(d){
 if(!active||done)return start()
 const times=[0,...story.list.flatMap(s=>[s.at,s.at+5,s.at+s.len-7]),164]
 seek(d>0?times.find(n=>n>t+.28)??179.90:times.reverse().find(n=>n<t-.75)??0)
}
function setup(s,i){
 idx=i;round=s;state='';forceOriginal=0;liftUntil=0;pin.style.opacity=0;reticle.style.opacity=0
 stage.dataset.id=i;stage.classList.add('play');stage.classList.remove('final');$('intro').hidden=true;$('case').hidden=false
 const w=round.w=Math.round(771*s.width/s.height),h=round.h=771
 field.style.width=w+'px';field.style.height=h+'px';const area=w>965?518:1600-w-208
 $('plate').style.right=Math.round((1600-area-w)/2-11)+'px';$('copy').style.width=(area-44)+'px';$('copy').style.left='22px'
 photo.src=s.src;photo.alt=s.place
 const [x,y,b,bh]=s.crop,sw=s.r*w,sh=sw*bh/b
 const cx=round.cx=s.x*w,cy=round.cy=s.y*h
 Object.assign(addition.style,{left:(cx-sw/2)+'px',top:(cy-sh/2)+'px',width:sw+'px',height:sh+'px',opacity:s.alpha,transform:'rotate('+s.angle+'deg)'})
 Object.assign($('sprite').style,{backgroundImage:'url('+story.fx+')',backgroundSize:(sw*1254/b)+'px '+(sh*1254/bh)+'px',backgroundPosition:(-x*sw/b)+'px '+(-y*sh/bh)+'px'})
 round.size=Math.max(sw,sh);const ring=round.size*1.19
 Object.assign($('outline').style,{left:cx+'px',top:cy+'px',width:ring+'px',height:ring+'px'})
 const glass=document.createElement('div');glass.removeAttribute('id');glass.style.cssText='width:'+w+'px;height:'+h+'px'
 const copy=$('scene').cloneNode(true);copy.removeAttribute('id');copy.style.cssText='position:absolute;inset:0'
 copy.querySelector('#outline').remove();copy.querySelector('#addition').style.display='block'
 copy.querySelector('img').style.cssText='position:absolute;inset:0;width:100%;height:100%'
 copy.querySelector('#addition').style.position='absolute';copy.querySelector('#sprite').style.cssText+=';position:absolute;inset:0;background-repeat:no-repeat;'
 copy.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'))
 glass.append(copy);reticle.replaceChildren(glass)
 const R=136, left=clamp(cx,154,w-154),top=clamp(cy,154,h-154)
 Object.assign(reticle.style,{width:2*R+'px',height:2*R+'px',left:left+'px',top:top+'px'})
 const mag=round.mag=Math.max(1.1,201/round.size)
 glass.style.transform='translate('+(R-4-cx*mag)+'px,'+(R-4-cy*mag)+'px) scale('+mag+')'
 $('steps').innerHTML=story.list.map((s,k)=>'<span class="'+(k<=i?'lit':'')+'"></span>').join('');$('level').textContent='Кадр 0'+(i+1)+'   /   05';place.textContent=s.place
}
function change(next){
 if(state===next)return
 const task=$('task'),cap=$('caption'),isAnswer=next==='answer'
 const old=state;state=next
 task.innerHTML=({learn:'Запомните<br><i>кадр</i>',seek:'Что здесь<br><i>появилось?</i>',before:'Снова<br><i>оригинал</i>',answer:names[idx]})[state]
 timer.hidden=isAnswer;$('compareBox').hidden=!['before','seek'].includes(state);cap.hidden=!isAnswer
 if(isAnswer){
  cap.textContent=hit.has(idx)?'В точку!':'Запишите себе балл, если угадали'
  if(old)tickSound('yes')
 }
 if(!reduced&&(!old||isAnswer))task.animate([{opacity:.2,transform:'translateY(24px)'},{opacity:1,transform:'translateY(0)'}],{duration:425,easing:'ease-out'})
}
function compare(){if(!active||paused||state!=='seek'&&state!=='before')return;forceOriginal=t+1.26;tickSound('flip')}
function locate(e){
 if(!round||!active||paused||state!=='seek'||hit.has(idx))return
 const a=field.getBoundingClientRect(),x=(e.clientX-a.left)/a.width*round.w,y=(e.clientY-a.top)/a.height*round.h;tried.add(idx)
 const ok=Math.hypot(x-round.cx,y-round.cy)<Math.max(33,round.size*.58)
 if(ok)hit.add(idx)
 pin.classList.toggle('hit',ok);Object.assign(pin.style,{left:x+'px',top:y+'px',opacity:1});liftUntil=t+.68
 $('instruction').textContent=ok?'В точку!': 'Ещё одна попытка?';tickSound(ok?'yes':'tap')
}
// Cut back to the original only in a gap between spoken clues.
const glanceAt=[[21.7],[44.8,50.5],[70.3,76.4],[100.4,108.4],[141.9,149.4]]
function frame(s,u){
 const solve=s.len-7,found=u>=solve,learn=u<5,left=learn?5-u:solve-u
 const seeOriginal=forceOriginal>t||(!found&&u>5&&left>2&&!hit.has(idx)&&(forceOriginal===0||t>=forceOriginal+2.5)&&glanceAt[idx].some(p=>t>=p&&t<p+.88))
 change(found?'answer':learn?'learn':seeOriginal?'before':'seek')
 addition.style.display=found||!learn&&!seeOriginal?'block':'none'
 if(liftUntil<t){pin.style.opacity=0;$('instruction').textContent=hit.has(idx)?'В точку!':seeOriginal?'Сравните снимки':'Можно указать на экране'}
 if(!found){
  const n=Math.ceil(left);if(n!==lastClock){timer.querySelector('span').textContent=String(n).padStart(2,'0');if(n>0&&n<=3&&!learn)tickSound('tap');lastClock=n}
  $('arc').style.strokeDashoffset=534.1*(1-clamp(left/(learn?5:solve-5),0,1));timer.classList.toggle('late',!learn&&left<3.1)
 }
 const v=u-solve
 $('outline').style.opacity=found?1-step(.8,1.42,v):0
 reticle.style.opacity=found?step(.64,1.16,v):0
 if(found)reticle.style.transform='translate(-50%,-50%) scale('+(reduced?1:.29+.71*step(.61,1.36,v)+.046*Math.sin(12*v)*Math.exp(-2*Math.max(0,v-1.2)))+')'
 if(u>=5&&u<5.6&&!signals.has(idx)){tickSound('flip');signals.add(idx)}
 if(reduced)return
 if(u>=4.58&&u<=5.46)LostEffects.draw(u-4.58,'cut',800,450)
 else if(found&&v<=2){
  const a=field.getBoundingClientRect(),b=stage.getBoundingClientRect()
  LostEffects.draw(v,'found',1600*(a.left-b.left+s.x*a.width)/b.width,900*(a.top-b.top+s.y*a.height)/b.height)
 }else LostEffects.draw(2.5,'found',800,450)
}
function finalFrame(){
 if(state!=='final'){
  round=null;idx=5;state='final';stage.classList.remove('play');stage.classList.add('final');$('intro').hidden=false;$('case').hidden=true
  $('headline').dataset.fin='';$('headline').innerHTML='Сколько<br><i>из пяти?</i>'
  $('rules').innerHTML=tried.size?'На экране угадано '+hit.size+' из 5.<br>А сколько заметили за столом?':'Покажите на пальцах,<br>сколько деталей вы нашли.'
  $('openprogress').style.display='none';$('lobby').hidden=true
 }
 if(t>169&&$('headline').dataset.fin!=='yes'){$('headline').dataset.fin='yes';$('headline').innerHTML='Дело<br><i>раскрыто!</i>';$('rules').innerHTML='Пять находок — вы начальник отдела.<br>Остальные — заместители!'}
 if(t<169)$('headline').dataset.fin=''
 if(!reduced)LostEffects.draw(t-164,'end',800,450)
}
function tick(now){
 timerLoop=requestAnimationFrame(tick)
 const dt=clamp((now-lastTime)/1000,.001,.1);lastTime=now
 if(paused||done)return
 if(!active){if(!reduced)LostEffects.draw(now*.001,'open',800,450);return}
 t=Math.max(0,(now-zero)/1000);hear(t,dt)
 if(t<14){
  if(round||idx!==-1){idx=-1;round=null;showIntro()}
  $('openprogress').firstChild.style.transform='scaleX('+t/14+')'
  if(!reduced)LostEffects.draw(t,'open',800,450)
 }else if(t<164){
  const i=story.list.findIndex(s=>t>=s.at&&t<s.at+s.len),s=story.list[i]
  if(i!==idx||!round)setup(s,i)
  frame(s,t-s.at)
 }else finalFrame()
 if(t>=180){
  music.pause();sample.pause();done=true;releaseLock();$('freeze').hidden=true;stage.classList.remove('still')
  $('start').textContent='Сыграть ещё раз';$('lobby').hidden=false;$('subs').hidden=true
 }
}
let timerLoop
stage.style.setProperty('--scene','url('+story.cover+')');$('cover').style.backgroundImage='var(--scene)'
for(const s of story.list){const img=new Image();img.src=s.src;s.ready=img}
const atlas=new Image();atlas.src=story.fx
LostEffects.mount($('fx'))
for(const [id,handler] of Object.entries({start,freeze:pause,compare,expand:full,captionToggle}))$(id).addEventListener('click',e=>{e.currentTarget.blur();handler()})
field.addEventListener('pointerdown',locate)
stage.addEventListener('pointermove',()=>{stage.classList.remove('still');stage.classList.add('moving');clearTimeout(mouse);mouse=setTimeout(()=>{stage.classList.remove('moving');if(active&&!paused&&!done)stage.classList.add('still')},1900)})
function volume(amount){if(amount){vol=clamp(vol+amount,.12,1);quiet=false}else quiet=!quiet;sample.volume=vol;sample.muted=music.muted=quiet;status(quiet?'Без звука':'Громкость '+Math.round(vol*100)+'%')}
addEventListener('keydown',e=>{
 if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.target.tagName==='BUTTON'&&(e.key==='Enter'||e.code==='Space'))return
 const fn=({Space:pause,KeyF:full,KeyM:()=>volume(0),Minus:()=>volume(-.1),Equal:()=>volume(.1),KeyK:captionToggle,KeyH:compare,ArrowRight:()=>stepTo(1),ArrowLeft:()=>stepTo(-1),Home:home,KeyR:()=>seek(round?.at||0),Enter:()=>stepTo(1)})[e.code]
 if(fn){e.preventDefault();fn()}
})
showIntro();timerLoop=requestAnimationFrame(tick)
