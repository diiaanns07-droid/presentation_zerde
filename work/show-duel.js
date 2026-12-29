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
