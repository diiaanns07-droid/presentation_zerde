// Locations measured on the five uncropped originals (percent).
const spotDetails=[
 ['P30',72.0,79.8,46,1.68,1.08,21],
 ['P27',63.1,64.9,25,2.65,1.22,13.5],
 ['P01',28.1,77.3,16,3.53,1.38,9.1],
 ['P31',60.1,52.4,10.2,5.66,1.83,5.7],
 ['P03',88.64,64.7,5.45,9.05,2.14,3.7]
]
function zMascot(cls,which=0){
 return '<div class="mandarin kitty'+which+' '+cls+'">'+img(which?'sheet':'king')+'</div>'
}
function nightCompare(el,s){
 const [key,x,y,r,z,h]=spotDetails[s.k-1]
 el.classList.add('cinefind',s.k<=3?'upright':'widepair')
 for(const [p,v] of Object.entries({x:x+'%',y:y+'%',r:r+'%',zoom:z,helpzoom:h,focusX:Math.max(0,Math.min(100,(z*x-50)/(z-1)))+'%',focusY:Math.max(0,Math.min(100,(z*y-50)/(z-1)))+'%'}))el.style.setProperty('--'+p,v)
 const cap=['В списках его нет','С места пропало печенье','За границей','Встреча в офисе','Задача со звёздочкой'][s.k-1], answer=['Мандарин!','Попался!','Свобода!','В цветах!','Вот он!'][s.k-1]
 const fields=[0,1].map((changed,j)=>{
  const layer=img(key,'baseimg')+(changed?zMascot('imposter',[0,1,2,3,0][s.k-1]):'')
  const mark=d('reticle','<i></i><i></i><i></i><i></i>')
  return d('take take'+j,d('cutid',j?'В эфире':'Оригинал')+d('frame',d('scope',layer+mark)+d('negflash'))+d('cutedge'))
 }).join('')
 const pips=Array.from({length:5},(_,j)=>'<i class="'+(j<s.k?'active':'')+'"></i>').join('')
 const film=d('filmstrip',fields)
 const body=d('zgameintro',d('levels','УРОВЕНЬ &nbsp; '+s.k+' / 5')+d('zsteps',pips)+d('ztitle',s.k===1?'Найдите <i>отличие</i>':'Где <i>Мандарин?</i>')+d('zanswer',answer)+d('zclues',d('zfirst',cap)+d('znext',s.hint)+d('zfinal',s.label))+d('foundflag','В точку!'))
 const seal=d('stampcat',variant==='cat'?'ВЫШЕЛ <br>В ФИНАЛ':'ПРИНЯТ <br>В КОМАНДУ')
 return d('zshade')+film+body+(s.k===5?seal:'')+d('sprockets')+d('sprockets lower')
}
function guideLens(el){
 const f=el.querySelector('.filmstrip')
 let held=false,active=null,lens=null,startPoint
 function close(){held=false;lens?.remove();lens=null;active=null}
 function drag(e){
 if(!held||el.classList.contains('known'))return close()
 if(!lens&&Math.hypot(startPoint[0]-e.clientX,startPoint[1]-e.clientY)<6)return
 if(!lens){lens=document.createElement('div');lens.className='loupe';const copy=active.cloneNode(true);copy.removeAttribute('class');lens.appendChild(copy);active.closest('.frame').appendChild(lens)}
 const a=active.getBoundingClientRect(),b=active.closest('.frame').getBoundingClientRect(),off=lens.clientWidth*.5
 const x=Math.max(0,Math.min(b.width,e.clientX-b.left)),y=Math.max(0,Math.min(b.height,e.clientY-b.top))
 const k=2.45
 Object.assign(lens.style,{left:x+'px',top:y+'px'})
 Object.assign(lens.firstChild.style,{left:off-k*(x+b.left-a.left)+'px',top:off-k*(y+b.top-a.top)+'px',width:a.width*k+'px',height:a.height*k+'px'})
 }
 f.addEventListener('pointerdown',e=>{if(e.button||el.classList.contains('known'))return;active=e.target.closest('.scope');if(!active)return;held=true;startPoint=[e.clientX,e.clientY]})
 f.addEventListener('pointermove',drag)
 f.addEventListener('pointerup',e=>{if(lens){e.stopPropagation();down=null}close()})
 for(const k of ['pointerleave','pointercancel'])f.addEventListener(k,close)
}
