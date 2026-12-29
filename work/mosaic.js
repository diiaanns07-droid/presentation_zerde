(() => {
  'use strict';
  const cache=new WeakMap();
  let active;
  const W=1600,H=900,D=1530,pi=Math.PI;
  const smallMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frac=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>(x=frac(x),x*x*(3-2*x));
  const between=(a,b,t)=>smooth((t-a)/(b-a));
  const mix=(a,b,t)=>a+t*(b-a);
  const fmt=x=>x.toFixed(3);
  const units=x=>fmt(x/16)+'cqw';
  const ratios={T7:1031/1600,P02:512/442,P03:4/3,P05:9/16,P07:1103/1600,P10:979/1280,P11:9/16,P28:4/3,P29:4/3,P31:4/3,P32:4/3,W05:621/932,W18:9/16,W19:1280/853,W21:9/16,W22:735/551,W28:542/813,W29:1429/952,W30:1429/952};
  const aspect=k=>.048+(ratios[k]||.75);
  const size=k=>aspect(k)/1.061;
  const cx=W/2,cy=H/2;
  const grid=[
    'T7 T9 P02 P05 P08 P09 P31 P32 W10 W18',
    'P01 P07 T8 P27 P03 P29 P28 T1 T2 T3',
    'P30 P10 W19 P12 P11 W21 W22 T4 T5 T6',
    'W01 W02 W04 W05 W20 W23 W27 W28 W29 W30'
  ].map(a=>a.split(' '));
  const finalRows=[
    'T7 T9 T8 P02 P05 P08 P03 P09 P31 P28 P32 W10 W18',
    'W01 W02 W19 W04 W05 W20 W21 W23 W22 W27 W28 W29 W30'
  ].map(a=>a.split(' '));
  // Each beat keeps the photographs at their native aspect ratio.
  // The last two values control print height and natural resting roll.
  const sequences=[
    [['P31',533,441,688,-3.1],['P27',1265,453,601,5.1]],
    [['P01',310,462,550,-6.5],['P07',810,430,698,1.8],['W18',1270,464,585,6.6]],
    [['W21',254,423,583,-5.2],['W22',777,450,503,2.2],['W20',1325,429,480,5.6]],
    [['W28',324,429,623,-4.5],['W30',1051,459,604,3.1]],
    [['P10',292,446,537,-6],['P30',798,430,679,1.6],['P12',1306,471,516,6.8]],
    [['T3',305,454,552,-6.4],['T4',822,422,682,2],['P05',1284,455,590,5.8]]
  ];
  const focus={};
  sequences.forEach((row,r)=>row.forEach(([key,x,y,h,a],j)=>{focus[key]={r,j,x,y,h,a,mid:1.55+3*r+(j-(row.length-1)/2)*.095}}));
  function rowHeight(row,width,gap){
    return (width-gap*(row.length-1))/row.reduce((a,k)=>a+size(k),0);
  }
  function rowLayout(out,row,y,width,gap,noise) {
    const h=rowHeight(row,width,gap);let x=cx-width*.5;
    row.forEach((k,i)=>{
      const w=h*size(k);
      out[k]={x:x+w/2,y:y+h/2+Math.cos(i*21+y)*noise,h,a:noise*Math.sin(i*17+y)};
      x+=w+gap;
    });
    return h;
  }
  function layouts(){
    const spread={},wall={};
    const full=grid.reduce((v,l)=>v+rowHeight(l,1516,13),0)+3*13;
    let y=(H-full)/2;
    grid.forEach(r=>{y+=rowLayout(spread,r,y,1516,13,.63)+13});
    rowLayout(wall,finalRows[0],29,1523,11,1.25);
    rowLayout(wall,finalRows[1],871-rowHeight(finalRows[1],1523,11),1523,11,1.2);
    const sides=['P01 P07 P27','P30 P10 P12','T1 T2 T3','T4 T5 T6'];
    sides.forEach((column,j)=>column.split(' ').forEach((k,i)=>{
      const h=161,x=[109.5,248,1352,1490.5][j];
      wall[k]={x,y:275+i*175+Math.sin(i*14+j*7),h,a:1.25*Math.sin(i*3+j*5)};
    }));
    const mainH=493,span=mainH*(size('P29')+size('P11'))+20;
    wall.P29={x:cx-span/2+mainH*size('P29')/2,y:449,h:mainH,a:-1.3};
    wall.P11={x:cx+span/2-mainH*size('P11')/2,y:450,h:mainH,a:1.6};
    return [spread,wall];
  }
  function build(el) {
    el.classList.add('mosaic');
    el.innerHTML='<div class="zm-base"></div><div class="zm-shadows"></div><div class="zm-scene"></div><div class="zm-light"></div><canvas class="zm-motes" width="1280" height="720" aria-hidden="true"></canvas><div class="zm-vignette"></div>';
    const label=q=>el.querySelector(q),base=label('.zm-base'),stage=label('.zm-scene'),light=label('.zm-light');
    base.style.backgroundImage='url("'+media.desk+'")';
    const [sheet,wall]=layouts();
    const cards=grid.flat().map((id,index)=>{
      const card=document.createElement('div');card.className='zm-print';card.dataset.print=id;
      const photo=new Image();photo.alt='';photo.draggable=false;photo.src=media[id];
      const clip=document.createElement('div');clip.className='zm-clip';
      const gleam=document.createElement('div');gleam.className='zm-gleam';
      const shade=document.createElement('div');shade.className='zm-tint';
      const width=600*size(id);
      card.style.width=units(width);card.style.height=units(600);
      card.append(photo,gleam,clip,shade);stage.appendChild(card);
      const gridPos=sheet[id],end=wall[id];
      const k0=Math.sin(index*923.38),k1=Math.sin(index*3.7318),k2=Math.cos(index*44.26);
      const side=(gridPos.x<800?-1:1);
      const shadow={x:gridPos.x+side*(70+36*k1),y:450+(gridPos.y-450)*1.02+29*k0,h:gridPos.h*(.94+.16*k1),a:14*k2,z:-563-141*k0};
      const center=id==='P29'||id==='P11';
      return {card,clip,shade,gleam,id,index,gridPos,end,f:focus[id],k0,k1,k2,side,shadow,center,hidden:false,alpha:-1};
    });
    const particles=Array.from({length:126},(_,i)=>[Math.sin(37.73*i+.9)*800+800,(i*137)%900,Math.sin(87.4*i)*.5+.5,i*9.7]);
    const paint=label('canvas.zm-motes').getContext('2d');
    paint.scale(.8,.8);
    return {el,base,stage,light,particles,paint,cards,raf:0,startTime:0,finished:false,lastDust:-100,lastPhase:null};
  }
  function motes(s,t,gather) {
    if(t-s.lastDust<.038&&t>=s.lastDust&&t!==26)return;
    s.lastDust=t;
    const g=s.paint;
    g.clearRect(0,0,W,H);
    for(const [x,y,d,k] of s.particles){
      const a=x+(18+19*d)*Math.sin(k+t*.38)+44*Math.sin(.39*t)*d;
      const b=(y+H-t*(8+17*d))%H;
      const blur=d>.934,r=blur?5.2+9*(d-.934):.68+1.9*d*d;
      g.globalAlpha=(blur?.082:.13+.26*d)*(.42+.58*Math.pow(Math.cos(k+t*.65),2))*(1-gather*.55);
      if(blur){
        const glow=g.createRadialGradient(a,b,0,a,b,3.2*r);
        glow.addColorStop(0,'#fffacb');glow.addColorStop(.35,'#ffd88c');glow.addColorStop(1,'#ffbd6900');
        g.fillStyle=glow;g.fillRect(a-r*3.2,b-r*3.2,r*6.4,r*6.4);
      }else{
        g.fillStyle='#ffebae';g.beginPath();g.arc(a,b,r,0,pi*2);g.fill();
      }
    }
    g.globalAlpha=1;
  }
  function pose(item,x,y,z,h,a,rx,ry,opacity,glance) {
    const {card,gleam}=item;
    if(opacity<=.001){
      if(!item.hidden){card.style.visibility='hidden';item.hidden=true}
      return;
    }
    if(item.hidden){item.hidden=false;card.style.visibility='visible'}
    const depth=(D-z)/D;
    const scale=depth*h/600;
    card.style.transform='translate3d('+units((x-800)*depth)+','+units((y-450)*depth)+','+units(z)+') translate(-50%,-50%) rotateZ('+fmt(a)+'deg) rotateY('+fmt(ry)+'deg) rotateX('+fmt(rx)+'deg) scale('+scale.toFixed(5)+')';
    if(item.alpha!==opacity){
      card.style.opacity=Math.min(1,opacity*3.4).toFixed(3);
      item.shade.style.opacity=fmt((1-opacity)*.9);
      item.alpha=opacity;
    }
    if(glance>.001||item.shine){gleam.style.opacity=glance.toFixed(3);item.shine=glance>.001}
  }
  function frame(s,t) {
    const gather=between(17.57,21.6,t),pan=between(21.85,25.6,t);
    const cameraX=8*Math.sin(.61*t),cameraY=4*Math.cos(.53*t);
    const baseScale=1.116-.078*gather-.021*pan;
    s.base.style.transform='translate('+units(-cameraX*1.4)+','+units(-cameraY*1.6)+') scale('+fmt(baseScale)+')';
    const glow=Math.pow(Math.max(0,Math.sin(t*.38+.2)),4);
    s.light.style.opacity=fmt(.4+.35*glow+.25*pan);
    s.light.style.transform='translateX('+fmt(11*Math.cos(t*.32))+'%)';
    motes(s,t,gather);
    for(const item of s.cards) {
      const {f,gridPos:q,shadow:b,end:e,k0,k1,k2}=item;
      // Nearer planes have stronger parallax and roll. The paper always keeps its own proportions.
      const arrive=between(17.54+item.index*.038+.28*k1,20.08+item.index*.042+.25*k1,t);
      const finish=between(21.80+.52*(k2+1)/2,24.25+.43*(k1+1)+ (item.center?.77:0),t);
      const hold=1-arrive;
      const bgT=t*.58+k0*19;
      let x=b.x+cameraX*2+17*Math.cos(bgT), y=b.y+cameraY*3+13*Math.sin(bgT*1.23);
      let h=b.h,a=b.a+Math.sin(bgT)*2.3,z=b.z,rx=k1*12,ry=k2*8,alpha=.29+.08*k0,glance=0,clip=0;
      if(f&&t<21.4){
        const d=t-f.mid, lead=between(-2.26,-.97,d);
        const exit=f.r===5 ? between(1.00,4.63,d) : between(.93,2.38,d);
        const live=lead*(1-exit);
        if(live>.0002){
          const dx=f.x<735?-1:f.x>868?1:((f.r%2)?-1:1);
          const near=d>0&&f.r<5;
          const side=near?dx:((f.r%2)?1:-1);
          const approach=1-lead;
          const rise=near?exit:0;
          const swing=Math.sin(1.83*d+.88*f.j);
          const twist=(f.r%2===0?-1:1);
          const span=(((f.r%2===0?1:-1)*d*16)+cameraX*.7);
          const march=(approach*.56+rise*1.12);
          const show=near?1-between(.33,.98,exit):lead;
          const weight=near?1:Math.min(1,1.5*lead);
          x=mix(x,f.x+span+side*930*march+22*k1*rise,weight);
          y=mix(y,f.y+7*swing+cameraY+approach*117*k0+rise*200*k2,weight);
          h=mix(h,f.h*(1+.033*d-.37*approach+.56*rise),weight);
          a=mix(a,f.a+swing*1.34+side*approach*15+rise*dx*13,weight);
          z=mix(z,65+43*d+22*k2+rise*436,weight);
          rx=mix(rx,-1.9+2.2*Math.sin(bgT)-13*approach+rise*21*k2,weight);
          ry=mix(ry,twist*2.3*Math.sin(bgT*.69)+16*approach+rise*23*side,weight);
          alpha=near?show:mix(alpha,1,lead);
          glance=.19*Math.pow(Math.max(0,Math.cos((d+.91)*1.85)),7);
          clip=live*hold;
        }
        if(d>=2.34&&f.r<5)alpha=(.29+.08*k0)*between(2.38,3.48,d);
      }
      if(t>=17.5){
        const settle=Math.sin(arrive*pi);
        x=mix(x,q.x,arrive)+k1*settle*44;
        y=mix(y,q.y,arrive)+k2*settle*47;
        z=mix(z,-3+k1*2,arrive)+settle*85;
        a=mix(a,q.a,arrive)+settle*k0*10;
        h=mix(h,q.h,arrive);
        rx=rx*hold+settle*5*k0;
        ry=ry*hold+settle*9*k2;
        alpha=mix(alpha,1,arrive);
        glance+=.25*Math.pow(settle,5);
      }
      if(finish>0){
        const lift=Math.sin(pi*finish);
        x=mix(x,e.x,finish);
        y=mix(y,e.y,finish)+lift*k2*(item.center?28:12);
        z=mix(z,item.center?128:0,finish)+lift*(item.center?218:10);
        h=mix(h,e.h,finish)*(1+lift*(item.center?.068:0));
        a=mix(a,e.a,finish)+lift*k1*(item.center?4.5:1);
        rx=mix(rx,0,finish)+lift*(item.center?6:2)*k1;
        ry=mix(ry,0,finish)+lift*(item.center?8:3)*k2;
        alpha=1-finish*(item.center?0:.16);
        glance+=item.center?.24*Math.pow(lift,5):0;
      }
      if(clip>.001||item.hasClip){item.clip.style.opacity=fmt(clip);item.hasClip=clip>.001}
      pose(item,x,y,z,h,a,rx,ry,alpha,glance);
    }
  }
  function stop(el) {
    const s=el?cache.get(el):active;if(!s)return;
    cancelAnimationFrame(s.raf);s.raf=0;if(active===s)active=null;
  }
  function finish(el){
    const s=el?(cache.get(el)||build(el)):active;
    if(!s||s.finished)return;
    cache.set(s.el,s);stop(s.el);
    frame(s,26);s.finished=true;
    s.el.dispatchEvent(new CustomEvent('mosaicend',{bubbles:true}));
  }
  function start(el){
    if(!el)return;
    stop();
    const s=cache.get(el)||build(el);
    cache.set(el,s);active=s;s.finished=false;s.lastDust=-100;
    if(smallMotion()){finish(el);return}
    s.startTime=performance.now();frame(s,0);
    const tick=now=>{
      if(active!==s||!s.el.isConnected){stop(el);return}
      const t=Math.max(0,(now-s.startTime)/1000);
      if(t>=26){finish(el);return}
      frame(s,t);s.raf=requestAnimationFrame(tick);
    };
    s.raf=requestAnimationFrame(tick);
  }
  window.ZMosaic=Object.freeze({start,stop,finish});
})();
