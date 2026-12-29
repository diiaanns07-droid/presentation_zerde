
let board={},syncedScene=-1,syncedMode=null
function present(){
 if(host&&!host.closed){host.focus();return}
 host=window.open('','_blank','popup,width=820,height=870,resizable=1,scrollbars=1')
 if(!host){say('Разреши всплывающие окна или открой сценарий Диаса');return}
 const doc=host.document
 doc.open();doc.write(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Диас · Суфлёр</title>
 <style>*{box-sizing:border-box}html{color-scheme:dark;background:#101917;color:#f7edd6;font:17px/1.35 "Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}body{max-width:1200px;margin:auto;padding:3vh 4vw}main{display:flex;flex-direction:column;min-height:93vh}
 header,footer,nav,.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,footer,.row{justify-content:space-between}header{font-size:clamp(14px,2.6vw,25px);color:#ffcd76;font-weight:700}#time{color:#fff4de}
 #track{height:4px;background:#36403b;border-radius:2px;margin:2vh 0}#bar{height:100%;background:#eebe6a;transform-origin:left}
 button,select{font:inherit;padding:.52em .8em;cursor:pointer;border-radius:7px;border:1px solid #ffffff1f;background:#1c2e29;color:#fbefd8}button:hover{background:#335047}select{width:100%;text-overflow:ellipsis;font-size:17px;margin-bottom:3vh}select:focus,button:focus-visible{outline:2px solid #9ed7c0}
 #run{background:#ffcc75;color:#212621;font-weight:700;flex:1}button{font-size:15px}#line{font-weight:600;line-height:1.17;font-size:clamp(26px,min(5.3vw,6.5vh),63px);letter-spacing:-.015em;margin:1vh 0 2.8vh;text-wrap:pretty}#line.cue{color:#91d6c3;font-style:italic;font-weight:500}
 .sub,#role,#wait{letter-spacing:.1em;font-size:13px;color:#efbe73;font-weight:700;text-transform:uppercase}#coming{font-size:clamp(17px,3vw,32px);margin:.6vh 0 2vh;color:#c3cac2;line-height:1.24}#tip{font-size:16px;color:#a3c7ba;margin-bottom:1.5vh}
 footer,nav{margin-top:10px}nav{gap:6px}footer{border-top:1px solid #ffffff21;padding-top:14px;justify-content:flex-start}#score{margin-left:auto;font-weight:600}small{display:block;color:#96afa4;margin-top:2vh;font-size:13px}#wait{color:#9fddc3}.fill{flex:1}button[hidden]{display:none}
 </style><main>
 <header><span id="mode"></span><span id="time"></span></header>
 <div id="track"><div id="bar"></div></div><select aria-label="Перейти к сцене" id="list"></select>
 <div class="row"><span id="role"></span><span id="wait"></span></div>
 <div id="line"></div><span class="sub" id="later"></span><div id="coming"></div><div class="fill"></div><div id="tip"></div>
 <nav><button id="back">← Назад</button><button id="run"></button><button id="next">Дальше →</button><button id="skip">Пропуск</button><button id="replay">Повтор</button></nav>
 <footer><button id="left">+ Мандарины</button><button id="right">+ Оливье</button><button id="undo">−1</button><span id="score"></span></footer>
 <nav><button id="manual">Вручную · D</button><button id="sound"></button><button id="hint">Подсказка · H</button><button id="conf">Конфетти · C</button><button id="again">К началу</button></nav>
 <small>Выбери сцену в списке для перехода. Бонусы включают ручной режим. Пробел ставит автопоказ на паузу. В ручном режиме он открывает следующий шаг. Клавиша B пропускает рубрику.</small>
 </main></html>`);doc.close()
 board=Object.fromEntries([...doc.querySelectorAll('[id]')].map(a=>[a.id,a]))
 const list=board.list
 let g,lastBlock
 slides.forEach((s,i)=>{
 if(lastBlock!==s.block){g=doc.createElement('optgroup');g.label=s.block;list.append(g);lastBlock=s.block}
 const o=doc.createElement('option');o.textContent=(s.bonus?'Бонус':minsec(s.sec))+'   ·   '+s.name;o.value=i;g.append(o)
 })
 list.onchange=()=>{list.blur();jump(+list.value)}
 for(const [id,fn] of Object.entries({back:prev,run:()=>autoDone?home():autoToggle(),next:()=>next(),skip:()=>skip(),replay,left:()=>handlePoint(0),right:()=>handlePoint(1),undo:()=>point(-1),manual,sound:soundtoggle,hint:()=>hint(),conf:()=>burst(150),again:home})){
 board[id].onclick=()=>{board[id].blur();fn()}
 }
 host.addEventListener('keydown',keys)
 syncedScene=-1;sync()
}
function sync(){
 if(!host||host.closed||!board.line)return
 try{
 const s=info(),v=voice[now],t=started?Math.min(s.len,pos()):0,base=planned(),len=total+(withBonus?extra:0)
 const put=(id,str)=>{if(board[id].textContent!==str)board[id].textContent=str}
 let pick=autoRun?t:Math.max(s.steps?.[phase-1]??0,Math.min(t,(s.steps?.[phase]??s.len)-.01))
 if(!autoRun&&s.type==='shuffle'){
 pick=shuff==='ready'?0:shuff==='moving'?5:shuff==='choose'?Math.max(v[2].at,Math.min(t,s.len-7.1)):s.len
 }
 if(!autoRun&&s.type==='car')pick=phase===0?Math.min(7,t):phase===1?8:Math.max(20,t)
 if(withBonus!==syncedMode){
 syncedMode=withBonus
 for(let [i,opt] of Array.from(board.list.options).entries()){
 const row=slides[i];opt.textContent=(withBonus?minsec(row.full)+(row.bonus?'  Бонус':''):row.bonus?'Бонус':minsec(row.sec))+'   ·   '+row.name
 }
 }
 let j=0;while(j<v.length-1&&v[j+1].at<=pick)j++
 let line=v[j],coming=v[j+1],after=indexStep(1)
 if(syncedScene!==now){board.list.value=now;syncedScene=now}
 put('time',minsec(base+t)+' / '+minsec(len))
 put('mode',autoDone?'Финал':!started?'ЗЕРДЕ TV   ·   До эфира':paused?'Пауза':autoRun?'В эфире   ·   Авто':'Вручную')
 board.bar.style.transform='scaleX('+t/s.len+')'
 put('role',autoDone?'Показ завершён':line.cue?'Ремарка   ·   не читать':(variant==='host'?'Диас':variant==='cat'?'Мандарин':'Эфир')+'   /   '+(j+1)+' из '+v.length)
 put('line',autoDone?'С Новым годом, Диас!':line.text);board.line.classList.toggle('cue',!autoDone&&!!line.cue)
 put('wait',!started?'Готов к старту':!autoRun?'Ручной режим':autoDone?'':(coming?'Строка':'Сцена')+' через '+Math.max(1,Math.ceil((coming?.at??s.len)-t))+' с')
 put('later',autoDone?'':coming?coming.cue?'Далее · ремарка':'Далее · читай вслух':after!==now?'Далее · '+slides[after].name:'')
 put('coming',autoDone?'':coming?.text??(after!==now?voice[after][0].text:''))
 put('tip',!started?'Перенеси это окно на свой экран. Нажми пробел и начни читать первую фразу.':autoRun?(paused?'Нажми пробел, когда зал будет готов.':autoDone?'':s.block+'   ·   '+s.name+'   /   '+Math.ceil(s.len-t)+' с'):complete()&&s.then?s.then:s.action||'Дальше по пробелу')
 put('score',points().join('   :   '))
 put('run',autoDone?'Сначала':!started?'Начать · '+minsec(total):!autoRun?'Авто · U':paused?'Продолжить':'Пауза')
 put('sound',muted?'Включить звук':'Выключить звук')
 board.hint.hidden=s.type!=='spot'||!!phase
 board.manual.hidden=!autoRun
 }catch(e){if(host?.closed)host=null}
}
go(0,0,true);totals();setInterval(timeline,40);setInterval(sync,100)

