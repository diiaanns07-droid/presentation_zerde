/* A short desk montage. No real messages or device permissions. */
(function(){
'use strict';
let playing=null;
const tpl=new WeakMap(), asHtml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function stop(){
 if(!playing)return;
 const {timers,el}=playing;
 timers.forEach(t=>clearTimeout(t));playing=null;
 el.classList.remove('of-alive','of-later','of-loud','of-back','of-buzz','of-fold','of-agreed','of-typed');
}
function phone(body,clock,cls){
 return '<div class="of-device '+cls+'"><div class="of-spine"></div><div class="of-face"><div class="of-status"><span>'+clock+'</span><div class="of-camera"></div><div class="of-icons"><span class="of-antenna"></span><span class="of-charge"></span></div></div>'+body+'<div class="of-bar"></div></div></div>'
}
const dots='<div class="of-dots"><span></span><span></span><span></span></div>';
function message(a,b,own=false){
 return '<div class="of-row'+(own?' of-own':'')+'"><div class="of-line"><div class="of-name">'+asHtml(a)+'</div><div class="of-text">'+asHtml(b)+'</div></div>'+dots+'</div>'
}
function pill(top,label,desc){
 return '<div class="of-alarmbox"><div class="of-bell"><i></i></div><div class="of-a-top">'+top+'</div><div class="of-a-label">'+label+'</div><div class="of-a-desc">'+desc+'</div></div>'
}
function mount(el,type){
 el.classList.add('zoffice','of-'+type);
 const tag='<div class="of-scene">Сценка</div>';
 let content='';
 if(type==='messages'){
   const photos=['P28','P29'].map((key,i)=>'<div class="of-print of-print'+i+'"><img draggable="false" alt="" src="'+media[key]+'"><span>Кадр '+(i+1)+'</span></div>').join('');
   const chat='<div class="of-titlebar"><div class="of-seal">З</div><div>Общий чат</div></div><div class="of-gallery">'+
      message('','Диас, а можешь меня со второй на первую?')+
      message('','Только ничего не фотошопь, пожалуйста')+
      message('','И скинь обе. Я ещё посмотрю')+'</div><div class="of-reply"><span>Сообщение</span><span></span></div>';
   content=photos+phone(chat,'21:08','of-chats');
 }else if(type==='phone'){
   const top='<div class="of-awake"><div class="of-clock">03:14</div><div class="of-fakechip"></div>'+
       pill('Госзакупки','Поступил акт','На согласование')+'</div>';
   const choices='<div class="of-decide"><button type="button" tabindex="-1" data-doc="0">Отложить на 5 минут</button><button type="button" tabindex="-1" data-doc="1">Согласовать</button></div>';
   content=phone(top+choices,'','of-night')+'<div class="of-copy"><div class="of-ask">Даже<br>во сне?</div><div class="of-call">Что нажмём?</div></div><div class="of-clue">'+message('Дед Мороз','Жду оригинал.')+'</div>';
 }else if(type==='note'){
   const note='<div class="of-notehead"><div class="of-lock"></div>Личные заметки</div><div class="of-page"><div class="of-draft">Спросить<br>у коллег</div><div class="of-question"><span></span><b></b></div><div class="of-private">Только для меня</div></div>';
   const all=message('Азамат аға','Диас, не спрашивай.')+message('Камила','НЕ НАДО')+message('Димаш аға','Брат, удали.')+message('Бах аға','Диас, положи телефон.');
   const end=message('Диас','А вы откуда знаете? Я же это в заметках написал!',true)+message('Бах аға','Я здесь десять лет работаю.');
   content=phone(note,'22:41','of-notepad')+'<div class="of-feed">'+all+'</div><div class="of-finale">'+end+'</div>';
 }
 tpl.set(el,{type,content:tag+content});el.innerHTML=tag+content
}
function step(el,phase=0,selection=0){
 const data=tpl.get(el);if(!data)return;
 const was=playing?.el===el,ph=!!phase;
 stop();
 if(!ph||!was)el.innerHTML=data.content;
 const timers=[],ctx={el,timers};playing=ctx;
 const $=sel=>el.querySelector(sel),$$=sel=>[...el.querySelectorAll(sel)];
 function delay(ms,f){timers.push(setTimeout(()=>{if(playing===ctx)f()},ms))}
 function sound(code){if(typeof window.Foley==='function')window.Foley(code)}
 function vibrate(){el.classList.remove('of-buzz');void el.offsetWidth;el.classList.add('of-buzz');sound('ding')}
 function line(row,at,duration=820){
   delay(at,()=>row.classList.add('of-writing'));
   delay(at+duration,()=>{row.classList.add('of-post');sound('ding')})
 }
 el.classList.toggle('of-later',ph);el.classList.add('of-alive');
 if(data.type==='messages'){
   const rows=$$('.of-gallery .of-row');
   [320,1740].forEach(t=>delay(t,()=>sound('paper')));
   [3890,8790,13700].forEach((t,i)=>line(rows[i],t,1110));
 }else if(data.type==='phone'){
   if(!ph){
     delay(1230,()=>{el.classList.add('of-loud');vibrate()});
     delay(6430,vibrate);
   }else{
     const ok=Number(selection)===1;
     $$('.of-decide button').forEach((b,i)=>{b.classList.toggle('of-picked',i===Number(ok));b.removeAttribute('data-doc');b.setAttribute('tabindex','-1')});
     sound('tap');
     el.classList.add('of-loud');
     $('.of-ask').innerHTML=ok?'Согласовано!':'Ещё пять<br>минут…';
     $('.of-call').textContent=ok?'Можно спать.':'Можно поспать.';
     delay(700,()=>{
        el.classList.add('of-fold');
        if(ok)el.classList.add('of-agreed');
     });
     if(!ok)for(let i=1;i<6;i++)delay(1240+300*i,()=>{$('.of-clock').textContent='03:'+(14+i);sound('tap')});
     delay(3300,()=>{
        if(ok){$('.of-a-label').textContent='Ещё один акт';$('.of-ask').textContent='И ещё один.';$('.of-clock').textContent='03:15'}
        else{$('.of-clock').textContent='03:19';$('.of-ask').innerHTML='Снова<br>тот же акт.'}
        $('.of-call').textContent='';el.classList.remove('of-fold','of-agreed');el.classList.add('of-back');vibrate();
     });
     line($('.of-clue .of-row'),4950,945);
   }
 }else if(data.type==='note'){
   const text='А завтра мы во сколько выходим на работу?',write=$('.of-question span'),feed=$$('.of-feed .of-row');
   if(!ph){
     let at=1300;
     for(let i=0;i<text.length;i++){at+=text[i]===' '?120:64+Math.random()*62;delay(at,()=>{write.textContent=text.slice(0,i+1);if(i%5===0)sound('tap')})}
     delay(at+380,()=>el.classList.add('of-typed'));
     [6390,9490,12520,15750].forEach((t,i)=>line(feed[i],t,813))
   }else{
     write.textContent=text;el.classList.add('of-typed');const last=$$('.of-finale .of-row');
     line(last[0],610,986);line(last[1],5050,1480)
   }
 }
}
window.ZOffice={mount,step,stop};
})();
