
const $=s=>document.querySelector(s),stage=$('#stage');
let now=0,phase=0,spots=[],historyPts=[],muted=false,host=null,waitAt=0,clockId=0,t0=0,notime=false,cursor,tickFx,toId=0,pausedAt=0,clockPaused=false,settle=0;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const simple=['story','intro'],timed=['quiz','spot','mask'];
const names=['Мандарины','Оливье'];
const img=(id,cls='')=>'<img draggable="false" alt="" class="'+cls+'" src="'+media[id]+'">';
function render(s,i){
 const el=document.createElement('section');el.className=[s.type,s.mode||'',s.images?.length?'has':''].join(' ');el.setAttribute('aria-hidden','true');el.dataset.idx=i;
 el.style.setProperty('--fs',(s.size||5)+'cqw');
 const d=(cls,txt)=>'<div class="'+cls+'">'+txt+'</div>';
 let markup='';
 if(s.bg!==undefined){
 const back=document.createElement('div');back.className='back';back.style.backgroundImage='url("'+media[s.bg==='keysquiz'?'quiz':s.bg]+'")';el.append(back);
 if(s.bg==='keysquiz'){const alt=back.cloneNode();alt.classList.add('secret');alt.style.backgroundImage='url("'+media.keysquiz+'")';el.append(alt)}
 }
 if(simple.includes(s.type)){
 markup='<div class="shade"></div>'+d('copy',d('tag',s.tag)+'<h1>'+s.title+'</h1>'+(s.txt?'<p>'+s.txt+'</p>':'')+(s.extra?d('for',s.extra+', поздравляем!'):''))+s.images.map(id=>'<figure data-id="'+id+'">'+img(id)+'</figure>').join('');
 if(s.mode==='painting')markup+=d('ai','ИИ-открытка');
 if(i===0)markup+=d('burn','');
 }else if(s.type==='teams'||s.type==='score'){
 markup=d('shade','')+d('teamtitle','Играем за столами')+d('centered centervs','VS')+d('club left','Мандарины')+d('club right','Оливье')+d('tag','За каждый верный ответ даём один балл');
 }else if(s.type==='spot'){
 markup='<h1>Найдите <i>два отличия</i></h1>'+d('upper findmark','0 / 2')+
 d('pair',[false,true].map(second=>d('compare'+(second?' changed':''),img('group')+(second?img('changed','alter')+img('changed','alter2'):'')+d('hit one','')+d('hit two',''))).join(''))+
 d('paircap','<span class="one">Айым стала выше</span><span class="two">Азамат аға сбрил бороду</span>')+d('ai','ИИ-фото');
 }else if(s.type==='mask'){
 let [y,z]=[[21,1.97],[31,1.46],[28,1.7],[12,2.66]][s.k-1];el.style.cssText='--px:49%;--py:'+y+'%;--scale:'+z;
 markup=d('ask',d('upper','Маска 0'+s.k+' / 04')+'<h1>Кто под<br><i>бородой?</i></h1><p>'+s.hint+'</p>')+d('maskbox',img(s.id))+d('identity',img(s.src))+d('answer','<h1><i>'+s.nm+'</i></h1><p>'+s.answer+'</p>')+d('ai','ИИ-маска');
 }else if(s.type==='quiz'){
 markup=d('shade','')+d('ask',d('upper','Блиц 0'+s.k+' / 03')+'<h1>'+s.title+'</h1>'+s.opts.map((a,j)=>'<button tabindex="-1" type="button" class="choice '+(j===s.right?'win':'')+'" data-pick="'+j+'"><em>'+'АБВ'[j]+'</em>'+a+'</button>').join(''))+'<p class="explain">'+s.explain+'</p>';
 }else if(s.type==='hold'){markup=d('centered',d('tag','Зерде   /   2026')+'<h1>И первое место<br><i>занимает…</i></h1>')}
 else if(s.type==='duel')markup=d('duel','');else if(s.type==='car')markup=d('carshow','');
 if(timed.includes(s.type))markup+=d('clock','20')+d('track','');
 el.insertAdjacentHTML('beforeend',markup);
 stage.append(el);return el;
}
const pages=slides.map(render);
const report=$('.burn'),duel=$('.duel'),auto=$('.carshow');
Burn.mount(report);Duel.mount(duel,media.dinara,media.dana,'КТЖ','Казатомпром');CarShow.mount(auto,media.car,media.stage,media.P15);
stage.insertAdjacentHTML('beforeend','<canvas id="showfx" width="1600" height="900"></canvas><div id="showtoast" role="status"></div>');
const elNow=()=>pages[now],info=()=>slides[now],type=()=>info().type;
const toast=$('#showtoast');
function say(line){toast.textContent=line;toast.classList.add('live');clearTimeout(toId);toId=setTimeout(()=>toast.classList.remove('live'),1800)}
const players={};for(const id of Object.keys(tracks)){players[id]=new Audio(tracks[id]);players[id].preload='auto'}
function stopSound(except){for(const [id,p] of Object.entries(players))if(id!==except&&!p.paused)p.pause()}
function play(id,level=.45,alone=true){if(alone)stopSound();const p=players[id];if(!p)return;p.pause();p.currentTime=0;p.muted=muted;p.volume=level;p.play().catch(()=>{})}
function soundtoggle(){muted=!muted;Object.values(players).forEach(p=>p.muted=muted);say(muted?'Звук выключен':'Звук включён');sync()}
const cnv=$('#showfx'),ctx=cnv.getContext('2d'),particles=[],snow=Array.from({length:124},()=>[Math.random(),Math.random(),Math.random(),Math.random()*7]);
function burst(amount=90){
 if(reduced)return;
 for(let i=0;i<amount;i++){const side=i%2,angle=.52+Math.random()*.85,v=520+Math.random()*890;
 particles.push({x:side?1600:0,y:815-Math.random()*310,dx:(side?-1:1)*Math.cos(angle)*v,dy:-Math.sin(angle)*v,rot:Math.random()*6,h:5+Math.random()*7,tw:Math.random()*12-6,age:0,col:['#ffd778','#f7e5ae','#da952f','#fff4d8','#b72e27','#ffbd4b'][i%6]})}
 fx()
}
let lastTick=0;
function fx(t=performance.now()){
 if(tickFx||reduced)return;
 let snowing=now===0&&phase>0&&report.dataset.burn==='done'||info().mode==='last'||info().mode==='winner'||type()==='hold';
 const delta=Math.min(.05,(t-lastTick)/1000);lastTick=t;
 ctx.clearRect(0,0,1600,900);
 if(snowing){const globe=now===0;if(globe){ctx.save();ctx.beginPath();ctx.arc(1213,273,266,0,Math.PI*2);ctx.clip()}
 for(const [a,b,c,d] of snow){let x=(globe?929:0)+a*(globe?570:1600)+Math.sin(t*.0006+d)*23;let y=(b*(globe?600:950)+t*(.011+.028*c))%(globe?600:950)-30;
 ctx.fillStyle='rgba(255,239,200,'+(.14+.42*c)+')';ctx.beginPath();ctx.arc(x,y,.88+2*c,0,Math.PI*2);ctx.fill()}
 if(globe)ctx.restore()}
 for(let i=particles.length-1;i>=0;i--){
 const p=particles[i];p.age+=delta;p.rot+=delta*p.tw;p.dy+=delta*945;p.dx*=Math.exp(-delta*.58);p.x+=delta*p.dx;p.y+=delta*p.dy;
 if(p.y>945||p.age>4){particles.splice(i,1);continue}
 ctx.save();ctx.fillStyle=p.col;ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.globalAlpha=Math.min(1,.27+Math.abs(Math.cos(p.age*5)));ctx.fillRect(0,0,p.h*Math.sin(p.rot*1.4),p.h*1.65);ctx.restore()
 }
 if(snowing||particles.length)tickFx=requestAnimationFrame(t=>{tickFx=0;fx(t)})
}
function points(){return [0,1].map(n=>historyPts.filter(x=>x===n).length)}
function totals(){
 const [a,b]=points(),sc=$('section.score');
 sc.querySelector('.teamtitle').textContent=!(a+b)?'Спасибо за игру!':a===b?'Ничья!':'Побеждает команда «'+names[+(b>a)]+'»!';
 sc.querySelector('.centervs').textContent=a+b?(a+' : '+b):'&';
 sc.querySelector('.tag').textContent=a+b?'Аплодисменты обеим командам':'Ещё по одной порции?';sync()
}
function point(n){
 if(n===-1){if(!historyPts.length){say('Счёт пока не открыт');return}historyPts.pop()}
 else{historyPts.push(n);play('ding',.34,false);burst(35)}
 totals();const [a,b]=points();say('Мандарины   '+a+'   /   '+b+'   Оливье')
}
function clockStop(hide=true){
 clearInterval(clockId);clockId=0;clockPaused=false;notime=true;
 if(hide)elNow().querySelectorAll('.clock,.track').forEach(e=>e.hidden=true)
}
function clockStart(){
 if(!timed.includes(type())||done())return;
 clockStop(false);notime=false;const clock=elNow().querySelector('.clock'),track=elNow().querySelector('.track');
 clock.classList.remove('done');clock.hidden=track.hidden=false;t0=performance.now();play('round',.22);
 function tick(){
 if(clockPaused)return;let remain=Math.max(0,20000-performance.now()+t0);
 clock.textContent=String(Math.ceil(remain/1000)).padStart(2,'0');track.style.transform='scaleX('+remain/20000+')';
 if(!remain){clockStop(false);clock.textContent='Время!';clock.classList.add('done');play('ding',.45);sync()}
 }
 tick();clockId=setInterval(tick,60);sync()
}
function pauseTime(){
 if(!timed.includes(type())||done())return;
 if(notime)return clockStart();
 if(clockPaused){t0+=performance.now()-pausedAt;clockPaused=false;players.round.play().catch(()=>{})}
 else{clockPaused=true;players.round.pause();pausedAt=performance.now()} sync()
}
function done(){return type()==='spot'?spots.length===2:type()==='mask'?phase===2:phase>0}
function answer(){clockStop();play('ding',.5);burst(58);sync()}
function find(n){
 if(type()!=='spot'||spots.includes(n))return;
 spots.push(n);elNow().classList.add(n?'two':'one');
 elNow().querySelector('.findmark').textContent=spots.length+' / 2';
 if(spots.length===2)answer();else{play('ding',.42,false);sync()}
}
function choose(n){
 if(type()!=='quiz'||phase)return;phase=1;elNow().classList.add('known');
 if(n!=null&&n!==info().right){elNow().querySelectorAll('.choice')[n].classList.add('lose');clockStop();stopSound();sync()}else answer()
}
function maskStep(){if(phase===0){phase=1;elNow().classList.add('hinted');sync()}else{phase=2;elNow().classList.add('known');answer()}}
function go(i,back=false){
 if(i<0||i>=slides.length)return;
 const was=type();clockStop();stopSound();toast.classList.remove('live');clearTimeout(settle);
 let old=elNow();old.classList.remove('on');old.setAttribute('aria-hidden','true');
 if(was==='duel')Duel.finish(duel);
 if(was==='car'&&auto.dataset.carState==='running'&&i!==now)CarShow.reset(auto);
 transitioning=false;
 now=i;phase=0;spots=[];particles.length=0;
 const el=elNow();el.classList.remove('hinted','known','one','two');
 el.querySelectorAll('.lose').forEach(e=>e.classList.remove('lose'));
 if(type()==='intro'){phase=back?1:0;if(phase)Burn.finish(report);else Burn.reset(report)}
 if(type()==='car')CarShow.reset(auto);
 if(type()==='duel')Duel.reset(duel);
 if(type()==='spot')el.querySelector('.findmark').textContent='0 / 2';
 el.classList.add('on');el.setAttribute('aria-hidden','false');document.title='Зерде 2026  •  '+(now+1)+' / '+slides.length;
 if(type()==='duel'){Duel.play(duel);play('duel',.52)}
 if(type()==='teams')play('duel',.44);
 if(type()==='score'){totals();play('sparkle',.48);burst(146)}
 if(timed.includes(type()))clockStart();
 if(info().mode==='winner'){play('win',.48);burst(178)}
 if(info().mode==='gift')play('sparkle',.43);
 if(info().mode==='last'){play('open',.44);burst(195)}
 if(info().name==='Награждение')play('duel',.39);
 fx();sync()
}
let transitioning=false;
report.addEventListener('burnend',()=>{transitioning=false;fx();sync()});
auto.addEventListener('giftburst',()=>{if(type()==='car'){phase=2;burst(195);sync()}});
auto.addEventListener('giftend',()=>{if(type()==='car'){phase=3;sync()}});
function next(){
 if(type()==='intro'&&!phase){phase=1;play('open',.52);transitioning=true;if(reduced)Burn.finish(report);else Burn.play(report);fx();sync();return}
 if(type()==='intro'&&transitioning){Burn.finish(report);transitioning=false;return}
 if(type()==='spot'&&!done())return find(spots.includes(0)?1:0);
 if(type()==='quiz'&&!phase)return choose(null);
 if(type()==='mask'&&phase<2)return maskStep();
 if(type()==='car'){
 if(!phase){phase=1;play('car',.58);CarShow.play(auto);sync();return}
 if(phase<3){if(phase===1)play('sparkle',.52);CarShow.finish(auto);return}
 }
 if(now<slides.length-1)go(now+1);else burst(175)
}
function prev(){
 if(type()==='mask'&&phase>0){phase--;elNow().classList.remove('known');if(!phase)elNow().classList.remove('hinted');if(notime)clockStart();sync();return}
 if(type()==='spot'&&spots.length){elNow().classList.remove(spots.pop()?'two':'one');elNow().querySelector('.findmark').textContent=spots.length+' / 2';if(notime)clockStart();sync();return}
 if((['car','intro','quiz'].includes(type()))&&phase){transitioning=false;go(now);return}
 if(now>0)go(now-1,true)
}
function replay(){const car=type()==='car';go(now);if(car)next()}
function full(){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>say('Для полного экрана нажмите F11'))}

function sync(){
 if(!host||host.closed)return;
 const d=host.document, s=info(), actual=done()&&s.then&&(s.type!=='car'||phase>=2);
 d.getElementById('title').textContent=(now+1)+' / '+slides.length+'     '+s.name;
 d.getElementById('talk').textContent=actual?s.then:s.line;
 d.getElementById('how').textContent=actual?s.after||'→ Дальше':s.action||'→ Следующая сцена';
 d.getElementById('after').textContent=(actual?'':s.then?'После ответа   '+s.then+'     ':'')+(slides[now+1]?'Дальше   '+slides[now+1].name:'Финал');
 d.getElementById('stats').textContent='Мандарины   '+points()[0]+'    /    '+points()[1]+'   Оливье    •    '+(muted?'Без звука':'Звук включён');
 d.getElementById('chap').value=now;
 d.getElementById('timer').textContent=clockPaused?'Продолжить':notime?'20 секунд':'Пауза';
 d.getElementById('timer').disabled=!timed.includes(type())||done()
}
function present(){
 if(host&&!host.closed){host.focus();sync();return}
 host=window.open('','_blank','popup,width=740,height=800,resizable=1,scrollbars=1');
 if(!host){say('Разреши всплывающие окна или открой памятку Диаса');return}
 const d=host.document;
 d.open();d.write('<!doctype html><html lang="ru"><meta charset="utf-8"><title>Диас • Пульт ведущего</title><style>body{background:#101d19;color:#fff4e6;margin:5%;font:18px/1.45 system-ui}button,select{color:#fed997;background:#20332e;padding:10px 13px;border:1px solid #566860;border-radius:5px;font-size:17px;margin:4px 2px;cursor:pointer}select{width:100%;margin:0 0 12px}button:hover{background:#374c44}button:disabled{opacity:.5}#stats,#after{white-space:pre-wrap;color:#cbdbd5;font-size:15px}#title{font-weight:600;font-size:22px;color:#efcb93;margin-top:20px}#talk{font:28px/1.32 Georgia,serif;margin:12px 0}#how{color:#ffdfa2;margin:14px 0}#after{margin-top:20px}#ahead{background:#f0c689;color:#16221f}footer{margin-top:16px;font-size:14px;color:#b4c6bc}</style><body><select id="chap" aria-label="Сцена">'+slides.map((s,i)=>'<option value="'+i+'">'+(i+1)+'    '+s.name+'</option>').join('')+'</select><div id="stats"></div><div id="title"></div><div id="talk"></div><div id="how"></div><button id="prev">← Назад</button><button id="ahead">Дальше →</button><button id="timer">Пауза</button><button id="again">Повтор</button><button id="music">Звук</button><br><button id="a">+ Мандарины</button><button id="l">+ Оливье</button><button id="z">Отменить балл</button><div id="after"></div><footer>Перед показом перетащи это окно на экран ноутбука. Окно с презентацией оставь на проекторе. Клавиши работают в обоих окнах.</footer></body></html>');d.close();
 const ops={prev,ahead:next,timer:pauseTime,again:replay,music:soundtoggle,a:()=>point(0),l:()=>point(1),z:()=>point(-1)};
 for(const [k,fn] of Object.entries(ops))d.getElementById(k).onclick=e=>{fn();e.currentTarget.blur()};
 d.getElementById('chap').onchange=e=>{go(+e.target.value);e.target.blur()};
 host.addEventListener('keydown',keys);sync()
}
function keys(e){
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target?.tagName==='SELECT')return;
 const map={ArrowRight:next,ArrowDown:next,PageDown:next,Space:next,Enter:next,ArrowLeft:prev,ArrowUp:prev,PageUp:prev,Backspace:prev,Home:()=>go(0),End:()=>go(slides.length-1),KeyF:full,KeyM:soundtoggle,KeyP:present,KeyZ:()=>point(-1),KeyA:()=>point(0),KeyL:()=>point(1),KeyR:replay,KeyT:()=>clockStart(),KeyS:pauseTime,KeyQ:()=>choose(0),KeyW:()=>choose(1),KeyE:()=>choose(2),KeyC:()=>burst(140)};
 let f=map[e.code]||map[e.key];
 if(/^[1-9]$/.test(e.key))f=()=>go(jumps[+e.key-1]);
 if(f){e.preventDefault();f()}
}
window.addEventListener('keydown',keys);
window.addEventListener('pagehide',()=>{if(host&&!host.closed)host.close()});
let down=null;
stage.addEventListener('pointerdown',e=>{if(e.isPrimary)down=[e.clientX,e.clientY,e.button]});
stage.addEventListener('pointercancel',()=>down=null);
stage.addEventListener('contextmenu',e=>e.preventDefault());
stage.addEventListener('pointerup',e=>{
 if(!down||!e.isPrimary)return;const [x,y,b]=down;down=null;
 if(Math.abs(e.clientX-x)>38)return e.clientX<x?next():prev();
 if(b===2)return prev();if(b||Math.abs(e.clientY-y)>46)return;
 if(e.target.closest('.choice'))return;
 if(type()==='spot'&&!done()&&e.target.closest('.compare')){
 const r=e.target.closest('.compare').getBoundingClientRect();const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
 if(u>.255&&u<.51&&v>.14&&v<.91)return find(0);
 if(u>.516&&u<.71&&v>.39&&v<.74)return find(1);
 e.target.closest('.compare').animate([{filter:'brightness(1)'},{filter:'brightness(.78)'},{filter:'brightness(1)'}],{duration:250});return;
 }
 next()
});
stage.addEventListener('click',e=>{const btn=e.target.closest('.choice');if(btn){btn.blur();if(!phase)choose(+btn.dataset.pick);else next()}});
addEventListener('pointermove',()=>{stage.style.cursor='default';clearTimeout(cursor);cursor=setTimeout(()=>stage.style.cursor='none',1650)});
go(0);totals();

