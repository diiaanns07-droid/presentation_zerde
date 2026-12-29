// Рақмет! Gold lettering under the photograph, written in presentation time.
const ZPen=(()=>{
 const script=[
  "M17 56 C5 54 14 17 97 14 C181 10 141 79 75 68 C60 66 80 52 107 57",
  "M98 29 C82 41 74 117 36 124 C6 130 8 104 29 102",
  "M72 113 Q94 109 109 88",
  "M150 70 C142 47 105 74 106 99 C107 127 144 89 153 61 C149 72 129 127 165 99 Q178 88 184 75",
  "M192 61 Q186 79 173 111",
  "M184 84 C205 82 207 59 225 59 C239 59 225 82 202 82 C221 85 200 118 229 104 Q223 118 220 127",
  "M229 104 Q244 85 255 59 L264 97 Q278 77 298 59 C289 76 270 138 313 87",
  "M305 89 C336 88 353 57 335 59 C313 60 294 110 320 110 Q338 109 356 84",
  "M351 90 Q361 80 367 61 Q362 83 350 110 C362 86 389 49 395 65 Q397 68 383 109 C390 89 423 41 424 65 C425 78 400 126 436 99 L444 90",
  "M488 17 C475 31 463 61 453 86",
  "M446 106 q-3 3 -2 5 q7 1 7 -6 q0 -4 -5 1",
  "M89 146 Q204 129 361 127 C477 125 509 153 459 149 Q449 147 458 141"
]
 let frame=0,layer=null
 function stop(){
   TVClock.stop(frame);frame=0;layer?.remove();layer=null
 }
 function start(root,clock){
   stop()
   const startAt=variant==='air'?9.3:variant==='cat'?7.75:8
   timed(()=>{
     if(!root.classList.contains('on'))return
     function paper(){
       const c=document.createElement('canvas')
       c.width=1112;c.height=384
       const g=c.getContext('2d')
       g.scale(2,2);g.translate(23,12)
       return g
     }
     const out=paper(),ink=paper(),shine=paper()
     layer=out.canvas;layer.className='thankInk';layer.setAttribute('aria-hidden','true')
     layer.style.cssText='position:absolute;z-index:8;pointer-events:none;width:29%;height:auto;top:68.3%;left:3.8%;transform:rotate(-3.5deg)'
     root.append(layer)
     const gold=ink.createLinearGradient(36,80,445,140)
     ;['#efb559','#fff3bd','#ffaa4d','#ffe5a1','#fff7da','#fbc96d','#ffdd95'].forEach((c,i)=>gold.addColorStop(i/6,c))
     ink.lineCap='round';ink.lineJoin='round'
     let now=0,seed=81
     const dots=[],samples=[],rand=()=>(seed=seed*16807%2147483647)/2147483647
     for(const [idx,d] of script.entries()){
       const path=document.createElementNS('http://www.w3.org/2000/svg','path')
       path.setAttribute('d',d)
       const length=path.getTotalLength(),parts=Math.max(2,Math.ceil(length/2.2))
       let last=path.getPointAtLength(0)
       const line=idx===11,period=length/(line?715:362)*(.83+rand()*.25)
       for(let k=1;k<=parts;k++){
         const pt=path.getPointAtLength(k*length/parts),dy=pt.y-last.y
         const width=(line?1.9:idx===10?5.7:3.25+Math.max(-1,dy)*1.53)*(.83+.17*Math.sin(Math.PI*k/parts))
         const at=now+period*(k/parts)
         samples.push({from:last,to:pt,width,at})
         if(rand()<.165)dots.push({x:pt.x,y:pt.y,dx:rand()*54-27,dy:-rand()*37,r:.4+rand()*1.6,at})
         last=pt
       }
       now+=period+(idx===10 ? .22 : .055)
     }
     function star(g,x,y,r,opacity){
       g.save();g.translate(x,y);g.globalAlpha=opacity
       const c=g.createRadialGradient(0,0,.03,0,0,r)
       c.addColorStop(0,'#fff9e5');c.addColorStop(.14,'#ffeabc');c.addColorStop(.32,'rgba(255,181,72,.54)');c.addColorStop(1,'rgba(255,176,57,0)')
       g.fillStyle=c;g.fillRect(-r,-r,r*2,r*2)
       g.beginPath()
       for(let a=0;a<8;a++){
         const f=a*Math.PI/4,h=(a%2 ? .09 : a%4 ? .81 : 1)*r
         g.lineTo(Math.cos(f)*h,Math.sin(f)*h)
       }
       g.closePath();g.fillStyle='#fff9e1';g.fill()
       g.restore()
     }
     function stroke({from:a,to:b,width:w}){
       ink.beginPath();ink.moveTo(a.x,a.y);ink.lineTo(b.x,b.y)
       ink.lineWidth=w+1.45;ink.strokeStyle='#b47429';ink.stroke()
       ink.lineWidth=w;ink.strokeStyle=gold;ink.stroke()
     }
     let n=0,previous=-2
     function draw(){
       const elapsed=reduced?20:clock()-startAt,t=elapsed*now/6.35
       if(elapsed<9.7)frame=TVClock.frame(draw)
       if(elapsed-previous<.019&&elapsed<9.7)return
       previous=elapsed
       const begin=n
       while(n<samples.length&&samples[n].at<=t)stroke(samples[n++])
       out.clearRect(-23,-12,556,192)
       out.drawImage(ink.canvas,-23,-12,556,192)
       if(n&&elapsed<=7.48){
         for(const a of dots){
           const age=6.35*(t-a.at)/now
           if(age<0||age>1)continue
           out.globalAlpha=(1-age)**2
           out.beginPath();out.arc(a.x+age*a.dx,a.y+a.dy*age+22*age*age,a.r,0,Math.PI*2)
           out.fillStyle='#ffe99d';out.fill()
         }
         out.globalAlpha=1
         if(begin!==n){
           const tip=samples[n-1].to
           star(out,tip.x,tip.y,16+4*Math.sin(t*13),.95)
         }
       }
       if(elapsed>7.32&&elapsed<9.55){
         const x=(elapsed-7.32)/2.23*732-103
         shine.globalCompositeOperation='source-over';shine.clearRect(-23,-12,556,192)
         shine.drawImage(ink.canvas,-23,-12,556,192)
         shine.globalCompositeOperation='source-in'
         const gloss=shine.createLinearGradient(x-63,18,x+44,49)
         ;['#ffe09100','#fff3d180','#ffffff','#fffaeb35','#ffe69400'].forEach((c,i)=>gloss.addColorStop(i/4,c))
         shine.fillStyle=gloss;shine.fillRect(-23,-12,556,192);out.drawImage(shine.canvas,-23,-12,556,192)
       }
     }
     draw()
   },Math.max(0,startAt-.18))
 }
 return {start,stop}
})()
