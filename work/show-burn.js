(() => {
  'use strict';
  const pages = new WeakMap();
  const W = 1344, H = 756, total = 2530;
  const clamp = x => Math.min(1, Math.max(0,x));
  const lerp = (a,b,t) => a+(b-a)*t;
  const rgb = (r,g,b,a=255) => (r | (g<<8) | (b<<16) | (a<<24)) >>> 0;

  function report(ctx) {
    ctx.save();
    ctx.setTransform(W/1600,0,0,H/900,0,0);
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,1600,900);
    ctx.fillStyle='#1b416f';
    ctx.fillRect(0,0,1600,22);
    ctx.fillRect(100,143,1400,4);
    ctx.fillStyle='#dbe3ee';
    ctx.fillRect(100,150,1400,4);
    ctx.fillStyle='#1b416f';
    ctx.font='bold 49px Arial,sans-serif';
    ctx.fillText('ЗЕРДЕ',102,111);
    ctx.textAlign='right';
    ctx.font='28px Arial,sans-serif';
    ctx.fillStyle='#606b78';
    ctx.fillText('Декабрь 2026 г.',1497,108);
    ctx.textAlign='left';
    ctx.fillStyle='#17375e';
    ctx.font='bold 70px Arial,sans-serif';
    ctx.fillText('Сводные показатели',100,267);
    const pairs=[['Выдано сертификатов','2 010'],['Приобретено ноутбуков','20'],['Новогоднее настроение','Не обнаружено']];
    pairs.forEach(([a,b],i)=>{
      ctx.fillStyle=i%2?'#f5f8fb':'#ebf0f6';ctx.fillRect(100,335+i*101,1400,97);
      ctx.fillStyle='#193450';ctx.font='39px Arial,sans-serif';ctx.fillText(a,132,400+i*101);
      ctx.fillStyle=i===2?'#a5312a':'#193450';ctx.font='bold 39px Arial,sans-serif';ctx.fillText(b,1015,400+i*101);
    });
    ctx.fillStyle='#414852';
    ctx.font='48px Arial,sans-serif';
    ctx.font='28px Arial,sans-serif';ctx.fillText('Источник — разговоры в офисе',100,701);
    ctx.fillStyle='#1b416f';
    ctx.fillRect(0,805,1600,95);
    ctx.fillStyle='#fff';
    ctx.font='31px Arial,sans-serif';
    ctx.fillText('Пункт 4. Выводы',104,864);
    ctx.textAlign='right';
    ctx.fillText('4 из 184',1497,864);
    ctx.restore();
  }

  // Every fibre has a fixed ignition time. Two uncorrelated fronts meet as
  // the heat spreads from the page number towards the upper left corner.
  function makeMap() {
    let seed=7531;
    function rand() {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    const t = new Float32Array(W*H);
    for (let j=0;j<H;j++) {
      const y=j/H;
      for (let i=0;i<W;i++) {
        const x=i/W;
        const a=Math.sqrt((x-.899)**2 + ((y-.944)*.694)**2);
        const b=.296+Math.sqrt(((x-.257)*1.05)**2+((y-.396)*.702)**2);
        const c=.482+Math.sqrt(((x-.658)*.81)**2+((y+.018)*.65)**2);
        t[j*W+i]=Math.min(a,b,c);
      }
    }
    // Coherent value noise from broad eddies down to individual paper fibres.
    for (let step=192,amp=.159;step>=3;step/=2,amp*=.629) {
      const cols=Math.ceil(W/step)+1;
      const grid=Float32Array.from({length:cols*(Math.ceil(H/step)+1)},()=>amp*(rand()-.5));
      const ease = i => (i/step)**2*(3-2*i/step);
      const easeTable=Float32Array.from({length:step},(_,i)=>ease(i));
      for(let j=0;j<H;j++){
        const iy=Math.floor(j/step)*cols, ty=easeTable[j%step];
        for(let i=0;i<W;i++){
          const p=iy+Math.floor(i/step), tx=easeTable[i%step];
          const a=lerp(grid[p],grid[p+1],tx), b=lerp(grid[p+cols],grid[p+cols+1],tx);
          t[j*W+i] += lerp(a,b,ty);
        }
      }
    }
    let min=2,max=-1;
    for(let i=0;i<t.length;i++){
      t[i]+=(rand()-.5)*.004;
      if(t[i]>max)max=t[i];
      if(t[i]<min)min=t[i];
    }
    const field=new Uint16Array(t.length);
    for(let i=0;i<t.length;i++)field[i]=Math.round(4095*(t[i]-min)/(max-min));
    return field;
  }

  function palette() {
    const table=new Uint32Array(410);
    const stops=[
      [-170,255,83,7,0],[-60,255,76,8,34],[-27,253,76,5,111],
      [-13,255,103,5,243],[-5,255,206,60,255],[2,255,252,192,255],
      [8,255,140,23,255],[17,189,45,5,255],[23,74,22,11,255],
      [38,19,11,8,255],[65,49,28,16,255],[90,110,62,30,255],
      [132,216,153,83,255],[181,255,227,181,255],[240,255,255,255,255]
    ];
    for(let k=1;k<stops.length;k++){
      const p=stops[k-1],q=stops[k];
      for(let x=p[0];x<q[0];x++){
        const u=(x-p[0])/(q[0]-p[0]);
        table[x+170]=rgb(lerp(p[1],q[1],u),lerp(p[2],q[2],u),lerp(p[3],q[3],u),lerp(p[4],q[4],u));
      }
    }
    return table;
  }

  function mount(el) {
    const old=pages.get(el);
    if(old)cancelAnimationFrame(old.raf);
    el.classList.add('burn');
    const c=document.createElement('canvas');
    c.width=W; c.height=H; c.className='burn-page';
    c.setAttribute('role','img');
    c.setAttribute('aria-label','ЗЕРДЕ. Сводные показатели. Настроение не обнаружено. 4 из 184.');
    const ctx=c.getContext('2d',{willReadFrequently:true});
    el.replaceChildren(c);
    const st={ctx,raf:0,table:palette(),field:null,embers:[]};
    pages.set(el,st);
    reset(el);
    (window.requestIdleCallback||window.setTimeout)(() => {
      if(st===pages.get(el)&&!st.field)st.field=makeMap();
    });
  }
  function reset(el) {
    const st=pages.get(el);
    if(!st)return;
    cancelAnimationFrame(st.raf);
    st.embers.length=0;
    el.dataset.burn='ready';
    report(st.ctx);
  }
  function finish(el) {
    const st=pages.get(el);
    if(!st||el.dataset.burn==='done')return;
    cancelAnimationFrame(st.raf);
    st.embers.length=0;
    el.dataset.burn='done';
    st.ctx.clearRect(0,0,W,H);
    el.dispatchEvent(new CustomEvent('burnend',{bubbles:true}));
  }

  function embers(st,sec,cut,dt) {
    const {ctx,field}=st;
    const count=Math.min(18,Math.floor(dt*410));
    for(let a=0,n=0;a<2100 && n<count && st.embers.length<180;a++){
      const idx=(Math.random()*field.length)|0;
      if(Math.abs(field[idx]-cut)>19)continue;
      const smoke=Math.random()<.11;
      st.embers.push({start:sec,x:idx%W,y:(idx/W)|0,life:(smoke?.72:.23)+Math.random()*.54,
        smoke,r:.65+Math.random()*1.48,vx:(Math.random()-.31)*156,vy:smoke?85+Math.random()*66:65+Math.random()*320});
      n++;
    }
    ctx.save();
    ctx.lineCap='round';
    st.embers=st.embers.filter(p=>{
      const age=sec-p.start,u=age/p.life;
      if(u>=1)return false;
      const x=p.x+p.vx*age+Math.sin(age*8)*9;
      const y=p.y-p.vy*age+age*age*18;
      ctx.globalAlpha=(1-u)*clamp((total/1000-sec)*4.5);
      if(p.smoke){
        const r=18+u*92;
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'rgba(113,87,72,.27)');
        g.addColorStop(.6,'rgba(86,66,56,.12)');
        g.addColorStop(1,'rgba(71,62,57,0)');
        ctx.fillStyle=g;
        ctx.fillRect(x-r,y-r,2*r,2*r);
      }else{
        const speed=p.vy*.018;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x-p.vx*.017,y+speed);
        ctx.lineWidth=p.r*3;
        ctx.strokeStyle='rgba(255,81,6,.24)';
        ctx.stroke();
        ctx.lineWidth=p.r;
        ctx.strokeStyle=u<.45?'#ffe096':'#ff8633';
        ctx.stroke();
      }
      return true;
    });
    ctx.restore();
  }

  function play(el) {
    const st=pages.get(el);
    if(!st||el.dataset.burn==='live')return;
    if(el.dataset.burn!=='ready')reset(el);
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return finish(el);
    if(!st.field)st.field=makeMap();
    const {ctx,field,table}=st;
    const image=ctx.getImageData(0,0,W,H);
    const dest=new Uint32Array(image.data.buffer),source=dest.slice();
    el.dataset.burn='live';
    const start=performance.now();
    let previous=-20;
    function frame(now) {
      if(el.dataset.burn!=='live'||!el.isConnected)return;
      const ms=now-start;
      if(ms>=total)return finish(el);
      if(ms-previous>=15.6){
        const t=clamp(ms/total);
        const cut=Math.round((.66*t+.34*t*t*(3-2*t))*4500-17);
        for(let i=0;i<field.length;i++) {
          const d=field[i]-cut;
          if(d>=240)continue;
          if(d<=-170){dest[i]=0;continue}
          const tint=table[d+170],src=source[i];
          if(d<=42||src===4294967295){dest[i]=tint;continue}
          const r=((src&255)*(tint&255))/255;
          const g=(((src>>8)&255)*((tint>>8)&255))/255;
          const b=(((src>>16)&255)*((tint>>16)&255))/255;
          dest[i]=rgb(r,g,b);
        }
        ctx.putImageData(image,0,0);
        embers(st,ms/1000,cut,(ms-previous)/1000);
        previous=ms;
      }
      st.raf=requestAnimationFrame(frame);
    }
    st.raf=requestAnimationFrame(frame);
  }
  window.Burn={mount,play,reset,finish};
})();
