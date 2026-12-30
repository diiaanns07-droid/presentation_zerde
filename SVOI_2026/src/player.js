(function(){
var $=function(i){return document.getElementById(i)},stage=$('stage'),FR=[],cur=-1,el=null,busy=0,timers=[],auto=false,lampT=0,ready=false;
SCENES.forEach(function(s,si){s.f.forEach(function(f,i){f.si=si;f.sc=s.id;f.ch=s.ch;f.i=i;if(i===0&&s.m&&!f.m)f.m=s.m;FR.push(f)})});
// музыка, которая должна играть на кадре i (для перехода назад и по номеру)
function musicAt(i){for(;i>=0;i--)if(FR[i].m)return FR[i].m;return 'off'}
function fit(){var k=Math.min(innerWidth/1920,innerHeight/1080);stage.style.transform='translate('+(innerWidth-1920*k)/2+'px,'+(innerHeight-1080*k)/2+'px) scale('+k+')'}
addEventListener('resize',fit);fit();
// ресурсы → blob
var U={};function url(id,src){if(U[id])return U[id];var a=src.split(','),b=atob(a[1]),n=b.length,u=new Uint8Array(n);while(n--)u[n]=b.charCodeAt(n);return U[id]=URL.createObjectURL(new Blob([u],{type:a[0].slice(5).split(';')[0]}))}
function img(id){return url('i'+id,IMG[id].d)}
var pre={};function preload(i){for(var k=i;k<Math.min(FR.length,i+4);k++){var f=FR[k];[f.p].concat(EXTRA[f.h]||[]).forEach(function(p){if(p&&IMG[p]&&!pre[p]){var m=new Image();m.src=img(p);m.decode&&m.decode().catch(function(){});pre[p]=m}})}}
var EXTRA={dance:['P28','P29'],hands:['P21','P16','P14'],ad:['P15']};
function T(ms,fn){var t=setTimeout(fn,ms);timers.push(t);return t}
function clear(){timers.forEach(clearTimeout);timers=[]}
// ---------- звук
var AC=null,mus=null,musId='off',muted=false,vol=.5;
function ac(){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}return AC}
function tone(f,t,d,v,ty){var a=ac();if(!a||muted)return;var o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=ty||'sine';o.frequency.value=f;g.gain.setValueAtTime(0,n);g.gain.linearRampToValueAtTime(v,n+.012);g.gain.exponentialRampToValueAtTime(.0008,n+d);o.connect(g);g.connect(a.destination);o.start(n);o.stop(n+d+.05)}
function noise(t,d,f,q,v){var a=ac();if(!a||muted)return;var n=a.currentTime+t,b=a.createBuffer(1,a.sampleRate*d|0,a.sampleRate),c=b.getChannelData(0),i;for(i=0;i<c.length;i++)c[i]=(Math.random()*2-1)*Math.pow(1-i/c.length,2.2);var s=a.createBufferSource(),l=a.createBiquadFilter(),g=a.createGain();s.buffer=b;l.type='bandpass';l.frequency.value=f;l.Q.value=q;g.gain.value=v;s.connect(l);l.connect(g);g.connect(a.destination);s.start(n)}
function clip(id,v){if(muted)return;try{var a=new Audio(url('s'+id,SND[id]));a.volume=v;a.play().catch(function(){})}catch(e){}}
var FX={
 film:function(){for(var i=0;i<5;i++)noise(i*.1,.05,1500+i*90,1.4,.22);noise(.56,.09,520,1,.5)},
 stamp:function(){noise(0,.16,180,.8,1.6);tone(82,0,.22,.5)},
 pop:function(){tone(620,0,.09,.22);tone(930,.07,.12,.2)},
 ding:function(){tone(1318,0,1.1,.2);tone(1975,.02,.9,.09);tone(2637,.03,.6,.04)},
 tick:function(){noise(0,.04,2600,3,.5);noise(.12,.04,1900,3,.35)},
 jam:function(){for(var i=0;i<9;i++)noise(i*.13,.06,700+(i%2)*300,1.2,.4)},
 whoosh:function(){noise(0,.6,900,.6,.5)},
 bells:function(){[0,.18,.36,.54,.72].forEach(function(t,i){tone(2093+(i%2)*260,t,.3,.07);tone(3136,t,.2,.04)})},
 train:function(){[0,.5].forEach(function(t){[311,370,466].forEach(function(f){tone(f,t,.55,.07,'triangle')})})},
 lamp:function(){noise(0,.05,1100,2,.6);tone(98,.03,.6,.12)},
 fan:function(){[523,659,784,1047].forEach(function(f,i){tone(f,i*.13,i===3?1:.2,.12,'triangle');tone(f/2,i*.13,i===3?1:.2,.08,'sawtooth')})},
 snap:function(){clip('snap',.8)},magic:function(){clip('magic',.55)},rev:function(){clip('rev',.8)},
 beep:function(){tone(880,0,.12,.16)}};
function fade(a,to,ms,end){var v=a.volume,n=20,i=0,t=setInterval(function(){i++;a.volume=Math.max(0,Math.min(1,v+(to-v)*i/n));if(i>=n){clearInterval(t);end&&end()}},ms/n)}
function music(id){if(id===musId)return;musId=id;if(mus){var o=mus;fade(o,0,900,function(){o.pause()});mus=null}if(id==='off')return;try{var a=new Audio(url('s'+id,SND[id]));a.loop=true;a.volume=0;a.muted=muted;mus=a;a.play().then(function(){fade(a,vol,1200)}).catch(function(){musId='off'})}catch(e){}}
// ---------- снег и конфетти
var cv=$('fxc'),cx=cv.getContext('2d'),fl=[],cf=[],snow=false,raf=0,last=0;
for(var q=0;q<70;q++)fl.push([Math.random()*1920,Math.random()*1080,1.5+Math.random()*3.6,22+Math.random()*46,Math.random()*6]);
var clipX=null;
function loop(t){var dt=Math.min(.05,(t-last)/1000||0);last=t;cx.clearRect(0,0,1920,1080);
 if(snow){cx.fillStyle='rgba(255,246,228,.62)';fl.forEach(function(p){p[1]+=p[3]*dt;p[4]+=dt;p[0]+=Math.sin(p[4])*8*dt;if(p[1]>1086){p[1]=-6;p[0]=Math.random()*1920}if(clipX&&(p[0]<clipX[0]||p[0]>clipX[1]))return;cx.beginPath();cx.arc(p[0],p[1],p[2],0,7);cx.fill()})}
 cf=cf.filter(function(p){p.vy+=620*dt;p.vx*=.992;p.x+=p.vx*dt;p.y+=Math.min(p.vy,330)*dt;p.a+=p.w*dt;if(p.y>1110)return false;cx.save();cx.translate(p.x,p.y);cx.rotate(p.a);cx.fillStyle=p.c;cx.fillRect(-p.s/2,-p.s*.3*Math.abs(Math.cos(p.a*1.7)),p.s,p.s*.6*Math.abs(Math.cos(p.a*1.7))+1);cx.restore();return true});
 raf=(snow||cf.length)?requestAnimationFrame(loop):0}
function wake(){if(!raf){last=performance.now();raf=requestAnimationFrame(loop)}}
function confetti(){var C=['#ffd27a','#e2483a','#fff1d6','#2f8f6b','#4f86c6'];for(var i=0;i<150;i++){var L=i%2;cf.push({x:L?80:1840,y:760+Math.random()*120,vx:(L?1:-1)*(160+Math.random()*900),vy:-(420+Math.random()*760),a:Math.random()*6,w:(Math.random()-.5)*12,s:12+Math.random()*14,c:C[i%5]})}wake()}
// ---------- фото
function cam(box,f){var I=IMG[f.p],W=box[0],H=box[1],s,x,y;if(f.w){s=W/f.w[2];x=f.w[0];y=f.w[1]}else{s=Math.max(W/I.w,H/I.h)*((f.c&&f.c[2])||1);x=(f.c?f.c[0]:.5)*I.w-W/s/2;y=(f.c?f.c[1]:.5)*I.h-H/s/2}
 if(s*I.h<H-3)s=H/I.h;x=s*I.w<W-1?(I.w-W/s)/2:Math.max(0,Math.min(I.w-W/s,x));y=Math.max(0,Math.min(I.h-H/s,y));return{s:s,x:x,y:y,t:'scale('+s+') translate('+(-x)+'px,'+(-y)+'px)'}}
function ring(f,s){if(!f.r)return'';return f.r.map(function(r){var a=r[0],b=r[1],R=r[2],k=.5523;return '<path pathLength="1" stroke-width="'+8/s+'" d="M'+(a-R*.3)+','+(b-R*1.08)+' C'+(a-R*1.15)+','+(b-R*.9)+' '+(a-R*1.2)+','+(b+R*.75)+' '+(a-R*.1)+','+(b+R*1.12)+' C'+(a+R*1.1)+','+(b+R*1.2)+' '+(a+R*1.25)+','+(b-R*.5)+' '+(a+R*.35)+','+(b-R*1.05)+' C'+(a+R*.1)+','+(b-R*1.2)+' '+(a-R*.35)+','+(b-R*1.18)+' '+(a-R*.62)+','+(b-R*.86)+'"/>'}).join('')}
function capt(f){return '<span class="in">'+(f.n?'<b>'+f.n+'</b> ':'')+(f.t||'')+'</span>'}
function tag(f){return IMG[f.p]&&IMG[f.p].art?'<div class="tag">Фотомонтаж</div>':''}
function photo(e,f,fresh){var box=f.k?[860,1080]:[1808,890],c=cam(box,f),I=IMG[f.p];
 if(fresh){e.className='fr '+(f.k||'full');e.innerHTML=(f.k?'<div class="bg"></div>':'')+'<div class="pic"><div class="cam" style="width:'+I.w+'px;height:'+I.h+'px;transform:'+c.t+'"><img src="'+img(f.p)+'" width="'+I.w+'" height="'+I.h+'"><svg width="'+I.w+'" height="'+I.h+'">'+ring(f,c.s)+'</svg></div>'+tag(f)+(f.st?'<div class="st">'+f.st+'</div>':'')+'</div>'+(f.k?garland():'')+'<div class="cap">'+capt(f)+'</div>'}
 else{var m=e.querySelector('.cam');m.classList.add('mv');m.style.transform=c.t;m.querySelector('svg').innerHTML=ring(f,c.s);var o=e.querySelector('.st');o&&o.remove();if(f.st)e.querySelector('.pic').insertAdjacentHTML('beforeend','<div class="st">'+f.st+'</div>');e.querySelector('.cap').innerHTML=capt(f)}}
function garland(){var s='<svg class="gar" viewBox="0 0 1808 150"><path d="',c=['#ffd27a','#ff8a5c','#9fd8a4','#ffe9b8'],b='',i,x,y;for(i=0;i<4;i++)s+=(i?' ':'M0,18 ')+'Q'+(i*452+226)+',118 '+(i*452+452)+',18';s+='" fill="none" stroke="#1a3a24" stroke-width="7"/>';for(i=0;i<28;i++){var t=(i%7+.5)/7,k=i/7|0;x=k*452+t*452;y=18+100*2*t*(1-t);b+='<circle cx="'+x+'" cy="'+(y+13)+'" r="22" fill="'+c[i%4]+'" opacity=".22"/><circle cx="'+x+'" cy="'+(y+13)+'" r="9" fill="'+c[i%4]+'"/>'}return s+b+'</svg>'}
function card(e,h){e.className='fr';e.innerHTML='<div class="bg"></div>'+garland()+'<div class="mid">'+h+'</div>'}
// ---------- особые кадры
var H={
rep:function(e,f){ // страницы 1–4 повторяют исходный отчёт точь-в-точь (сетка 1600×900 × 1.2)
 var B='#1d426d',D='#1c344e',G='#444e59',t=function(s,x,y,z,c,b,a){return '<text x="'+x*1.2+'" y="'+y*1.2+'" font-size="'+z*1.2+'" fill="'+(c||D)+'" font-weight="'+(b?700:400)+'"'+(a?' text-anchor="end"':'')+'>'+s+'</text>'},
 r=function(x,y,w,h,c){return '<rect x="'+x*1.2+'" y="'+y*1.2+'" width="'+w*1.2+'" height="'+h*1.2+'" fill="'+c+'"/>'},
 tit=function(s){return t(s,100,257,66,D,1)},
 doc=function(a,b,x){return '<svg width="1920" height="1080" viewBox="0 0 1920 1080" font-family="Arial,Liberation Sans,sans-serif">'+r(0,0,1600,900,'#fff')+r(0,0,1600,21,B)+t('ЗЕРДЕ',100,101,51,B,1)+t('Декабрь 2026 г.',1500,101,29,'#606873',0,1)+r(100,132.5,1400,3.5,B)+r(100,137,1400,5,'#e0e5ec')+r(0,805,1600,95,B)+t(a,100,862,30,'#fff')+t(b,1500,862,30,'#fff',0,1)+x+'</svg>'},
 tab=function(L,h){return L.map(function(q,i){var k=h?i:i+1,y=322+i*98,c=k===0?'#fff':q[2]||D;return r(100,y,1400,95,[B,'#e9eff5','#f5f8fb','#e1e9f3'][k])+t(q[0],129,y+61,k===0?32:38,k===0?'#fff':D,k===3)+t(q[1],1465,y+61,k===0?32:39,c,1,1)}).join('')},
 cov=t('Годовой отчёт',100,431,106,D,1)+t('Итоги работы учебного центра за 2026 год',100,516,47,G)+t('Диас',100,597,32,'#666d78'),
 v={cover:function(){return doc('Пункт 1. Утверждение повестки','1 из 184',cov)},
 list:function(){return doc('Пункт 2. Основные вопросы','2 из 184',tit('Содержание')+['Основные показатели','Результаты по направлениям','Планы на 2027 год'].map(function(s,i){return t(i+1+'.',111,383+107*i,42,B,1)+t(s,196,383+107*i,44,G)}).join(''))},
 table:function(){return doc('Пункт 3. Результаты за год','3 из 184',tit('Выдача сертификатов за 2026 год')+tab([['Направление','Количество'],['Государственные учреждения','1 652'],['«Профессиональный бухгалтер РК»','358'],['Итого','2 010']],1))},
 bars:function(){return doc('Пункт 4. Аналитическая часть','4 из 184',tit('Структура выдачи сертификатов')+[['Государственные учреждения',1652,'1 652','#305b8a'],['«Профессиональный бухгалтер РК»',358,'358','#7399be']].map(function(q,i){var y=317+i*174,w=q[1]*.724;return t(q[0],106,y+37,35,G)+r(106,y+61,w,64,q[3])+t(q[2],132+w,y+107,38,D,1)}).join('')+t('Всего выдано 2 010 сертификатов.',106,721,31,G))},
 method:function(){return doc('Пункт 5. Разное','5 из 184',tit('Методология подготовки отчёта')+tab([['Январь — сентябрь','со слов очевидцев'],['Октябрь — декабрь','личное присутствие']]))},
 inv:function(){return doc('Пункт 6. Материальная база','6 из 184',tit('Инвентаризация')+tab([['Ноутбуки, новые','20'],['Контейнер пищевой','1'],['Крышка от контейнера','не найдена','#b3261e']])+t('Поиски продолжаются.',106,721,31,G))},
 pick:function(){return doc('Пункт 7. Регламент','7 из 184',tit('Выберите вариант доклада')+'<g stroke="'+B+'" stroke-width="5">'+r(100,350,670,280,'#fff')+r(830,350,670,280,'#e1e9f3')+'</g>'+t('Отчёт полный',150,470,56,D,1)+t('184 слайда',150,550,44,G)+t('Отчёт краткий',880,470,56,D,1)+t('183 слайда',880,550,44,G))},
 short:function(){f.q||T(1700,FX.pop);return doc('Краткая версия','1 из 183',cov)+'<div class="toast">Удалён слайд «Спасибо за внимание»</div>'},
 end:function(){return doc('Слайд восстановлен','184 из 184',t('Спасибо за внимание',100,470,106,D,1))}};
 e.className='fr rep';e.innerHTML=v[f.v]()},
sheet:function(e,f,fresh){
 var X=['','<big>СВОИ</big>Новогодний диафильм','Диктора нет.<br>Титры читаем хором','Буквы крупные.<br>Очки можно не искать'];
 if(fresh){e.className='fr';e.innerHTML='<div id="room"></div><div class="wrap"><div class="page"><div class="rep" style="position:absolute;inset:0"></div><div class="shT" style="display:none"></div><div class="fold"></div><div class="warm"></div></div></div><div class="beam"></div><svg class="shs" viewBox="0 0 1920 1080"><defs><filter id="cloth" x="-5%" y="-8%" width="110%" height="118%"><feTurbulence type="fractalNoise" baseFrequency=".0016 .0045" numOctaves="2" seed="7"/><feDisplacementMap class="dm" in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter><radialGradient id="glo"><stop offset="0" stop-color="#fff7de"/><stop offset=".16" stop-color="#ffd98a"/><stop offset=".34" stop-color="#ffb84d" stop-opacity=".42"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient></defs><path class="ln" fill="none" stroke="#1c416d" stroke-width="5"/><g class="bu"></g><g class="pn"></g></svg>';
  var tmp=document.createElement('div');H.rep(tmp,{v:'short',q:1});var tt=tmp.querySelector('.toast');tt&&tt.remove();e.querySelector('.rep').innerHTML=tmp.innerHTML}
 var S=function(k,lit,sag){var mix=function(a,b,k){return a+(b-a)*k},g=function(c){return e.querySelector(c)};
  g('.wrap').style.transform='scale('+mix(1,.74,k)+') translateY('+mix(0,20,k)+'px)';g('.page').style.filter=k?'url(#cloth)':'none';g('.dm').setAttribute('scale',(f.v?42:90)*k);g('.fold').style.opacity=k;g('.warm').style.opacity=.42*k;g('.beam').style.opacity=k;
  var x0=mix(120,40,k),x1=mix(1800,1880,k),y=mix(160,92,k),p=[],fn=function(t){return y+sag*(4*t*(1-t))*(k<1?1:.55+.45*Math.abs(Math.sin(t*Math.PI*3)))},i,b='',c='';
  for(i=0;i<=60;i++)p.push(mix(x0,x1,i/60)+','+fn(i/60));g('.ln').setAttribute('d','M'+p.join(' L'));g('.ln').setAttribute('stroke',k>.5?'#2b1a10':'#1c416d');
  for(i=0;i<lit;i++){var t=(i+.5)/22;b+='<circle cx="'+mix(x0,x1,t)+'" cy="'+(fn(t)+12)+'" r="58" fill="url(#glo)"/>'}g('.bu').innerHTML=b;
  if(k>.6)[.2,.4,.6,.8].forEach(function(t){c+='<rect x="'+(mix(x0,x1,t)-9)+'" y="'+(fn(t)-16)+'" width="18" height="74" rx="5" fill="#c98f4e"/>'});g('.pn').innerHTML=c};
 var tx=e.querySelector('.shT');
 if(f.v===0){if(!fresh||tx.style.display==='flex'){tx.style.display='none'}S(0,0,0);var t0=performance.now(),D=2800;(function step(){var t=(performance.now()-t0)/D;if(t<1){var k=t<.18?0:(t-.18)/.82;k=k*k*(3-2*k);S(k,0,t<.18?t/.18*30:30+60*k-26*k*k);T(40,step)}else{S(1,0,64);for(var i=1;i<=22;i++)(function(i){T(i*85,function(){S(1,i,64)})})(i)}})()}
 else{S(1,22,64);tx.style.display='flex';tx.innerHTML='<div class="in">'+X[f.v]+'</div>'}},
chap:function(e,f){card(e,'<div class="k in">'+f.a+'</div><div class="h in">'+f.b+'</div>')},
stuck:function(e,f){var P=FR[cur>0?cur-1:0];e.className='fr full';e.innerHTML='<div class="pic" style="height:890px"><div id="jam" style="position:absolute;inset:0"></div></div><div class="cap">'+capt(f)+'</div>';
 var a={p:'P03',w:[1050,95,540]},c=cam([1808,890],a),b=function(y){return '<div style="position:absolute;left:0;top:'+y+'px;width:1808px;height:890px;overflow:hidden"><div class="cam" style="transform:'+c.t+'"><img src="'+img('P03')+'"></div></div>'},j=e.querySelector('#jam');j.innerHTML=b(-520)+b(430);var n=0;(function s(){j.style.transform='translateY('+[0,26,-18,34,-8,12][n%6]+'px) rotate('+[0,.25,-.2][n%3]+'deg)';n++;T(n<26?90:900,s)})()},
chat:function(e,f,fresh){var M=['<div class="msg in">В чат <b>«1 класс»</b> добавлены Жанара, Айым и Гульмира</div>','<div class="msg r in">В чат <b>«3 класс»</b> добавлена Жанара. Ещё раз</div>','<div class="msg in"><b>Динара, Жазира и Гульнар</b> покинули чат. Дети поступили в университет</div>'];
 if(fresh)card(e,'<div class="k" style="margin-bottom:24px">Школьные чаты</div><div class="ms"></div>');e.querySelector('.ms').innerHTML=M.slice(0,f.v+1).map(function(m,i){return i<f.v?m.replace(' in"','"'):m}).join('')},
slip:function(e,f){var s='<svg width="1500" height="330" viewBox="0 0 1500 330">',C=['#c8433a','#3d7a63','#e0a53c','#4a6fa3','#a8506e'];for(var i=0;i<5;i++)for(var j=0;j<2;j++){var x=70+i*290+j*112;s+='<g transform="translate('+x+' 20) rotate('+(j?6:-6)+' 45 140)"><rect x="0" y="0" width="92" height="270" rx="46" fill="#e8cfa4"/><path d="M-4 60 Q46 -34 96 60 L96 150 Q46 120 -4 150Z" fill="'+C[i]+'"/><circle cx="46" cy="66" r="19" fill="#fff6e4"/></g>'}card(e,s+'</svg><div class="in" style="margin-top:56px"><b>'+f.n+'</b> '+f.t+'</div>')},
pass:function(e){var P=[['Уния',6],['Гульнар',6],['Айнура',4]];card(e,'<div class="cards">'+P.map(function(p,i){var s='';for(var k=0;k<p[1];k++)s+='<ellipse cx="'+(80+(k%3)*165)+'" cy="'+(70+(k/3|0)*120)+'" rx="66" ry="42" transform="rotate('+[-14,9,-5,12,-9,6][k]+' '+(80+(k%3)*165)+' '+(70+(k/3|0)*120)+')" fill="none" stroke="'+['#a3281f','#24507e','#2f7a57'][(k+i)%3]+'" stroke-width="8" stroke-dasharray="'+(k%2?'16 7':'none')+'"/>';return '<div class="cd in" style="animation-delay:'+i*.25+'s">'+p[0]+'<i>'+p[1]+(p[1]>4?' стран':' страны')+'</i><svg width="490" height="270" viewBox="0 0 490 270">'+s+'</svg></div>'}).join('')+'</div><div class="in">Фотограф отстал на третьей</div>')},
num:function(e){card(e,'<div class="cards">'+[['LRT, Астана','1 000+'],['Казатомпром','1 200+'],['Казахтелеком','4 000+']].map(function(p,i){return '<div class="cd in" style="padding:70px 10px;animation-delay:'+i*.3+'s">'+p[0]+'<i>'+p[1]+'</i>сотрудников</div>'}).join('')+'</div><div class="in">Все у нас учились. Всех помним. <b>Почти</b></div>')},
exam:function(e,f,fresh){card(e,'<div style="margin-bottom:30px"><b>Экзамен.</b> Сколько сертификатов мы выдали?</div>'+['2 001','2 010','2 100'].map(function(x,i){return '<div class="op'+(f.v&&i===1?' y':'')+'">'+(i+1)+'. &nbsp;'+x+'</div>'}).join('')+'<div class="in" style="margin-top:30px;font-size:72px">'+(f.v?'Это был слайд 3':'Ответ показываем на пальцах')+'</div>')},
hands:function(e){e.className='fr full';var L=[['P21',330,1020],['P16',320,1200],['P14',330,980]];e.innerHTML='<div class="trip">'+L.map(function(a){var I=IMG[a[0]],s=595/460*I.w/I.o,k=I.w/I.o;return '<div><div class="cam" style="transform:scale('+(595/(460*k))+') translate('+(-a[1]*k)+'px,'+(-Math.min((a[2]-170)*k,I.h-890*460*k/595))+'px)"><img src="'+img(a[0])+'"></div></div>'}).join('')+'</div><div class="cap"><span class="in"><b>Три пары рук.</b> Все держат интригу</span></div>'},
aw:function(e,f){e.className='fr L aw';var a={p:f.p,k:'L',c:[.5,.36,1.15]},c=cam([860,1080],a),I=IMG[f.p];e.innerHTML='<div class="bg"></div><div class="pic"><div class="cam" style="width:'+I.w+'px;height:'+I.h+'px;transform:'+c.t+'"><img src="'+img(f.p)+'"></div></div>'+garland()+'<div class="cap"><div class="place in">'+f.pl+'</div><div class="nm in" style="animation-delay:.25s">'+f.n+'</div><div class="ps in" style="animation-delay:.5s">'+f.t+'</div>'+(f.z?'<div class="pz in" style="animation-delay:.9s">'+f.z+'</div>':'')+'</div>'},
ad:function(e,f,fresh){var A=[[2.4,90,0,0,0,60,'Пылесосы закончились.<br>Остался главный приз'],[2.4,90,1,0,0,60,'Видит вас даже в темноте'],[4.4,90,1,0,0,80,'Заводится с одного взгляда'],[6.4,90,1,0,0,150,'Расход: ноль литров'],[2.4,90,.75,.3,0,90,'Паркуется…'],[1.3,0,0,1,-231,-250,'…в карман'],[1.3,0,0,1,-231,-250,'Машины не было. Это были камеры']][f.v];
 if(fresh){e.className='fr ad';e.innerHTML='<div class="cm"><div class="ph"><img src="'+img('P15')+'" width="900" height="900"></div></div><div class="gl"></div><div class="gl"></div><div class="tx"></div>'}
 var X=960+A[4],Y=640+A[5],c=e.querySelector('.cm'),p=e.querySelector('.ph'),g=e.querySelectorAll('.gl'),r=38*A[0],a=A[1]*Math.PI/180;c.style.left=X+'px';c.style.top=Y+'px';p.style.transform='rotate('+A[1]+'deg) scale('+A[0]+')';p.style.filter='brightness('+A[3]+')';
 [-1,1].forEach(function(k,i){var D=190*A[0];g[i].style.left=(X-Math.sin(a)*r*k)+'px';g[i].style.top=(Y+Math.cos(a)*r*k)+'px';g[i].style.width=g[i].style.height=D+'px';g[i].style.opacity=A[2]});
 e.querySelector('.tx').innerHTML='<div class="in">'+A[6]+'</div>';if(f.v===5)T(900,confetti)},
dance:function(e,f){e.className='fr full two';var I=IMG.P28,J=IMG.P29,k=I.w/I.o,s=1808/(1360*k);e.innerHTML='<div class="pic"><img src="'+img('P28')+'" style="transform:scale('+s+') translate('+(-200*k)+'px,'+(-330*k)+'px)"><img class="b" src="'+img('P29')+'" style="transform:scale('+s+') translate('+(-(200-88)*k)+'px,'+(-(330-82)*k)+'px) scale('+(.92*I.w/I.o/(J.w/J.o))+')"></div><div class="cap">'+capt(f)+'</div>';var b=e.querySelector('.b'),n=0;b.style.visibility='hidden';T(2600,function s(){b.style.visibility=(n++%2)?'hidden':'visible';T(420,s)})},
call:function(e){card(e,'<div class="in"><b>Кого-то на фото так и нет.</b><br>Исправляем. Все к экрану!</div>')},
timer:function(e){card(e,'<div class="k">Улыбаемся. Того, кто с пультом, тоже зовём</div><div class="big">10</div>');var b=e.querySelector('.big'),n=10;(function t(){T(1000,function(){n--;if(n>0){b.textContent=n;FX.beep();t()}else{FX.snap();e.insertAdjacentHTML('beforeend','<div class="flash"></div>');e.querySelector('.mid').innerHTML='<div class="in" style="font-size:120px"><b>Теперь в кадре все</b></div>'}})})()},
wish:function(e){var f={p:'tree31',c:[.5,.62,1]};photo(e,{p:'frost31',c:[.5,.6,1],n:'Спасибо, что свои.',t:'С Новым годом! Жаңа жыл құтты болсын!'},true)},
lid:function(e){card(e,'<svg width="900" height="420" viewBox="0 0 900 420"><g transform="rotate(-6 450 210)"><rect x="120" y="70" width="660" height="260" rx="60" fill="#d9ecf4" opacity=".92"/><rect x="150" y="98" width="600" height="204" rx="44" fill="none" stroke="#8fb9cb" stroke-width="10"/><rect x="60" y="150" width="70" height="100" rx="22" fill="#7fc2a6"/><rect x="770" y="150" width="70" height="100" rx="22" fill="#7fc2a6"/><path d="M210 150 Q420 110 640 142" stroke="#fff" stroke-width="16" fill="none" stroke-linecap="round" opacity=".8"/></g></svg><div class="in" style="margin-top:20px"><b>P. S.</b> Крышка нашлась</div>')},
disco:function(e){photo(e,{p:'beach31',c:[.5,.62,1],n:'Пункт второй:',t:'танцуют все!'},true);e.querySelector('.pic').style.filter='brightness(.62)';e.insertAdjacentHTML('beforeend','<div class="lights"></div>');(function c(){T(4200,function(){confetti();c()})})()}
};
// ---------- показ
function words(f){return ((f.n||'')+' '+(f.t||'')).trim().split(/\s+/).length}
function go(i,how){
 if(i<0||i>=FR.length)return;var f=FR[i],p=cur>=0?FR[cur]:null,back=how==='back'||how==='jump';clear();
 var same=p&&!back&&el&&(f.h?f.h===p.h&&(f.h==='sheet'||f.h==='chat'||f.h==='ad'):(!p.h&&p.p===f.p&&p.k===f.k)),was=cur;cur=i;
 var report=f.h==='rep'||f.h==='sheet'||f.h==='ad';stage.className=f.h==='rep'?'rp':'';$('hl').style.display=$('hr').style.display=report?'none':'';
 snow=!!(f.k||(f.h&&!report&&f.h!=='hands'&&f.h!=='dance'&&f.h!=='stuck')||f.h==='wish'||f.p==='tree31'||f.p==='frost31');clipX=f.k==='L'||f.h==='aw'?[916,1864]:f.k==='R'?[56,1004]:null;if(snow)wake();
 if(same){f.h?H[f.h](el,f,false):photo(el,f,false)}
 else{var n=document.createElement('div');if(f.h)H[f.h](n,f,true);else photo(n,f,true);
  var film=!back&&p&&!report&&p.h!=='rep'&&p.h!=='sheet'&&p.h!=='ad'&&f.tr!=='cut'&&f.fx!=='spin',o=el;stage.insertBefore(n,$('hl'));el=n;
  if(film){busy=Date.now()+560;n.classList.add('up');o.classList.add('out');['hl','hr'].forEach(function(h){$(h).classList.remove('roll');void $(h).offsetWidth;$(h).classList.add('roll')});FX.film();setTimeout(function(){o.remove();n.classList.remove('up')},640)}
  else if(o){o.remove()}
  if(f.fx==='spin'){var c=n.querySelector('.pic');c.animate([{transform:'rotate(-90deg) scale(.8)'},{transform:'none'}],{duration:800,easing:'cubic-bezier(.4,0,.2,1)'})}}
 music(musicAt(i));if(!back){if(f.s&&FX[f.s])setTimeout(FX[f.s],(p&&f.tr!=='cut'&&!same)?420:0);if(f.fx==='confetti')T(f.tr==='cut'||same?150:650,confetti)}
 $('lamp').className='';clearTimeout(lampT);var d=(f.d||Math.max(4,2.4+words(f)*.45))*1000;lampT=setTimeout(function(){$('lamp').className='on';if(auto)next()},d);
 preload(i+1);hud();try{location.replace('#'+(i+1))}catch(e){}}
var lastT=0,num='',numT=0;
function next(){var t=Date.now();if(t<busy||t-lastT<330)return;lastT=t;if(cur<FR.length-1)go(cur+1)}
function prev(){var t=Date.now();if(t-lastT<150)return;lastT=t;if(cur>0)go(cur-1,'back')}
function hud(){var f=FR[cur],g=FR[cur+1];$('hud').textContent=(cur+1)+' из '+FR.length+' · '+f.ch+(auto?' · авто':'')+(muted?' · без звука':'')+'\nДальше: '+(g?(g.n?g.n.replace(/<br>/g,' ')+' ':'')+(g.t||g.b||g.v||g.h):'конец')}
function scene(d){var s=FR[cur].si+d;if(d<0&&FR[cur].i>0)s=FR[cur].si;for(var i=0;i<FR.length;i++)if(FR[i].si===s){go(i,'jump');return}}
function full(){var d=document;d.fullscreenElement?d.exitFullscreen():d.documentElement.requestFullscreen&&d.documentElement.requestFullscreen()}
addEventListener('keydown',function(e){if(e.ctrlKey||e.altKey||e.metaKey)return;var k=e.key,c=e.code;
 if(e.repeat&&k!=='+'&&k!=='-')return;
 if($('blk').style.display==='block'){$('blk').style.display='none';if(mus)mus.volume=vol;e.preventDefault();return}
 if(/^[0-9]$/.test(k)){num+=k;clearTimeout(numT);numT=setTimeout(function(){num=''},2500);return}
 if(k==='Enter'&&num){var q=+num;num='';e.preventDefault();if(q>=1&&q<=FR.length)go(q-1,'jump');return}
 if(k==='F5'){e.preventDefault();full();return}
 if(c==='KeyB'||k==='.'){$('blk').style.display='block';if(mus)mus.volume=0;return}
 if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter'||k==='ArrowDown'){e.preventDefault();next()}
 else if(k==='ArrowLeft'||k==='PageUp'||k==='ArrowUp'||k==='Backspace'){e.preventDefault();prev()}
 else if(c==='KeyF')full();else if(k==='Home')go(0,'jump');else if(k==='End')go(FR.length-1,'jump');
 else if(c==='BracketRight')scene(1);else if(c==='BracketLeft')scene(-1);
 else if(c==='KeyH'){var h=$('hud');h.style.display=h.style.display==='block'?'none':'block'}
 else if(c==='KeyM'){muted=!muted;if(mus)mus.muted=muted;hud()}
 else if(c==='KeyA'){auto=!auto;hud();if(auto&&$('lamp').className==='on')next()}
 else if(k==='+'||k==='='){vol=Math.min(1,vol+.1);if(mus)mus.volume=vol}else if(k==='-'){vol=Math.max(0,vol-.1);if(mus)mus.volume=vol}});
addEventListener('click',function(e){if(e.button===0)next()});
var hide=0;addEventListener('mousemove',function(){document.body.style.cursor='';clearTimeout(hide);hide=setTimeout(function(){document.body.style.cursor='none'},1500)});
window.SHOW={go:go,next:next,prev:prev,frames:FR,at:function(){return cur}};
var st=parseInt(location.hash.slice(1),10);preload(0);go(st>0&&st<=FR.length?st-1:0,'jump');
})();
