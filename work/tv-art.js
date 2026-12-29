const $=s=>document.querySelector(s),stage=$('#stage'), reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const names=['Мандарины','Оливье'],officeTypes=['messages','phone','note']
const img=(id,cls='')=>'<img draggable="false" alt="" class="'+cls+'" src="'+media[id]+'">'
const d=(cls,txt='')=>'<div class="'+cls+'">'+txt+'</div>'
const title=x=>'<h1>'+x+'</h1>',tag=x=>d('tag',x)
const photo=(id,cls='')=>'<figure class="'+cls+'" data-id="'+id+'">'+img(id)+'</figure>'
const paperFrame=(n,name,body)=>d('paperhead','<b>ЗЕРДЕ</b><span>Декабрь 2026 г.</span>')+d('paperbody',body)+d('paperfoot','<span>'+name+'</span><span>'+n+' из 184</span>')
function render(s,i){
 const el=document.createElement('section')
 el.className=[s.type,s.mode||'',s.images?.length?'has':'',s.k?'k'+s.k:''].join(' ');el.setAttribute('aria-hidden','true');el.dataset.idx=i;el.style.setProperty('--fs',(s.size||5)+'cqw')
 if(s.mode==='gift'){s.bg=s.images[0]==='P22'?'prize-L50':'prize-Z40';el.classList.add('lit')}
 if(s.bg!==undefined){
 const back=document.createElement('div');back.className='back';back.style.backgroundImage='url("'+media[s.bg==='keysquiz'?'quiz':s.bg]+'")';el.append(back)
 if(s.bg==='keysquiz'){const alt=back.cloneNode();alt.classList.add('secret');alt.style.backgroundImage='url("'+media.keysquiz+'")';el.append(alt)}
 }
 let m=''
 switch(s.type){
 case 'paper':
 if(s.k===1)m=paperFrame(1,'Пункт 1. Утверждение повестки',d('pmain','<b>Годовой отчёт</b><span>Итоги работы учебного центра за 2026 год</span><small>Докладчик — Диас</small>'))
 if(s.k===2)m=paperFrame(2,'Пункт 2. Методология',title('Методология подготовки отчёта')+d('sheet','<b>Отчётный период</b><b>Источник сведений</b><span>Январь — сентябрь</span><span>Со слов очевидцев</span><span>Октябрь — декабрь</span><span>Личное присутствие</span>'))
 if(s.k===3)m=paperFrame(3,'Пункт 3. Адаптация новых сотрудников',d('p-pics',d('flipPage',img('P31')+img('P32'))+d('pcap','Рис. 1. Праздники в коллективе')))
 if(s.k===4)m=paperFrame(3,'Пункт 3. Адаптация новых сотрудников',title('Проект поздравления · черновик')+d('typing','<span></span><b></b>'))
 break
 case 'intro':
 m=d('crt',d('screen',img('studio')+d('broadcast','<div>31 <i>декабря</i></div><small>АСТАНА &nbsp; • &nbsp; 2026</small>')+d('scan')))+d('burn')
 break
 case 'roll':
 m=d('albumline',tag('АРХИВ &nbsp; / &nbsp; ЗЕРДЕ')+title('Давайте<br>только <i>одну</i><br>фотографию'))+d('snapshots',['T1','T2','T5','T4','T3','P30'].map((v,j)=>'<div class="instant" style="--i:'+j+';--rot:'+[-6,5,-4,2,-3,1][j]+'deg">'+img(v)+'</div>').join(''))+d('flash')
 break
 case 'globe':
 m=d('glowshade')+d('branding',tag('НОВОГОДНИЙ ЭФИР')+d('logotype','ZERDE<em>TV</em>')+d('subbrand','Куда ни переключишь,<br><i>везде наши</i>'))+d('globe3d')
 break
 case 'studio':
 m=d('air','<em></em> В ЭФИРЕ')+d('headline',[
 tag('АСТАНА &nbsp; / &nbsp; 31 ДЕКАБРЯ')+title('Вечерние<br><i>новости</i>')+'<p>Время местное. '+(variant==='air'?'Ведущая тоже.':variant==='cat'?'Ведущий с усами.':'Ведущий тоже.')+'</p>',
 tag('СЕРТИФИКАТЫ ЗА ГОД')+d('sumA',title('1 652')+'<p>Госучреждения</p>'+title('+ 358')+'<p>«Профессиональный бухгалтер РК»</p>')+d('sumB',title('<i>2 010</i>')+'<p>сертификатов за 2026 год</p>'),
 tag('КОМПЬЮТЕРНЫЙ КЛАСС')+title('<i>20</i> ноутбуков')+d('devices',Array.from({length:20},(_,z)=>'<span style="--i:'+z+'"></span>').join(''))+'<p>В центре открылись новые языковые курсы.</p>',
 tag('ВОПРОС В СТУДИЮ')+title('Назовите <i>три</i><br>наших проекта')+'<p>Какие вспомните первыми?</p>'
 ][s.k])+d('ticker','<b>ЗЕРДЕ &nbsp; TV</b><span>Астана &nbsp; • &nbsp; Алматы &nbsp; • &nbsp; Итоги года &nbsp; • &nbsp; Сегодня в эфире ваши фотографии и новогодние сюрпризы &nbsp; • &nbsp; В студии Диас</span>')
 break
 case 'license':
 m=d('licensecard',tag('УЧЕБНЫЙ ЦЕНТР &nbsp; • &nbsp; 2026')+d('licenseleft',img('P32'))+d('licensetext','<small>Нам исполнилось</small>'+title('<i>16</i> лет')+'<p>Зерде</p><hr><small>Особые приметы</small><p>Все в одном кадре</p>')+d('stamp','ВЫДАНО'))
 break
 case 'metrics':
 m=d('air','<em></em> ОБУЧЕНИЕ')+d('headline',[['4 000','«Казахтелеком»','сотрудников прошли обучение'],['1 000','LRT в Астане','сотрудников проекта LRT'],['1 200','«Казатомпром»','сотрудников изучали ИИ в пяти городах Казахстана']].map(([n,name,t],j)=>d('stat v'+j,tag(name)+'<small>более</small>'+title('<i>'+n+'</i>')+'<p>'+t+'</p>')).join(''))+d('ticker','<b>ЗЕРДЕ &nbsp; TV</b><span>Новости учебного центра &nbsp; • &nbsp; В следующем выпуске — прямое включение из Алматы &nbsp; • &nbsp; Оставайтесь с нами</span>')
 break
 case 'almaty':
 m=d('shade')+d('copy',tag('ПРЯМОЕ ВКЛЮЧЕНИЕ')+title('Алматы,<br><i>с новосельем!</i>')+'<p>У «Зерде» теперь свой офис в Алматы.</p>')+d('almshots','<video muted playsinline preload="metadata" src="'+media.clip+'"></video>'+img('P11')+img('P10')+img('P12'))
 break
 case 'phone':case 'messages':case 'note': m=d('officeplayer');break
 case 'menu':
 m=d('receipt',tag('КОРПОРАТИВНАЯ КУХНЯ')+title('Сроки хранения')+[['Пирог','4 секунды'],['Конфеты','До первого «Я просто за водой»'],['Последний кусок','Пока все вежливые'],['Контейнер без имени','До следующего финансового года']].map(([a,b],z)=>'<div class="row"><b>'+a+'</b><span style="--i:'+z+'">'+b+'</span></div>').join(''))
 break
 case 'box':m=d('copy',tag('МУЗЕЙ «ЗЕРДЕ» &nbsp; / &nbsp; № 01')+title('Коллеги, чей<br><i>контейнер?</i>'))+d('labels',['Мой!','Крышка моя','А пакет<br>не трогайте!'].map((v,z)=>'<div style="--i:'+z+'">'+v+'</div>').join(''));break
 case 'teams':case 'score':
 m=d('shade')+d('teamtitle','Играем за столами')+d('centered centervs','VS')+d('club left','Мандарины')+d('club right','Оливье')+tag('Один верный ответ — один балл');break
 case 'spot':m=nightCompare(el,s);break
 case 'forkgame':m=d('decision');break
 case 'pulse':m=d('pulse-host');break
 case 'travel': m=d('voyage');break
 case 'shuffle':m=title('Где <i>мандарин?</i>')+d('upper strips','РАУНД &nbsp; 0'+s.k+' / 03')+d('giftboxes')+d('shufstate','Запомните коробку');break
 case 'race':m=d('reaction');break
 case 'mask':{
 const [y,z]=[[21,1.97],[31,1.46],[28,1.7],[12,2.66]][s.k-1];el.style.cssText='--px:49%;--py:'+y+'%;--scale:'+z;
 m=d('ask',d('upper','Маска 0'+s.k+' / 04')+title('Кто под<br><i>бородой?</i>')+'<p>'+s.hint+'</p>')+d('maskbox',img(s.id))+d('identity',img(s.src))+d('answer',title('<i>'+s.nm+'</i>')+'<p>'+s.answer+'</p>')+d('ai','ИИ-маска');break}
 case 'quiz':m=d('shade')+d('ask',d('upper','Блиц 0'+s.k+' / 03')+title(s.title)+s.opts.map((a,j)=>'<button tabindex="-1" type="button" class="choice '+(j===s.right?'win':'')+'" data-pick="'+j+'"><em>'+'АБВ'[j]+'</em>'+a+'</button>').join(''))+'<p class="explain">'+s.explain+'</p>';break
 case 'mime':m=d('centered',tag('БЕЗ СЛОВ &nbsp; / &nbsp; 0'+s.k)+['Зал, закройте<br><i>глаза</i>',s.task,'Откройте глаза<br><i>и угадайте</i>',s.answer].map((t,j)=>d('mt v'+j,title(t))).join(''));break
 case 'toastgame':m=d('headline',tag('ПОЖЕЛАНИЕ &nbsp; / &nbsp; 2027')+title('Ваш год<br><i>в трёх словах</i>')+'<p>Как вы опишете его в следующем декабре?</p>'+d('wishexample','«Все мои рядом»'));break
 case 'portrait':m=d('albumline',tag('ФОТОАТЕЛЬЕ')+title('А теперь<br><i>на мой!</i>'))+d('snaps',s.pics.map((k,j)=>d('pt v'+j,img(k)+d('caption','Кадр 0'+(j+1)))).join(''));break
 case 'pose':m=d('shade')+d('copy',tag('ФОТОАТЕЛЬЕ')+title(s.k===2?'Теперь<br><i>все в кадр!</i>':'Повторите<br><i>этот кадр</i>')+d('shutter','10'))+photo(s.k===2?'P28':'P31')+d('cameraflash');break
 case 'thanks':m=d('shade')+d('copy',tag('ДИАС')+title('Спасибо, что<br><i>приняли меня</i>')+'<p>Жайдарлы, Айсулу, Сергей Юрьевич, спасибо за помощь в первые дни.</p>')+photo('P32');break
 case 'hold':m=d('centered',tag('Зерде   /   2026')+title('И первое место<br><i>занимает…</i>'));break
 case 'duel':m=d('duel');break
 case 'car':m=d('carshow');break
 case 'album':m=d('mosaic');break
 case 'ending':
 m=paperFrame(184,'Заключение',title('Итоги года')+d('table184','<span>Выдано сертификатов</span><b>2 010</b><span>Приобретено ноутбуков</span><b>20</b><span>Новогоднее настроение</span><b>Не обнаружено</b>'))+d('growpic',img('P29'))
 break
 case 'lastnote':m=d('lastscreen',d('screen',d('lasttext','<small>Спросить у коллег</small><div class="writing"></div>')+d('reply','<small>БАХ АҒА</small>ДИАС.')+d('erased','Заметка удалена')+d('scan')));break
 case 'outro':m=d('outdark')+d('postscript',tag('ЗЕРДЕ &nbsp; / &nbsp; 2027')+title('Жаңа жыл<br><i>құтты болсын!</i>')+'<p>С Новым годом, «Зерде»!</p>')+d('lastPair',photo('P29')+photo('P11'))+d('lastLine','В главных ролях &nbsp; • &nbsp; Астана и Алматы');break
 default:
 m=d('shade')+d('copy',tag(s.tag)+title(s.title)+(s.txt?'<p>'+s.txt+'</p>':'')+(s.extra?d('for',s.extra+', поздравляем!'):''))+(s.images||[]).map(id=>photo(id)).join('')
 if(s.mode==='painting')m+=d('ai','ИИ-открытка')
 if(s.mode==='winner')m+=d('rankbig',s.tag.startsWith('Т')?'03':s.tag.startsWith('В')?'02':'01')
 }
 if(s.t)m+='<div class="clock" hidden></div><div class="track" hidden></div>'
 el.insertAdjacentHTML('beforeend',m)
 stage.append(el)
 ZPilot.mount(el,s)
 if(s.type==="spot")guideLens(el)
 if(s.type==="outro")el.insertAdjacentHTML("beforeend",zMascot("catcall")+(variant==='cat'?d('jobstamp','ПРИНЯТ В КОМАНДУ'):''))
 const scroll=el.querySelector('.ticker span')
 if(scroll&&variant!=='host')scroll.textContent=scroll.textContent.replace('В студии Диас',variant==='cat'?'В студии Мандарин':'С вами Зерде ТВ')
 if(scroll){scroll.textContent+='   •   ';scroll.dataset.repeat=scroll.textContent}
 if(s.type==='travel')ZTravel.mount(el.querySelector('.voyage'),s.k)
 if(officeTypes.includes(s.type))ZOffice.mount(el.querySelector('.officeplayer'),s.type)
 return el
}
const pages=slides.map(render)
const report=$('.burn'),duel=$('.duel'),auto=$('.carshow')
Burn.mount(report);Duel.mount(duel,media.dinara,media.dana,'КТЖ','Казатомпром');CarShow.mount(auto,media.car,media.stage,media.P15)
stage.insertAdjacentHTML('beforeend','<canvas id="showfx" width="1600" height="900"></canvas><div id="brand">'+img('tree')+'</div><div id="tune"></div><div id="showtoast" role="status"></div>')

