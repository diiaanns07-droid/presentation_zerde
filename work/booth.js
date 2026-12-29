// The room's photographer takes the shot. This is a drawn camera only.
const ZBooth=(()=>{
 let frame=0,el,canvas,startAt=-1
 function stop(){
  TVClock.stop(frame);frame=0;canvas?.remove();el?.classList.remove('fitted');canvas=el=null;startAt=-1
 }
 function start(root,getTime){
  stop()
  if(reduced||!window.ZLeica||info().orig!==71)return
  el=root;canvas=document.createElement('canvas');canvas.width=520;canvas.height=335;canvas.className='cameraProp'
  canvas.setAttribute('aria-hidden','true');el.append(canvas);el.classList.add('fitted')
  let prev=-1
  function tick(){
   const now=getTime(),t=startAt<0?Math.min(now,12.95):Math.min(28,13+now-startAt)
   if(t-prev>=.024||t<prev||t===28){
    try{window.ZLeica.draw(canvas,t);prev=t}catch(e){stop();return}
   }
   if(t<28)frame=TVClock.frame(tick)
  }
  tick()
 }
 function expose(){if(el)startAt=pos()}
 return {start,expose,stop}
})()

// The medal lands over the bottom corner, leaving the face and the award title clear.
const ZHonor=(()=>{
 let frame=0,wrap=null
 function stop(){
  TVClock.stop(frame);frame=0
  wrap?.remove();wrap=null
 }
 function start(root,id,clock){
  stop()
  if(!window.ZMedal)return
  const place={62:3,65:2,68:1}[id]
  if(!place)return
  wrap=document.createElement('div')
  wrap.className='badgeFlight';wrap.setAttribute('aria-hidden','true')
  wrap.innerHTML='<canvas width="360" height="392"></canvas><div class="sparkCore"></div>'
  root.append(wrap)
  const canvas=wrap.firstChild,star=wrap.lastChild
  const offset=id===68?3.14:.75,clamp=n=>Math.max(0,Math.min(1,n))
  let last=-9,landed=false
  function tick(){
   const dt=clock()-offset,t=reduced?5.2:Math.min(12,Math.max(0,dt))
   if(t!==last&&(last<0||t<last||t-last>=1/50||t===12)){
    try{window.ZMedal.draw(canvas,t,place)}catch{stop();return}
    last=t
    const h=clamp(t/2.25),rest=clamp((t-2.25)/.81),arc=Math.sin(Math.PI*h)
    const x=(1-h)**2*95-17*arc,y=65*(1-h)-69*arc-6*Math.abs(Math.sin(rest*2*Math.PI))*(1-rest)**2
    const size=.61+.39*(1-(1-h)**4)+.43*arc+.04*Math.sin(rest*2*Math.PI)*(1-rest)
    wrap.style.opacity=clamp(t*3.5)
    wrap.style.transform='translate('+x+'%,'+y+'%) rotate('+((1-h)*-44+12*arc)+'deg) scale('+size+')'
    const glint=(at,p)=>Math.exp(-(((t-at)/p)**2))
    const c=glint(2.39,.16)+glint(6.1,.24)+glint(10.3,.22)
    star.style.opacity=c
    star.style.transform='scale('+(.28+1.16*c)+') rotate('+(122*t)+'deg)'
    if(!reduced&&!landed&&t>=2.25){landed=true;if(t<2.41)Foley('tap')}
   }
   if(!reduced&&t<12)frame=TVClock.frame(tick)
  }
  tick()
 }
 return {start,stop}
})()

// A photographer in the room gets a visual count after the spoken invitation.
// The moving corners, lens and shutter are drawings. There is no media input.
const ZShot=(()=>{
 let plate=null,frame=0
 const {PI,max,min,cos,sin,exp}=Math,tau=PI*2,bound=t=>max(0,min(1,t))
 function stop(){TVClock.stop(frame);plate?.remove();plate=null;frame=0}
 function queue(root,id){
  const at={63:variant==='cat'?27.5:26.7,66:30.4,69:variant==='cat'?40.38:39.62}[id]
  if(!autoRun||!at||reduced||pos()>at+3.16)return
  timed(()=>{
   if(!autoRun||id===69&&phase<3)return
   plate=document.createElement('canvas')
   plate.className='photo-count';plate.width=1600;plate.height=900;plate.setAttribute('aria-hidden','true')
   plate.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9'
   root.append(plate)
   const g=plate.getContext('2d')
   if(!g){stop();return}
   const gold=g.createLinearGradient(-36,-65,45,65)
   ;['#ab5f20','#fbdc92','#fffdec','#ae6c2e','#ffe5a7'].forEach((s,i)=>gold.addColorStop(i/4,s))
   const rim=g.createRadialGradient(-7,-14,3,0,0,58)
   ;['#522037','#210f21','#160611','#1e1412','#8c512a'].forEach((s,i)=>rim.addColorStop(i/4,s))
   function circle(r,color,w=0,a=0,b=tau){
    g.beginPath();g.arc(0,0,r,a,b)
    if(w){g.strokeStyle=color;g.lineWidth=w;g.stroke()}
    else{g.fillStyle=color;g.fill()}
   }
   let last=-4,index=-2
   function paint(){
    const t=pos()-at
    if(!autoRun||t>4.54){stop();return}
    frame=TVClock.frame(paint)
    if(t-last<.025)return
    last=t
    const beat=Math.floor(t),k=t-beat,focus=bound(1.15*(t+1.12)),fade=bound((4.5-t)/.73)
    const shot=t>=3?exp(-6.5*(t-3)):0
    if(beat!==index&&beat>=0&&beat<=3){
      if(beat===3){Foley('shutter');burst(46)}else Foley('time')
      index=beat
    }
    g.clearRect(0,0,1600,900)
    const p=focus*focus*(3-2*focus)
    for(let i=0;i<4;i++){
     g.save()
     g.translate(i&1?1600:0,i&2?900:0);g.scale(i&1?-1:1,i&2?-1:1)
     g.translate(37,37);g.globalAlpha=.91*p*fade
     g.strokeStyle='#fff3cb';g.shadowColor='#904415';g.shadowBlur=5;g.lineCap='round'
     g.beginPath();g.moveTo(111*p,0);g.lineTo(19,0);g.quadraticCurveTo(0,0,0,19);g.lineTo(0,111*p);g.lineWidth=3.4;g.stroke()
     g.shadowBlur=0;g.strokeStyle='#fbd693';g.lineWidth=1.25;g.beginPath()
     for(let j=0;j<12*p;j++){const x=j*7+28,d=j%5===0?9:4;g.moveTo(x,7);g.lineTo(x,7+d);g.moveTo(7,x);g.lineTo(7+d,x)}
     g.stroke();g.restore()
    }
    if(shot){g.fillStyle='rgba(255,235,192,'+shot*.27+')';g.fillRect(0,0,1600,900)}
    g.save();g.translate(800,759+108*(1-p));g.globalAlpha=p*fade
    const size=.83+.17*p+(t>=0&&t<3?.075*exp(-5*k)*sin(13*k):0)
    g.scale(size,size);g.shadowColor='#130400bb';g.shadowBlur=18
    circle(61,rim);g.shadowBlur=0;circle(61.5,gold,3.7)
    circle(53,'#d9c3a0',1.4)
    for(let i=0;i<60;i++){
      const w=i%5===0?6:2
      g.beginPath();g.moveTo(0,-59);g.lineTo(0,-59+w);g.lineWidth=1.5;g.strokeStyle='#f5dea5';g.stroke();g.rotate(tau/60)
    }
    const pulse=t>=0&&t<3?sin(k*PI)**8:0
    circle(66,'#fff3d1',3.1,-PI/2,-PI/2+tau*bound((3-t)/3))
    g.save();circle(50,'#25172b');g.clip();g.rotate(.27*t)
    const iris=40-pulse*3-34*shot
    for(let i=0;i<9;i++){
     g.rotate(tau/9);g.beginPath();g.moveTo(iris,-iris*.38);g.lineTo(iris,51);g.lineTo(-21,57);g.lineTo(iris*.76,iris*.27)
     g.fillStyle=i%2===0?'#624055':'#765466';g.fill()
    }
    g.restore()
    if(t<0||t>=3){
     g.strokeStyle='#ffedc9';g.fillStyle='#ffedc9';g.lineWidth=4.3
     g.beginPath();g.roundRect(-26,-14,52,33,5);g.stroke()
     g.fillRect(-12,-20,24,5);circle(10,'#ffedc9',3.3);g.fillRect(17,-8,4,4)
    }else{
     g.font='bold 61px Georgia';g.fillStyle='#fff1cd';g.textAlign='center'
     g.fillText(3-beat,0,20)
    }
    g.restore()
   }
   paint()
  },at-1.12)
 }
 return {queue,stop}
})()
