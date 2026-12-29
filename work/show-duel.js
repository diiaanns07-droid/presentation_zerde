(() => {
  'use strict';
  const stages = new WeakMap();
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function element(parent, cls, text, tag = 'div') {
    const node = document.createElement(tag);
    node.className = 'du-' + cls;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function mount(el, leftPortrait, rightPortrait, leftTeam, rightTeam) {
    reset(el);
    el.replaceChildren();
    el.classList.add('duel');
    const scene = element(el, 'scene');
    const sides = [
      ['left', 'Динара', 'Кереева', leftPortrait, leftTeam],
      ['right', 'Дана', 'Мужубаева', rightPortrait, rightTeam]
    ];
    for (const [side, first, last, src] of sides) {
      const sideEl = element(scene,'panel du-' + side);
      const frame = element(sideEl,'frame');
      const img = element(frame,'portrait', '', 'img');
      img.alt = '';
      img.draggable = false;
      img.src = src;
      element(sideEl,'sweep');
    }
    element(scene,'smoke');
    element(scene,'edge');
    element(scene,'flare');
    const particles = element(scene, 'dust', '', 'canvas');
    particles.setAttribute('aria-hidden','true');
    element(scene,'head','Финал');
    const vs = element(scene,'versus');
    element(vs,'letters','VS','span');
    for (const [side, first, last, src, team] of sides) {
      const legend = element(scene,'legend du-' + side);
      const name = element(legend,'name');
      element(name,'given',first + ' ','span');
      element(name,'family',last,'span');
      if (team && team.trim()) element(legend,'team',team.trim());
    }
    const ctx = particles.getContext('2d');
    const flakes = Array.from({ length: 118 }, () => ({
      x: Math.random(), y: Math.random(), r: Math.pow(Math.random(),2),
      d: 3 + 8*Math.random(), phase: Math.random()*2*Math.PI
    }));
    const sparks = Array.from({ length: 83 }, () => {
      const phi = Math.random()*2*Math.PI;
      const v = 80 + Math.pow(Math.random(),1.3)*460;
      return { vx: Math.cos(phi)*v, vy: Math.sin(phi)*v*.64, t: .38+Math.random()*.98, w: .55+Math.random()*1.1 };
    });
    const st = { particles, ctx, sparks, flakes, raf: 0, hit: false };
    stages.set(el, st);
    draw(el, st, 6);
  }

  // The spotlights follow the spoken invitation. These are cues, not a sound meter.
  function cheer(el,st,t) {
    const g=st.ctx, live=el.dataset.duel==='live', last=typeof variant!=='undefined'&&variant==='cat'?19:20;
    const cue=!live||t<5||t>25.7?0:t<12?1:t<last?2:3;
    if(st.cue!==cue) {
      st.cue=cue;
      const caption=el.querySelector('.du-head');
      caption.textContent=['Финал','За Динару!','За Дану!','За обеих!'][cue];
      el.dataset.cheer=cue;
    }
    if(!cue)return;
    const start=[0,5,12,last][cue],end=[0,12,last,25.7][cue],at=t-start;
    const soft=n=>{n=Math.min(1,Math.max(0,n));return n*n*(3-2*n)};
    const opacity=soft(at/.32)*soft((end-t)/.38),both=cue===3;
    for(let side=0;side<=1;side++) {
      if(!both&&cue-1!==side)continue;
      const color=side?'255,109,84':'65,255,196';
      g.save();
      if(side){g.translate(1280,0);g.scale(-1,1)}
      g.globalCompositeOperation='lighter';
      const beam=g.createRadialGradient(0,445,4,0,460,450);
      beam.addColorStop(0,'rgba('+color+',.27)');beam.addColorStop(.7,'rgba('+color+',.04)');beam.addColorStop(1,'rgba('+color+',0)');
      g.fillStyle=beam;g.globalAlpha=opacity*(.78+.22*Math.sin(at*4.4));g.fillRect(0,0,500,720);
      // Three parabolic sprays of gold sparks at the outside edge of each portrait.
      const gap=both?1.23:1.85;
      const turn=Math.floor(at/gap);
      for(let j=Math.max(0,turn-1);j<=turn;j++){
        const age=at-j*gap;
        for(let i=0;i<93;i++){
          const f=st.flakes[(i+side*17+j*11)%st.flakes.length],p=age-.31*f.y,life=1.04+1.13*f.r;
          if(p<=0||p>life)continue;
          const v=270+380*f.r,offset=(f.x-.48)*155,s=15+29*j+14*Math.sin(j*1.6);
          const x=s+offset*p+14*p*p,y=686-v*p+174*p*p;
          if(y>717||x<0||x>218)continue;
          const fade=opacity*soft(p/.1)*soft(1-p/life)*soft((222-x)/138);
          g.globalAlpha=fade*(.56+.42*Math.sin(f.phase+t*12));g.lineCap='round';
          g.lineWidth=.6+1.72*f.y;g.strokeStyle=i%3?'#ffd389':'#fffae4';
          g.beginPath();g.moveTo(x,y);g.lineTo(x-(offset+p*28)*.021,y+(v-348*p)*.021);g.stroke();
          if(i%8===0){g.fillStyle='#fec36f';g.globalAlpha=fade*.16;g.beginPath();g.arc(x,y,4.8,0,Math.PI*2);g.fill()}
        }
      }
      // A travelling glint underlines each name and leads the applause.
      const k=(at%gap)/gap,reach=soft(k/.76);
      const x=102+420*reach, y=660;
      g.globalAlpha=opacity*soft((1-k)/.38);
      const trail=g.createLinearGradient(x-225,0,x,0);
      trail.addColorStop(0,'#ea954000');trail.addColorStop(.82,'#fbd195bb');trail.addColorStop(1,'#fff7dd');
      g.fillStyle=trail;g.fillRect(Math.max(104,x-224),y,Math.max(0,Math.min(224,x-104)),1.7);
      const glint=g.createRadialGradient(x,y,0,x,y,26);
      glint.addColorStop(0,'#fffbe8');glint.addColorStop(.13,'#ffdd92');glint.addColorStop(1,'#ff993000');
      g.globalAlpha*=soft(at/.53);g.fillStyle=glint;g.fillRect(x-27,y-27,54,54);
      g.restore()
    }
  }

  function draw(el, st, sec) {
    const { ctx, particles, sparks, flakes } = st;
    if (!ctx) return;
    const w = Math.min(1920, Math.max(960, Math.round(el.offsetWidth * (window.devicePixelRatio || 1))));
    if (particles.width !== w) {
      particles.width = w;
      particles.height = Math.round(w * 9/16);
      ctx.setTransform(w/1280,0,0,w/1280,0,0);
    }
    ctx.clearRect(0,0,1280,720);
    ctx.fillStyle = '#fff2cf';
    for (const f of flakes) {
      const x = f.x*1320 - 20 + Math.sin(sec*.52 + f.phase)*(12+f.r*8);
      const y = (f.y*760+sec*(f.d + 14*f.r))%760 - 20;
      const face = y>70 && y<440 && (Math.abs(x-325)<182 || Math.abs(x-955)<182);
      ctx.globalAlpha = (.32+.17*Math.sin(sec*1.9 + f.phase)) * (face ? .22 : 1);
      ctx.beginPath();
      ctx.arc(x,y,.55+f.r*1.9,0,Math.PI*2);
      ctx.fill();
    }
    const age = sec-2.2;
    if (age>0 && age<1.4) {
      ctx.lineCap='round';
      ctx.strokeStyle = '#ffe8af';
      for (const p of sparks) {
        const t=age/p.t;
        if (t>=1) continue;
        const dist = (1-Math.exp(-3*t))*.8;
        const trail = (1-Math.exp(-3*Math.max(0,t-.055)))*.8;
        ctx.globalAlpha=(1-t)*(1-t);
        ctx.lineWidth=p.w;
        ctx.beginPath();
        ctx.moveTo(640+p.vx*trail,360+p.vy*trail+110*age*age);
        ctx.lineTo(640+p.vx*dist,360+p.vy*dist+110*age*age);
        ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
    cheer(el,st,sec);
  }

  function reset(el) {
    const st = stages.get(el);
    if (st) {
      cancelAnimationFrame(st.raf);
      st.hit = false;
      draw(el,st,6);
    }
    el.dataset.duel = 'ready';
  }
  function finish(el) {
    const st = stages.get(el);
    if (!st) return;
    cancelAnimationFrame(st.raf);
    el.dataset.duel = 'poster';
    draw(el,st,6);
  }
  function play(el) {
    const st = stages.get(el);
    if (!st) return;
    reset(el);
    if (reduced()) return finish(el);
    void el.offsetWidth;
    el.dataset.duel = 'live';
    const start = performance.now();
    let last = -100;
    function loop(now) {
      if (!el.isConnected || el.dataset.duel !== 'live') return;
      const ms = now-start;
      if (ms >= 2200 && !st.hit) {
        st.hit = true;
        el.dispatchEvent(new CustomEvent('duelhit',{ bubbles:true }));
      }
      if (ms-last >= (ms>=2000 && ms<=3650 ? 15 : 32)) {
        last=ms;
        draw(el,st,ms/1000);
      }
      st.raf=requestAnimationFrame(loop);
    }
    st.raf=requestAnimationFrame(loop);
  }
  window.Duel = {mount, play, reset, finish};
})();
