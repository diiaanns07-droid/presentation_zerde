(() => {
  'use strict';
  const states = new WeakMap();
  let serial = 0;
  const less = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const unit = n => (n/16).toFixed(4) + 'cqw';
  // Crops are [fraction of source width, source x, source y].
  // Final prints are [key, width/height, centre x, centre y, paper width, turn, caption].
  const trips = [
    {
      place:'Япония',mark:'JAPAN',name:'Алима Бейсембаевна',
      question:'В какой стране побывала Алима Бейсембаевна?',
      hint:'Весной сюда едут на цветение сакуры.',
      answer:'Алима Бейсембаевна провела здесь неделю.',
      close:[[.45,.056,.095],[.959,.022,.050]],
      cards:[['P08',.75,1293,243,298,6.4,'Весна в Японии'],['P07',1103/1600,900,428,483,-5.4,'Алима Бейсембаевна'],['P09',.75,1320,643,295,-3.0,'В цвету']],
      stamp:[677,208,-12],tilt:-3.1
    },
    {
      place:'Нью-Йорк',mark:'NEW YORK',name:'Дамиля',
      question:'В каком городе побывала Дамиля?',
      hint:'Этот город ещё называют Большим яблоком.',
      answer:'Дамиля приехала сюда вместе с детьми.',
      close:[[.258,.342,.147],[.756,.096,.003]],
      cards:[['P01',.75,890,425,499,-4.2,'Дамиля'],['P02',512/442,1298,487,442,6.4,'Манхэттен']],
      stamp:[1310,199,9],tilt:2.6
    },
    {
      place:'Ташкент',mark:'TOSHKENT',name:'Айым с семьёй',
      question:'В какой город Айым поехала всей семьёй?',
      hint:'Мы ищем столицу Узбекистана.',
      answer:'Айым и её семья передают привет из Ташкента!',
      close:[[.303,.432,.199],[.839,.086,.003]],
      cards:[['W18',720/1280,836,438,422,-4.5,'Айым с семьёй'],['W19',1280/853,1264,440,564,5.0,'Salom, Toshkent!']],
      stamp:[1415,755,-7],tilt:-2
    }
  ];
  function routeSVG() {
    return '<svg class="vt-flight" viewBox="0 0 1600 900" aria-hidden="true">'+
      '<g fill="none" stroke="currentColor"><path class="vt-route" d="M 104 755 C 188 676,309 800,377 730 C 450 655,338 629,343 698 S 491 794,602 714" stroke-dasharray="6 10" stroke-width="2.2" opacity=".39"/>'+
      '<circle cx="104" cy="755" r="8" stroke-width="2"/><circle cx="104" cy="755" r="3" fill="currentColor"/><circle cx="602" cy="714" r="7" stroke-width="2"/></g>'+
      '<path class="vt-line" d="" stroke-dasharray="6 10" stroke-width="2.5" stroke-linecap="round" stroke="currentColor" fill="none"/>'+
      '<g class="vt-plane"><path fill="currentColor" d="M29 0 Q28 -3 23 -4 L6 -4 L-9 -26 L-15 -26 L-7 -4 L-21 -3 L-27 -10 L-30 -10 L-27 0 L-30 10 L-27 10 L-21 3 L-7 4 L-15 26 L-9 26 L6 4 L23 4 Q28 3 29 0Z"/></g></svg>';
  }
  // Screen-printed cancellation mark. The paper and ink each have an independent impact.
  function sealSVG(id,mark) {
    return '<svg class="vt-seal" aria-hidden="true" viewBox="0 0 240 192" xmlns:xlink="http://www.w3.org/1999/xlink"><defs>'+
      '<path id="'+id+'A" d="M 47 93 A 56 56 0 0 1 159 93"/><path id="'+id+'B" d="M 36 94 A 67 67 0 0 0 170 94"/>'+
      '<filter id="'+id+'F" color-interpolation-filters="sRGB"><feTurbulence baseFrequency=".27" numOctaves="2" type="fractalNoise" result="grain"/><feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 -1.24" result="holes"/><feComposite in="SourceGraphic" in2="holes" operator="in"/></filter></defs>'+
      '<g filter="url(#'+id+'F)" fill="currentColor"><g stroke="currentColor" fill="none"><circle cx="103" cy="94" r="81" stroke-width="5"/><circle cx="103" cy="94" r="74" stroke-width="1.6"/><circle cx="103" cy="94" r="48" stroke-width="2"/>'+
      '<path stroke-width="3" d="M39 115H168 M39 74H168 M191 84C208 69 216 92 237 78 M191 98C208 83 216 106 237 92 M191 112C208 97 216 120 237 106"/></g>'+
      '<g font-family="Segoe UI,Arial,sans-serif" font-weight="800" text-anchor="middle" letter-spacing="3" font-size="19"><text><textPath xlink:href="#'+id+'A" startOffset="50%">'+mark+'</textPath></text>'+
      '<text><textPath xlink:href="#'+id+'B" startOffset="50%">ZERDE</textPath></text>'+
      '<text x="103" y="106" font-size="33" letter-spacing="1">2026</text></g><path d="M103 49 106 56 114 56 108 61 110 69 103 65 96 69 98 61 92 56 100 56Z M103 119 106 126 114 126 108 131 110 139 103 135 96 139 98 131 92 126 100 126Z"/>'+
      '<circle cx="41" cy="94" r="4.7"/><circle cx="165" cy="94" r="4.7"/></g></svg>';
  }
  function cardMarkup(c,i) {
    return '<div class="vt-card vt-card-'+i+'"><div class="vt-paper"><div class="vt-negative"><img draggable="false" alt="" data-photo="'+c[0]+'"></div><div class="vt-caption"></div></div></div>';
  }
  function mount(el,level) {
    const config=trips[level-1];if(!config)return;
    const old=states.get(el);if(old)cancelAnimationFrame(old.raf);
    el.classList.add('voyage');
    el.dataset.trip=String(level);
    const uid='vt'+(++serial);
    el.innerHTML=
      '<div class="vt-landscape"></div><div class="vt-dusk"></div><div class="vt-haze"></div>'+
      '<div class="vt-message"><div class="vt-kicker">Рейс 0'+level+' <span>/</span> 03</div>'+
      '<div class="vt-question"><div class="vt-head">Куда<br><em>летим?</em></div>'+
      '<div class="vt-verse"><div class="vt-clue">'+config.question+'</div><div class="vt-help">'+config.hint+'</div></div></div>'+
      '<div class="vt-answer"><div class="vt-location">'+config.place+'</div><div class="vt-note">'+config.answer+'</div></div></div>'+
      routeSVG()+
      '<div class="vt-negatives"><div class="vt-sleeve"></div>'+config.cards.map(cardMarkup).join('')+'</div>'+
      '<div class="vt-ticket"><div class="vt-ticket-stock"><div class="vt-ticket-in">'+sealSVG(uid,config.mark)+'</div></div></div><div class="vt-light"></div>';
    el.querySelector('.vt-landscape').style.backgroundImage='url("'+media[5]+'")';
    const cards=[...el.querySelectorAll('.vt-card')];
    cards.forEach((card,i)=>{const image=card.querySelector('[data-photo]');image.src=media[config.cards[i][0]] || media[config.cards[0][0]];});
    const [x,y,turn]=config.stamp;
    el.querySelector('.vt-ticket').style.transform='translate('+unit(x)+','+unit(y)+') translate(-50%,-50%) rotate('+turn+'deg)';
    const path=el.querySelector('.vt-route');
    const length=path.getTotalLength(),route=[];
    for(let k=0;k<=178;k++){const a=path.getPointAtLength(k*length/178);route.push(a.x.toFixed(1)+','+a.y.toFixed(1))}
    const state={el,config,cards,level,phase:-1,raf:0,path,length,route,progress:0,air:el.querySelector('.vt-plane'),trace:el.querySelector('.vt-line')};
    states.set(el,state);step(el,0);
  }
  function move(state,k){
    const {length,path,air,trace,route}=state;
    const dist=length*k;
    const a=path.getPointAtLength(dist),b=path.getPointAtLength(Math.max(0,dist-1.5)),c=path.getPointAtLength(Math.min(length,dist+1.5));
    const turn=Math.atan2(c.y-b.y,c.x-b.x)*180/Math.PI;
    air.setAttribute('transform','translate('+a.x+' '+a.y+') rotate('+turn+') scale('+(1+.12*Math.sin(k*3.14*6))+')');
    trace.setAttribute('d','M'+route.slice(0,1+Math.floor(k*178)).join(' ')+' '+a.x+','+a.y);
    state.progress=k;
  }
  function fly(s,phase){
    cancelAnimationFrame(s.raf);
    const target=[.28,.697,1][phase];
    if(less()){move(s,target);return}
    const start=performance.now()+(phase===0?160:0),duration=phase===1?1540:1190,base=phase===0?0:s.progress;
    function run(now) {
      if(!s.el.isConnected)return;
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      move(s,base+(target-base)*(t*t*(3-2*t)));
      if(t!==1)s.raf=requestAnimationFrame(run);
    }
    move(s,base);s.raf=requestAnimationFrame(run);
  }
  function arrange(s,i,phase) {
    const el=s.cards[i], c=s.config;
    const info=c.cards[i],ratio=info[1];
    let [, ,x,y,w,tilt,label]=info;
    let IW=w-24,IH=IW/ratio,tx=0,ty=0,zoom=1;
    if(phase<2){
      const hinted=phase===1;
      x=(hinted?1083:1090)+(i===1?28:i===2?-21:0);
      y=(hinted?435:437)+(i===1?-2:i===2?21:0);
      w=hinted?599:588;
      tilt=(hinted?-.65:1)*c.tilt+(i===1?8:i===2?-7:0);
      IW=w-24;IH=hinted?606:568;
      const [area,left,top]=i?[.955,.02,.017]:c.close[phase];
      zoom=Math.max(IW/area,IH*ratio)/IW;
      tx=-left*zoom*IW;ty=-top*zoom*IW/ratio;
      label=i?'':c.name;
    }
    const h=IH+12+(phase===2&&w<350?43:62);
    const p=el.style;
    p.setProperty('--vt-w',unit(w));p.setProperty('--vt-h',unit(h));
    p.setProperty('--vt-photo-h',unit(IH));p.setProperty('--vt-photo-w',unit(IW));
    p.setProperty('--vt-cen',unit(x));p.setProperty('--vt-row',unit(y));p.setProperty('--vt-angle',tilt+'deg');
    p.setProperty('--vt-tx',unit(tx));p.setProperty('--vt-ty',unit(ty));p.setProperty('--vt-zoom',zoom);
    p.setProperty('--vt-font',unit(phase===2&&w<350?21:31));
    el.querySelector('.vt-caption').textContent=label;
  }
  function step(el,phase){
    const s=states.get(el);if(!s||![0,1,2].includes(phase))return;
    if(s.phase===phase&&phase!==0)return;
    if(phase===0){
      el.classList.add('vt-instant');
      el.removeAttribute('data-travel-phase');
      void el.offsetWidth;
    }
    el.dataset.travelPhase=phase;
    s.cards.forEach((_,i)=>arrange(s,i,phase));
    if(phase===0){void el.offsetWidth;el.classList.remove('vt-instant')}
    fly(s,phase);s.phase=phase;
  }
  window.ZTravel=Object.freeze({mount,step});
})();
