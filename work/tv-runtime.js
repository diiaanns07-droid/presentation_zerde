let now=0,phase=0,started=false,paused=false,autoRun=true,withBonus=false,muted=false,host=null,live=false,
 markTime=0,wallStart=0,timeLeft=0,seq=0,jobs=[],cursor,tickFx,toId,autoDone=false,globeStarted=false,
 qStart=0,qHalt=0,qClock=false,qFlashed=false,pauseAudios=[],shuff='idle',winner=0,picked=0,raceState='',scoreLog=[],clockTxt='',pendingSeek=null,ballot=null,pausedMotion=[]
const info=()=>slides[now],type=()=>info().type,elNow=()=>pages[now],elq=s=>elNow().querySelector(s)
const findIn=(s,sel)=>s.querySelector(sel),minsec=t=>{t=Math.max(0,Math.floor(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
const pos=()=>Math.max(0,(TVClock.now()-markTime)/1000),planned=()=>withBonus?info().full:info().sec
const toast=$('#showtoast'),brand=$('#brand'),tune=$('#tune')
function say(line){toast.textContent=line;toast.classList.add('live');clearTimeout(toId);toId=setTimeout(()=>toast.classList.remove('live'),1500)}
function enqueue(fn,seconds){const local=seq;jobs.push(TVClock.delay(()=>{if(seq===local)fn()},seconds*1000))}
function timed(fn,seconds){enqueue(fn,Math.max(0,seconds-pos()))}
let audioCtx,buffer,players={},fades=new Map(),stageVol=.94
function audioStart(){
 try{if(!audioCtx){audioCtx=new AudioContext();buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*1.5,audioCtx.sampleRate);const b=buffer.getChannelData(0);for(let i=0;i<b.length;i++)b[i]=2*Math.random()-1}NightSound.setup();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})}catch{}
}
window.Foley=function(kind){
 if(muted||!audioCtx||paused)return
 if(kind==='ding'){play('ding',.21,false);return}
 let c=audioCtx,n=c.currentTime
 function source(delay=0,dur=.06,hz=1000,gain=.07,tone=0){
 const a=tone?c.createOscillator():c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter()
 if(tone){a.type='sine';a.frequency.value=hz}else a.buffer=buffer
 f.type='bandpass';f.frequency.value=hz;f.Q.value=tone?.4:.8
 g.gain.setValueAtTime(0,n+delay);g.gain.linearRampToValueAtTime(gain,n+delay+.004);g.gain.exponentialRampToValueAtTime(.00001,n+delay+dur)
 a.connect(f);f.connect(g);g.connect(sfxBus||c.destination);a.start(n+delay);a.stop(n+delay+dur+.025)
 }
 switch(kind){
 case 'tv':source(0,.094,290,.32);source(.074,.29,4050,.08);break
 case 'paper':source(0,.14,3600,.081);source(.11,.27,1200,.074);break
 case 'shutter':source(0,.04,2600,.22);source(.065,.13,640,.48);source(.11,.1,3500,.079);break
 case 'fire':for(let j=0;j<20;j++)source(.05+j/10,.4+Math.random()*.48,130+Math.random()*2250,.027+Math.random()*.053);break
 case 'time':source(0,.18,918,.088,1);break
 case 'tap':source(0,.05,1100,.12);source(.02,.04,4000,.03);break
 default:source(0,.1,600,.12)
 }
}
for(const [k,data] of Object.entries(tracks)){const a=new Audio(data);a.preload='auto';players[k]=a}
function fadeOff(a,ms=490){if(a.paused||fades.has(a))return;const t=TVClock.now(),v=a.volume;function step(){
 let x=Math.min(1,(TVClock.now()-t)/ms);a.volume=v*(1-x)
 if(x===1){a.pause();fades.delete(a)}else fades.set(a,TVClock.frame(step))
}step()}
function allOff(except=''){for(const [k,p] of Object.entries(players))if(k!==except&&k!=='disco')fadeOff(p)}
function play(name,v=.35,solo=true,offset=0){
 if(paused)return
 if(solo)allOff(name)
 const a=players[name];if(!a)return
 TVClock.stop(fades.get(a));fades.delete(a);a.pause();a.currentTime=offset;a.muted=muted;a.volume=Math.min(1,.1+v*1.19);a.play().catch(()=>{})
}
function soundtoggle(){muted=!muted;NightSound.vol(0,false);for(const a of Object.values(players))a.muted=muted;if(!muted)audioStart();if(!host||host.closed)say(muted?'Звук выключен':'Звук включён');sync()}
function pause(b){
 if(!started||b===paused)return
 if(b){pausedMotion=document.getAnimations().filter(a=>a.playState==='running'&&!(a instanceof CSSAnimation));for(const a of pausedMotion)a.pause()}else{for(const a of pausedMotion)if(a.playState==='paused')a.play();pausedMotion=[]}
 paused=b;TVClock.freeze(b);document.body.classList.toggle('freeze',b)
 if(paused){pauseAudios=[...Object.values(players),...document.querySelectorAll('video')].filter(p=>!p.paused);for(const a of pauseAudios)a.pause();audioCtx?.suspend().catch(()=>{})}
 else{for(const a of pauseAudios)a.play().catch(()=>{});pauseAudios=[];audioStart()}
 sync()
}
const cnv=$('#showfx'),ctx=cnv.getContext('2d'),particles=[],snow=Array.from({length:124},()=>[Math.random(),Math.random(),Math.random(),Math.random()*7]);
function burst(amount=90){
 if(reduced)return;
 for(let i=0;i<amount;i++){const side=i%2,angle=.52+Math.random()*.85,v=520+Math.random()*890;
 particles.push({x:side?1600:0,y:815-Math.random()*310,dx:(side?-1:1)*Math.cos(angle)*v,dy:-Math.sin(angle)*v,rot:Math.random()*6,h:5+Math.random()*7,tw:Math.random()*12-6,age:0,col:['#ffd778','#f7e5ae','#da952f','#fff4d8','#b72e27','#ffbd4b'][i%6]})}
 fx()
}
let lastTick=0;
function fx(t=TVClock.now()){
 if(tickFx||reduced)return;
 let snowing=type()==='outro'||info().mode==='last'||info().mode==='winner'||type()==='hold';
 const delta=Math.min(.05,(t-lastTick)/1000);lastTick=t;
 ctx.clearRect(0,0,1600,900);
 if(snowing){const globe=false;if(globe){ctx.save();ctx.beginPath();ctx.arc(1213,273,266,0,Math.PI*2);ctx.clip()}
 for(const [a,b,c,d] of snow){let x=(globe?929:0)+a*(globe?570:1600)+Math.sin(t*.0006+d)*23;let y=(b*(globe?600:950)+t*(.011+.028*c))%(globe?600:950)-30;
 ctx.fillStyle='rgba(255,239,200,'+(.14+.42*c)+')';ctx.beginPath();ctx.arc(x,y,.88+2*c,0,Math.PI*2);ctx.fill()}
 if(globe)ctx.restore()}
 for(let i=particles.length-1;i>=0;i--){
 const p=particles[i];p.age+=delta;p.rot+=delta*p.tw;p.dy+=delta*945;p.dx*=Math.exp(-delta*.58);p.x+=delta*p.dx;p.y+=delta*p.dy;
 if(p.y>945||p.age>4){particles.splice(i,1);continue}
 ctx.save();ctx.fillStyle=p.col;ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.globalAlpha=Math.min(1,.27+Math.abs(Math.cos(p.age*5)));ctx.fillRect(0,0,p.h*Math.sin(p.rot*1.4),p.h*1.65);ctx.restore()
 }
 const active=cinematography(t)
 if(snowing||particles.length||active)tickFx=TVClock.frame(t=>{tickFx=0;fx(t)})
}

function points(){return [0,1].map(n=>scoreLog.filter(x=>x.n===n).length)}
function totals(){
 const [a,b]=points(),sc=$('section.score'),t=type()==='score'?pos():0
 const j=t<7?0:t<12?1:t<16?2:3,spoken=['Сколько у «Мандаринов»?','А у «Оливье»?','За кого болел судья?','Аплодисменты обеим командам!']
 const result=!!(a+b)&&j>=2
 sc.querySelector('.teamtitle').textContent=!result?spoken[j]:a===b?'Ничья!':'Побеждает команда «'+names[+(b>a)]+'»!'
 sc.querySelector('.centervs').textContent=a+b?(a+' : '+b):'?'
 sc.querySelector('.tag').textContent=result?'Аплодисменты обеим командам':['Капитаны, назовите счёт','Капитаны, назовите счёт','Мандарины или оливье?','Новый год без них никуда'][j]
}
function point(n,quiet=false){
 if(!started)return
 if(n===-1){if(!scoreLog.length)return;scoreLog.pop()}
 else {recentScores=[];scoreLog.push({n,now});if(!quiet){play('ding',.25,false);burst(25)}}
 totals();if(type()==='score')ZDuet.refresh();sync();if(!quiet&&type()!=='score'){const [a,b]=points();say('Мандарины   '+a+'   /   '+b+'   Оливье')}
}
function clockStop(){qClock=false;qHalt=0;elNow().querySelectorAll('.clock,.track').forEach(e=>e.hidden=true)}
function clockStart(){
 if(paused)return
 if(!info().t||complete()||type()==='mime'&&phase!==2)return
 qStart=autoRun?markTime:TVClock.now();qHalt=0;qClock=true;qFlashed=false;clockTxt=''
 const clock=elq('.clock'),track=elq('.track');clock.hidden=track.hidden=false;clock.classList.remove('done')
 if(type()!=='travel')play('round',.16,true,type()==='quiz'?8:0)
 clockTick();sync()
}
function clockTick(){
 if(!qClock||qHalt)return
 const t=info().t,rem=Math.max(0,t-(TVClock.now()-qStart)/1000)
 const clock=elq('.clock'),track=elq('.track')
 if(!clock)return
 const txt=rem?String(Math.ceil(rem)).padStart(2,'0'):'Время!'
 if(txt!==clockTxt){
 clockTxt=txt;clock.textContent=txt
 if(rem&&rem<3)Foley('time')
 if(!rem){qFlashed=true;clock.classList.add('done');qClock=false;Foley('tap');sync()}
 }
 track.style.transform='scaleX('+rem/t+')'
 if(type()==='spot'&&!elNow().classList.contains('helping')&&rem<t*.32)hint(true)
}
function pauseTime(){
 if(!info().t||complete())return
 if(autoRun){pause(!paused);return}
 if(!qClock){clockStart();return}
 if(!qHalt){qHalt=TVClock.now();players.round.pause()}
 else{qStart+=TVClock.now()-qHalt;qHalt=0;if(type()!=='travel')players.round.play().catch(()=>{})}
 sync()
}
function complete(){return type()==='shuffle'?shuff==='done':type()==='race'?raceState==='done':type()==='car'?phase>=2:!!info().steps&&phase>=info().steps.length}
function hint(force=false){if(type()==='spot'&&!phase){elNow().classList.toggle('helping',force||!elNow().classList.contains('helping'));Foley('tap');sync()}}
function answer(){clockStop();play('ding',.31);burst(51);sync()}
function setText(target,words,t,duration,erase=false){
 if(!target)return
 for(let i=0;i<=words.length;i++)timed(()=>{target.textContent=words.slice(0,erase?words.length-i:i);if(!erase&&i>0&&i%4===0)Foley('tap')},t+i*duration/words.length)
}
function chooseBox(n){
 if(type()!=='shuffle'||paused||shuff!=='choose')return
 if(!autoRun)return ZShuffle.pick(n)
 ballot=n
 elNow().querySelectorAll('.z-spot').forEach((v,i)=>v.classList.toggle('vote',i+1===n))
 elq('.shufstate').textContent='Выбрали коробку № '+n
 Foley('tap')
}
function shuffleChange(state,correct,n){
 if(type()!=='shuffle')return
 shuff=state;winner=correct;picked=n
 if(state!=='choose')elNow().querySelectorAll('.z-spot').forEach(x=>x.classList.remove('vote'))
 const el=elq('.shufstate')
 el.textContent=({ready:'Запомните коробку',moving:'Следите за мандарином',choose:'Покажите номер пальцами',revealing:'Открываем…',done:(n&&n===correct?'Угадали! ':'')+'Мандарин под коробкой № '+correct})[state]
 elNow().classList.toggle('known',state==='done')
 if(state==='moving')play('round',.2)
 if(state==='choose')Foley('tap')
 if(state==='done'){play(n&&n!==correct?'ding':'sparkle',.3);burst(66)}
 sync()
}
function raceChange(state,n){
 if(type()!=='race')return
 raceState=state
 if(state==='round'||state==='done')play('ding',.31)
 if(state==='lit')Foley('time')
 if(state==='done'){if(n>=0)point(n,true);burst(130);play('win',.37)}
 sync()
}
function setSteps(p,sel){
 let el=elNow(),s=info();phase=p
 el.querySelectorAll('.vote').forEach(v=>v.classList.remove('vote'))
 if(sel===undefined&&p&&ballot!==null)sel=ballot;el.dataset.phase=p
 el.classList.toggle('known',complete());el.classList.toggle('hinted',p>0)
 if(s.type==='travel')ZTravel.step(elq('.voyage'),p)
 if(officeTypes.includes(s.type))ZOffice.step(elq('.officeplayer'),p,sel||0)
 if(s.type==='intro'){
 if(p===0)Burn.reset(report)
 else{brand.classList.add('up');Foley('fire');play('aurora',.56);Burn.play(report);enqueue(()=>Foley('tv'),1.7)}
 }
 if(s.type==='quiz')el.querySelectorAll('.choice').forEach((b,i)=>b.classList.toggle('lose',!!p&&sel===i&&i!==s.right))
 if(s.type==='pose'&&p){
 ZBooth.expose()
 for(let j=0;j<=10;j++)enqueue(()=>{const t=elq('.shutter');t.textContent=j===10?'Снято!':String(10-j);t.animate([{opacity:0,scale:1.3},{opacity:1,scale:1}],{duration:335,easing:'ease-out'});if(j<10){Foley('time')}else{Foley('shutter');elq('.cameraflash').animate([{opacity:.93},{opacity:0}],{duration:690});burst(79)}},j)
 }
 if(s.type==='ending'&&p){Foley('shutter');play('aurora',.28,true,10)}
 if(s.type==='mime'&&p===2)clockStart()
 if(s.type==='portrait'&&p)Foley('shutter')
 if(p&&s.t&&complete())answer()
 else if(!p&&s.t&&s.type!=='mime')clockStart()
 else if(p&&!['pose','intro','ending','portrait'].includes(s.type))Foley('paper')
 sync()
}
function haltScene(){
 NightSound.leave();window.ZStreamers?.stop()
 if(type()==='car')ZThunder.stop()
 if(type()==='forkgame')ZFork.stop()
 if(type()==='pulse')ZPulse.stop()
 if(type()==='teams'||type()==='score')ZDuet.stop()
 if(type()==='mask')ZTheatre.stop()
 ZShot.stop()
 if(type()==='pose')ZBooth.stop()
 if(type()==='thanks')ZPen.stop()
 if(info()?.mode==='winner')ZHonor.stop()
 for(const id of jobs)TVClock.stop(id)
 jobs=[];clockStop();seq++
 for(const v of elNow().querySelectorAll('video'))v.pause()
 switch(type()){
 case 'globe': ZGlobe.stop();globeStarted=false;break
 case 'duel':Duel.finish(duel);break
 case 'car': if(auto.dataset.carState!=='done')CarShow.reset(auto);break
 case 'album':ZMosaic.stop();break
 case 'race':ZRace.stop();break
 case 'shuffle':ZShuffle.stop();break
 case 'intro':if(report.dataset.burn==='live')Burn.finish(report);break
 }
 if(officeTypes.includes(type()))ZOffice.stop()
}
function go(i,elapsed=0,silentCut=false){
 if(i<0||i>=slides.length)return
 if(paused)pause(false)
 const old=elNow(),prior=info(),again=now===i
 haltScene()
 if(!again){old.classList.remove('on');old.setAttribute('aria-hidden','true')}
 else{old.classList.remove('on');void old.offsetWidth}
 toast.classList.remove('live')
 now=i;phase=0;ballot=null;shuff='idle';raceState='';winner=picked=0;particles.length=0;autoDone=false
 const s=info(),el=elNow(),t=type()
 markTime=TVClock.now()-Math.max(0,elapsed)*1000
 let hardCut=!again&&prior.block!==s.block&&!silentCut&&s.part>1&&!['duel','car','ending','outro','album','hold'].includes(t)
 if(hardCut){if(!reduced&&['teams','mask','shuffle','travel','score','portrait','pose'].includes(t))window.ZStreamers?.start(stage);tune.classList.remove('fire');void tune.offsetWidth;tune.classList.add('fire');Foley('tv')}
 el.dataset.phase='0'
 el.classList.remove('known','hinted','helping','found')
 el.setAttribute('aria-hidden','false')
 el.classList.add('on')
 document.title=(!started||!now)?'Годовой отчёт · Зерде':'Зерде TV  /  '+(i+1)+' из '+slides.length
 brand.classList.toggle('up',!['paper','intro','duel','car','album','roll','race','lastnote','pulse','forkgame','spot'].includes(t))
 if(t==='intro')timed(()=>{brand.classList.add('up');play('ding',.2,false)},10)
 const continuing=(t==='roll'||t==='globe')&&['roll','intro','globe'].includes(prior.type)||t==='travel'&&prior.type==='travel'||s.block===prior.block&&['Новости','Ключи','В кругу семьи','Наши проекты','Фотоателье'].includes(s.block)
 allOff(continuing?'aurora':'')
 if(s.steps||s.t||officeTypes.includes(t))setSteps(0)
 switch(t){
 case 'paper':if(s.k===4){
 const a=elq('.typing span');a.textContent=''
 setText(a,'Уважаемая…',.7,1.3);setText(a,'Уважаемая…',3,.6,true)
 setText(a,'Уважаемый…',4.1,1.3);setText(a,'Уважаемый…',6.2,.6,true)
 setText(a,'Присоединяюсь ко всему сказанному!',7.3,2.2)
 }break
 case 'roll':for(let q=0;q<6;q++)timed(()=>Foley('shutter'),q*2.6+.06);break
 case 'globe':ZGlobe.start(elq('.globe3d'));globeStarted=true;timed(()=>ZGlobe.pulse(),11);break
 case 'studio':if(!s.k){[.2,.65,1.1].forEach(j=>timed(()=>Foley('time'),j));timed(()=>play('aurora',.14,true,10.18),1.55)}break
 case 'license':timed(()=>Foley('shutter'),5.53);break
 case 'metrics':play('aurora',.12,true,21);break
 case 'almaty':{const v=elq('video');v.currentTime=0;v.muted=true;v.play().catch(()=>{});play('open',.21);break}
 case 'menu':Foley('paper');break
 case 'teams':play('duel',.4);ZDuet.start(el,s,pos);break
 case 'mask':ZTheatre.start(el,s,pos,()=>phase);break
 case 'duel':Duel.reset(duel);Duel.play(duel);play('duel',.5);break
 case 'car':CarShow.reset(auto);ZThunder.start(auto,pos,()=>phase);break
 case 'forkgame':ZFork.start(elq('.decision'),s.k,pos);timed(()=>{Foley('shutter');play('ding',.44,false)},13);if(s.k!==1)timed(()=>Foley('tv'),15.5);break
 case 'pulse':ZPulse.start(elq('.pulse-host'),pos,()=>muted||!audioCtx?null:{ctx:audioCtx,out:sfxBus||audioCtx.destination});break
 case 'race':ZRace.start(elq('.reaction'),raceChange);break
 case 'shuffle':ZShuffle.start(elq('.giftboxes'),s.k,shuffleChange);break
 case 'travel':if(!continuing)play('aurora',.16,true,12);break
 case 'score':totals();play('sparkle',.43);burst(58);ZDuet.start(el,s,pos);break
 case 'pose':ZBooth.start(el,pos);break
 case 'portrait':Foley('shutter');break
 case 'album':play('aurora',.43);ZMosaic.start(elq('.mosaic'));break
 case 'thanks':play('aurora',.21,true,21);ZPen.start(el,pos);break
 case 'lastnote':{const a=elq('.writing');a.textContent='';timed(()=>Foley('tv'),.18);setText(a,'А завтра всё-таки во сколько…',2.1,4);timed(()=>play('ding',.3),10.5);timed(()=>Foley('tap'),17.3);break}
 case 'outro':play('aurora',.46);burst(210);timed(()=>burst(145),13);timed(()=>burst(102),24);timed(()=>fadeOff(players.aurora,2400),28.4);break
 }
 if(s.mode==='winner'){play('win',.47);burst(180);ZHonor.start(el,s.orig,pos)}
 if(s.mode==='gift'||t==='car')ZShot.queue(el,s.orig)
 if(s.mode==='gift'){
 play('sparkle',.42)
 timed(()=>play('aurora',.115,true,s.images[0]==='P22'?14:6),5.8)
 }
 if(s.mode==='winner')timed(()=>play('aurora',.119,true,21.7),11.3)
 if(t==='car')timed(()=>{if(phase===3)play('aurora',.12,true,12)},24.8)
 if(s.mode==='rail')play('open',.21)
 if(s.name==='Награждение')play('duel',.48)
 if(s.name==='Мечтала и купила')play('aurora',.19,true,12)
 if(s.name==='Школа')play('aurora',.16,true,9.8)
 fx();sync();NightSound.enter();window.ZFestival?.enter?.()
}
auto.addEventListener('giftburst',()=>{if(type()==='car'){phase=2;burst(90);sync()}})
auto.addEventListener('giftend',()=>{if(type()==='car'){phase=3;sync()}})
function driveCar(){phase=1;play('car',.58);CarShow.play(auto);sync()}
function start(manual=false){
 if(started)return
 foyer.hidden=true
 if(!now)readyGlobe()
 audioStart();started=true;screenAwake();document.body.classList.add('idle','tvstarted');autoRun=variant!=='host'||!manual;withBonus=!autoRun;markTime=wallStart=TVClock.now()
 if(!now)for(const a of pages[0].getAnimations({subtree:true}))if(a instanceof CSSAnimation)a.currentTime=0
 sync();NightSound.enter();window.ZFestival?.enter?.()
}
function home(){
 if(paused)pause(false)
 started=false;allowSleep();autoRun=true;withBonus=false;scoreLog=[];totals();go(0,0,true);foyer.hidden=document.fullscreenElement!=null;document.body.classList.remove('idle','tvstarted');readyGlobe()
}
function indexStep(delta,byGroup=false){
 let i=now+delta
 while(slides[i]&&(!withBonus&&slides[i].bonus||byGroup&&slides[i].block===info().block))i+=delta
 if(slides[i])return i
 return now
}
function skip(byGroup=false,delta=1){
 if(!started)start()
 const i=indexStep(delta,byGroup)
 if(i!==now)go(i)
 else if(delta>0)burst(120)
}
function manual(){
 if(variant!=='host'){say('Пауза и продолжение — пробел');return}
 if(!started){start(true);return}
 if(paused)pause(false)
 autoRun=false;withBonus=true;sync()
}
function autoToggle(){
 if(!started){start();return}
 if(autoDone){home();return}
 if(autoRun){pause(!paused);return}
 if(paused)pause(false)
 autoRun=true;withBonus=false
 if(info().bonus)skip()
 else go(now,0,true)
 sync()
}
function next(sel){
 if(!started)return start()
 if(paused)pause(false)
 if(type()==='intro'&&report.dataset.burn==='live'){Burn.finish(report);return}
 if(type()==='race'&&raceState!=='done'){ZRace.advance();return}
 if(type()==='shuffle'&&shuff!=='done'){if(sel!=null&&shuff==='choose')ZShuffle.pick(sel+1);else if(shuff==='choose'&&ballot)ZShuffle.pick(ballot);else ZShuffle.advance();return}
 if(type()==='car'){
 if(phase===0){if(autoRun)markTime=TVClock.now()-7000;return driveCar()}
 if(phase<3){if(phase===1)play('sparkle',.39);CarShow.finish(auto);return}
 }
 if(phase<(info().steps?.length||0)){
 const cut=info().steps[phase];markTime=TVClock.now()-1000*cut;if(autoRun&&qClock){qStart=markTime;clockTick()}
 return setSteps(phase+1,sel)
 }
 skip()
}
function prev(){
 if(paused)pause(false)
 if(!started||!now)return home()
 if(phase>0||type()==='shuffle'&&shuff!=='ready'||type()==='race'&&raceState!=='ready'){
 let wanted=phase-1;go(now,0,true)
 if(wanted>0&&info().steps?.length>1){markTime-=info().steps[wanted-1]*1000;setSteps(wanted);if(autoRun&&qClock){qStart=markTime;clockTick()}}
 return
 }
 skip(false,-1)
}
function replay(){if(!started)start();const car=type()==='car';go(now);if(car&&!autoRun)driveCar()}
function jump(i){if(!slides[i])return;if(!started)start();if(slides[i].bonus)manual();go(i)}
function full(){if(!started)foyer.hidden=true;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>say('Для полного экрана нажмите F11'))}
function timeline(){
 if(!started||paused)return
 NightSound.update()
 clockTick()
 if(!autoRun||autoDone)return
 let at=pos(),s=info()
 if(at>=s.len){
 const dest=indexStep(1)
 if(dest===now){autoDone=true;allowSleep();sync();return}
 go(dest,Math.min(1,at-s.len));return
 }
 if(type()==='shuffle'){
 if(at>=5&&shuff==='ready')ZShuffle.advance()
 if(at>=s.len-7&&shuff==='moving')ZShuffle.advance()
 if(at>=s.len-2&&shuff==='revealing')ZShuffle.advance()
 if(at>=s.len-7&&shuff==='choose'){if(ballot)ZShuffle.pick(ballot);else ZShuffle.advance()}
 }else if(type()==='car'){
 if(at>=7&&!phase)driveCar()
 }else if(s.steps&&phase<s.steps.length&&at>=s.steps[phase])setSteps(phase+1)
}
function select(opt){
 if(paused)return
 if(type()==='shuffle'&&shuff==='choose')return chooseBox(opt+1)
 if(!phase&&(type()==='quiz'||type()==='phone'&&opt<2)){
 if(!autoRun)return next(opt)
 ballot=opt
 elNow().querySelectorAll('.choice,[data-doc]').forEach((v,z)=>v.classList.toggle('vote',z===opt))
 Foley('tap')
 }
}
function handlePoint(n){if(!started)return;if(type()==='race'){ZRace.hit(n);return}point(n)}
function keys(e){
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||/SELECT|INPUT|TEXTAREA/.test(e.target?.tagName||''))return
 const map={ArrowRight:()=>next(),ArrowDown:()=>next(),PageDown:()=>next(),Enter:()=>next(),Space:()=>!started?start():autoRun?pause(!paused):next(),ArrowUp:prev,ArrowLeft:prev,PageUp:prev,Backspace:prev,Home:resetSafe,End:()=>jump(slides.length-1),KeyF:full,KeyM:soundtoggle,KeyP:present,KeyZ:()=>point(-1),KeyA:()=>handlePoint(0),KeyL:()=>handlePoint(1),KeyR:replay,KeyT:clockStart,KeyS:pauseTime,KeyQ:()=>select(0),KeyW:()=>select(1),KeyE:()=>select(2),KeyC:()=>burst(160),KeyN:()=>skip(),KeyB:()=>skip(true),KeyU:autoToggle,KeyD:manual,KeyH:()=>hint(),KeyG:()=>{if(type()==='globe')ZGlobe.pulse()}}
 let f=map[e.code]||map[e.key];if(/^[1-9]$/.test(e.key))f=()=>jump(jumps[+e.key-1])
 if(f){e.preventDefault();f()}
}
window.addEventListener('keydown',keys)
window.addEventListener('pagehide',()=>{if(host&&!host.closed)host.close()})
let down=null
stage.addEventListener('pointerdown',e=>{if(e.isPrimary)down=[e.clientX,e.clientY,e.button]})
stage.addEventListener('pointercancel',()=>down=null)
stage.addEventListener('contextmenu',e=>e.preventDefault())
stage.addEventListener('pointerup',e=>{
 if(!down||!e.isPrimary)return
 const [x,y,b]=down;down=null
 if(Math.abs(e.clientX-x)>46)return e.clientX<x?next():prev()
 if(b===2)return prev();if(b||Math.abs(e.clientY-y)>45)return
 if(!started)return start()
 if(paused){pause(false);return}
 const elem=e.target,doc=elem.closest('[data-doc]'),btn=elem.closest('.choice')
 if(doc||btn){const v=(doc||btn);v.blur();if(!phase)select(+(v.dataset.doc??v.dataset.pick));else next();return}
 if(type()==='globe'&&elem.closest('.globe3d')){ZGlobe.pulse();Foley('paper');return}
 if(type()==='shuffle'&&shuff==='choose')return
 if(type()==='spot'&&phase===0&&elem.closest('.scope')){
 const r=elem.closest('.scope').getBoundingClientRect(),u=(e.clientX-r.left)/r.width*100,v=(e.clientY-r.top)/r.height*100
 const [,a,c,,,,rad]=spotDetails[info().k-1]
 if(Math.hypot(u-a,(v-c)*r.height/r.width)<=rad){
 if(!autoRun)return next()
 elNow().classList.add('found');Foley('ding');return
 }
 elem.closest('.frame').animate([{filter:'brightness(1)'},{filter:'brightness(.7)'},{filter:'brightness(1)'}],{duration:230});return
 }
 next()
})
addEventListener('pointermove',()=>{document.body.classList.remove('idle');clearTimeout(cursor);cursor=setTimeout(()=>document.body.classList.add('idle'),1850)})

