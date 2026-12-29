/* Fullscreen award reveal. No timers or playback run until the presenter calls play(). */
(() => {
  'use strict';
  const states = new WeakMap();
  const CUE = 11.5, END = 14.8;
  const smooth = (a,b,t) => {
    const u = Math.min(1, Math.max(0,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };
  const alpha = (node,v) => {
    const val = Math.max(0,Math.min(1,v)).toFixed(3);
    if(node.csOpacity !== val){node.style.opacity = val;node.csOpacity = val}
  };
  const at = (node,x,y,scale) => {
    node.style.left = x/8 + '%';
    node.style.top = y/4.5 + '%';
    node.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
  };
  // Calibrated to the car photograph, in normalized 800 x 450 coordinates.
  const edge = [
    [710,210],[675,203],[648,195],[605,180],[568,169],[524,159],[490,155],[450,152],
    [426,152],[400,153],[380,156],[356,163],[319,180],[274,205],[238,205.5],[193,208],
    [160,212.5],[130,219],[110,226],[95,234],[83,242]
  ];
  function edgePoint(progress){
    const x = edge[0][0]+progress*(edge[edge.length-1][0]-edge[0][0]);
    let i=1;
    while(i<edge.length-1 && edge[i][0]>x)i++;
    const a=edge[i-1], b=edge[i];
    return [x,a[1]+(x-a[0])/(b[0]-a[0])*(b[1]-a[1])];
  }
  function mount(el, carSrc, stageSrc, phoneSrc) {
    const old = states.get(el);
    if(old) cancelAnimationFrame(old.raf);
    el.classList.add('carshow');
    el.innerHTML = [
      '<img alt="" class="cs-plane cs-curtain">',
      '<div class="cs-plane cs-car">',
        '<img alt="" class="cs-plane cs-body">',
        '<img alt="" class="cs-plane cs-scan">',
        '<div class="cs-plane cs-falloff"></div>',
        '<div class="cs-spark cs-line"></div>',
        '<div class="cs-lamp cs-head"></div><div class="cs-lamp cs-tail"></div>',
      '</div>',
      '<div class="cs-plane cs-intro">',
        '<div class="cs-overline">Zerde &nbsp; / &nbsp; 2026</div>',
        '<div class="cs-name">Главный приз</div>',
      '</div>',
      '<div class="cs-plane cs-stage">',
        '<img alt="" class="cs-plane cs-screen">',
        '<div class="cs-plane cs-stage-light"></div>',
        '<div class="cs-halo"></div><div class="cs-floor"></div>',
        '<div class="cs-device"><img class="cs-product" alt="iPhone"><div class="cs-glass"></div></div>',
        '<div class="cs-spark cs-rim"></div>',
        '<div class="cs-wishes">',
          '<div class="cs-overline cs-place">Первое место</div>',
          '<div class="cs-title">iPhone</div>',
          '<div class="cs-note">Дана Муратбековна,<br>поздравляем!</div>',
        '</div>',
      '</div>',
      '<canvas class="cs-plane cs-dust" width="1120" height="630" aria-hidden="true"></canvas>',
      '<div class="cs-streak"></div><div class="cs-plane cs-wash"></div>'
    ].join('');
    const s = {el,raf:0,playing:false,burst:false,ended:false,dots:[],generation:0};
    for(const name of 'curtain car body scan line head tail intro stage screen halo floor device product glass rim place title note dust streak wash'.split(' ')){
      s[name]=el.querySelector('.cs-'+name);
    }
    s.body.src=carSrc; s.scan.src=carSrc; s.curtain.src=stageSrc; s.screen.src=stageSrc; s.product.src=phoneSrc;
    s.g=s.dust.getContext('2d');
    let seed=271;
    const next=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<125;i++){
      s.dots.push({x:next()*1120,y:next()*660,size:.32+next()**3*1.6,speed:3+next()*10,seed:next()*6.283});
    }
    states.set(el,s);
    reset(el);
  }
  function dust(s,t){
    const g=s.g;
    if(!g)return;
    g.clearRect(0,0,1120,630);
    const light=1-smooth(.15,2,t)+.7*smooth(1,5,t)*(1-smooth(8.1,10.8,t))+.74*smooth(11.5,12.4,t);
    if(light<=.01)return;
    g.fillStyle='#ffda91';
    for(const p of s.dots) {
      const x=p.x+Math.sin(t*.48+p.seed)*14;
      const y=(p.y+660-t*p.speed)%660;
      // Keep dust out of the foreground and the type during the reward hold.
      const area = t>11 ? Math.max(.07,(x-590)/530) : Math.max(.035,1-y/315);
      g.globalAlpha=Math.min(.9,light*area*(.4+.34*Math.sin(t*1.75+p.seed)));
      g.beginPath();g.arc(x,y,p.size,0,6.284);g.fill();
    }
  }
  function draw(s,t) {
    const e=(a,b)=>smooth(a,b,t);
    const lift=(n,x,y,amt)=>{
      alpha(n,amt);
      n.style.transform='translate('+(x*(1-amt))+'cqw,'+(y*(1-amt))+'cqw)';
    };
    const entrance=e(0,1.28);
    alpha(s.curtain,1-entrance);
    alpha(s.intro,1-e(0,.95));
    s.intro.style.transform='translateY('+(-1.3*entrance)+'%) scale('+(1+.065*entrance)+')';
    alpha(s.car,entrance*(1-e(10.65,11.55)));
    if(t<CUE){
      // A tight crop pulls back while a moving catchlight travels over the roofline.
      const move=e(.1,8.35);
      const z=1.025+.83*(1-move)+.105*e(8.2,11.4);
      s.car.style.transform='scale('+z+')';
      alpha(s.body,.075+.42*e(.6,5.45)+.505*e(5.5,7.5)-.66*e(9.75,11.26));
      const track=e(.72,6.32), point=edgePoint(track);
      const x=point[0]/8;
      const scanX=(155-x+(point[1]-225)*.02657)/2.1;
      // A 310%-wide mask moves across the actual photograph, lighting its natural highlights.
      const scanPos=(t<7.3?scanX:104-108*e(7.3,10.88))+'% 50%';
      s.scan.style.maskPosition=scanPos;
      s.scan.style.webkitMaskPosition=scanPos;
      alpha(s.scan,.93*e(.58,1.6)*(1-e(5.64,6.45))+.85*e(7.3,8.1)*(1-e(9.5,10.9)));
      at(s.line,point[0],point[1],.44+.16*Math.sin(t*2.8)**2);
      alpha(s.line,.85*e(.78,1.53)*(1-e(5.65,6.23)));
      const ignite=e(5.88,6.34), settle=e(6.32,7.95);
      at(s.head,112.5,237.2,.26+1.3*ignite-.70*settle+.4*e(9.75,10.85));
      alpha(s.head,(ignite-.55*settle+.44*e(9.7,10.8))*(1-e(10.76,11.25)));
      at(s.tail,706,216.3,.45+.35*e(5.93,6.7));
      alpha(s.tail,.86*e(5.96,6.4)*(1-e(9.92,10.95)));
    }
    const snap=e(10.78,11.54), dissolve=e(11.54,12.55);
    alpha(s.streak,e(10.30,11.32)*(1-e(11.55,12.08)));
    s.streak.style.transform='scale('+(.14+1.41*snap)+','+(.23+2.3*snap)+')';
    alpha(s.wash,.97*snap*(1-dissolve));
    s.wash.style.transform='scale('+(.12+1.52*snap)+')';
    alpha(s.stage,e(11.14,11.71));
    if(t>=11 || t===0){
      const rise=1-(1-Math.max(0,Math.min(1,(t-11.5)/1.65)))**4;
      alpha(s.halo,.44+.56*(1-e(11.6,13.8)));
      alpha(s.floor,e(11.7,12.7));
      alpha(s.device,e(11.5,11.91));
      s.device.style.transform='translateY('+(13*(1-rise))+'%) scale('+(.61+.39*rise)+')';
      s.glass.style.transform='translateX('+(321*e(12.21,13.98))+'%) skew(-23deg)';
      const polish=e(13,14.62);
      at(s.rim,472+191*polish,79.5,1.05);
      alpha(s.rim,e(13,13.57)*(1-e(13.7,14.58)));
      lift(s.place,0,1.4,e(11.65,12.55));
      lift(s.title,-2.2,0,e(11.66,12.85));
      lift(s.note,0,1.65,e(12.38,13.8));
    }
    dust(s,t);
  }
  function dispatch(s,name){
    s.el.dispatchEvent(new CustomEvent(name,{bubbles:true}));
  }
  function publish(s,t){
    const generation=s.generation;
    if(!s.burst && t>=CUE){
      s.burst=true;
      s.stage.setAttribute('aria-hidden','false');
      s.el.dataset.carState='gift';
      dispatch(s,'giftburst');
    }
    if(!s.ended && t>=END && generation===s.generation){
      s.playing=false;
      s.ended=true;
      s.el.dataset.carState='done';
      dispatch(s,'giftend');
    }
  }
  function reset(el) {
    const s=states.get(el);if(!s)return;
    cancelAnimationFrame(s.raf);
    s.generation++; s.playing=false;s.burst=false;s.ended=false;
    el.dataset.carState='ready';
    s.stage.setAttribute('aria-hidden','true');
    s.intro.setAttribute('aria-hidden','false');
    draw(s,0);
  }
  function play(el) {
    const s=states.get(el); if(!s || s.playing || s.ended)return;
    s.playing=true;
    el.dataset.carState='running';
    s.intro.setAttribute('aria-hidden','true');
    const start=performance.now(),generation=s.generation;
    const frame=now=>{
      if(!s.playing || generation!==s.generation)return;
      const t=Math.max(0,Math.min(END,(now-start)/1000));
      draw(s,t);
      publish(s,t);
      if(s.playing && generation===s.generation)s.raf=requestAnimationFrame(frame);
    };
    s.raf=requestAnimationFrame(frame);
  }
  function finish(el){
    const s=states.get(el); if(!s || s.ended)return;
    cancelAnimationFrame(s.raf);s.playing=false;
    s.intro.setAttribute('aria-hidden','true');
    draw(s,END);
    publish(s,END);
  }
  window.CarShow = Object.freeze({mount,play,reset,finish});
})();
