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
