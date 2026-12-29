
const cinematography=(()=>{
 const rand=(a,b)=>a+(b-a)*Math.random(),starlets=Array.from({length:161},()=>[rand(659,1299),rand(0,558),rand(0,6.28),rand(.15,1)]),
 dust=Array.from({length:85},()=>[rand(0,1280),rand(0,760),rand(.4,2.1),rand(0,6.28)])
 const flow=Array.from({length:64},(_,i)=>[i*Math.PI*2/64+rand(-.1,.1),rand(.23,1),rand(.7,1.18)])
 const light=(x,y,r,col='255,210,137',str=1,flare=0)=>{
 ctx.save();ctx.translate(x,y)
 const grad=ctx.createRadialGradient(0,0,0,0,0,r)
 for(const [w,a] of [[0,.88],[.08,.7],[.19,.41],[.43,.15],[.79,.03],[1,0]])grad.addColorStop(w,'rgba('+col+','+(a*str)+')')
 ctx.fillStyle=grad;ctx.fillRect(-r,-r,r*2,r*2)
 if(flare&&str>.09){
 ctx.fillStyle='rgba(255,246,204,'+str*.78+')';ctx.rotate(.11)
 for(let j=0;j<4;j++){ctx.rotate(Math.PI/2);ctx.beginPath();ctx.moveTo(-r*.038,0);ctx.lineTo(0,(j%2?.72:1.9)*flare*r);ctx.lineTo(r*.038,0);ctx.closePath();ctx.fill()}
 }
 ctx.restore()
 }
 function vapor(x,y,t,h,w){
 ctx.save();ctx.translate(x,y)
 for(let i=0;i<19;i++){
 let k=i*.16+1.5*t
 ctx.beginPath()
 for(let n=0;n<=50;n++){
 let u=n/50,z=(.13+u)*w,dx=(Math.cos(u*9.1-k)*.37+Math.cos(u*16.5-t*1.9+i*.032)*.39+Math.sin(u*4.1-t*1.47))*z
 ctx.lineTo(dx+u*w*.31+Math.cos(i*2)*6,-u*h)
 }
 ctx.lineWidth=rand(1.2,2.8)
 const tone=ctx.createLinearGradient(0,0,0,-h)
 tone.addColorStop(0,'rgba(255,249,237,0)');tone.addColorStop(.23,'rgba(255,235,213,.029)');tone.addColorStop(.7,'rgba(252,242,232,.012)');tone.addColorStop(1,'rgba(255,255,255,0)')
 ctx.strokeStyle=tone;ctx.stroke()
 }
 ctx.restore()
 }
 function shells(x,y,t,k=0){
 if(t<-.69||t>2.3)return
 ctx.save();ctx.translate(x,y)
 if(t<0){light(-t*12,t*t*460,8,'255,213,151',.82,.8);ctx.restore();return}
 const d=1-Math.exp(-t*2.67)
 if(t<.31)light(0,0,52,'255,200,128',1-t/.31,1.3)
 const r=100*d
 for(const [a,b,l] of flow){
 let o=Math.max(0,(1-t/(2*l)))*(.69+.29*Math.cos((a+t)*19))
 if(o<.021)continue
 let p=b*r,dx=Math.cos(a)*p,dy=Math.sin(a)*p
 ctx.strokeStyle='rgba('+(k?'181,220,235':'255,203,117')+','+o*.88+')';ctx.lineWidth=1.5*b
 const m=.75+.23*d
 ctx.beginPath();ctx.moveTo(dx*m,dy*m+18*t*t);ctx.lineTo(dx,dy+22*t*t);ctx.stroke()
 ctx.fillStyle='rgba(255,247,213,'+o+')';ctx.fillRect(dx-1,dy+22*t*t-1,1.6,1.6)
 }
 ctx.restore()
 }
 function windowScene(t){
 ctx.save();ctx.beginPath()
 ctx.rect(665,0,42,434);ctx.rect(757,36,222,404);ctx.rect(1023,0,125,243);ctx.rect(1130,247,18,196);ctx.rect(1173,0,85,440);ctx.clip()
 for(const [x,y,k,z] of starlets){
 const X=x+14*Math.sin(k+t*.82)+11*t%48-24,Y=(y+t*(23+39*z))%531
 ctx.fillStyle='rgba(249,251,255,'+z*.73+')';ctx.beginPath();ctx.arc(X,Y,z*1.89,0,Math.PI*2);ctx.fill()
 }
 for(let j=0;j<3;j++)shells([846,1091,927][j],[126,160,113][j],t%22-[3.25,4.2,15.8][j],j===1)
 ctx.restore()
 vapor(778,496,t,151,31)
 const p=(.5+.5*Math.sin(t*1.28))**7
 light(874,236,69,'255,207,129',.2+.17*p)
 light(1022,258,23,'255,217,144',p*.84,1.3)
 light(1100,582,31,'255,210,155',.41*(.5+.5*Math.cos(t*1.7))**3,1.4)
 for(let [x,y,k] of [[1204,161,3],[1267,323,2],[1245,270,5],[1264,35,6],[1236,166,9],[1228,375,12],[1264,437,16]]){
 light(x,y,19+6*Math.sin(t+k),'255,187,99',.23+.59*(.5+.5*Math.sin(t*1.49+k))**3,.76)
 }
 }
 function scatter(t,w=1){
 ctx.save()
 for(let [x,y,z,r] of dust){
 x+=Math.cos(t*.55+r)*25
 if(x>640&&x<1080&&info().mode==='winner')continue
 y=((y-t*z*6)%760+760)%760-21
 let a=(.54+.46*Math.cos(t+r))**2
 ctx.fillStyle='rgba(255,222,156,'+Math.min(1,a*.53*w)+')'
 ctx.beginPath();ctx.arc(x,y,z*.67,0,Math.PI*2);ctx.fill()
 if(a>.88&&z>1.16)light(x,y,z*6,'255,202,120',a*.25*w,.45)
 }
 ctx.restore()
 }
 function shoot(t){
 const s=info(),a=pos(),b=s.bg==='studio',aw=s.bg===2||s.mode==='gift'||s.type==='hold',n=s.type
 if(!(b||aw||n==='box'||n==='car'&&phase===3||s.mode==='rail'||n==='outro'||n==='quiz'))return false
 ctx.save();ctx.scale(1.25,1.25);ctx.globalCompositeOperation='lighter'
 if(b)windowScene(t*.001)
 if(n==='box'){light(912,196,98,'255,201,127',.08+.03*Math.sin(a*1.55));light(1117,86,24,'255,230,170',.55*(.5+.5*Math.cos(a*1.74))**5,1.3)}
 if(s.mode==='rail'){light(1149,459,69,'255,193,100',.38+.11*Math.sin(a*1.9));scatter(a,.48)}
 if(n==='car'&&phase===3){scatter(a,.75);light(890,185,22,'255,230,190',.67*(.5+.5*Math.cos(a*1.7))**6,1.3)}
 if(n==='quiz'&&!phase){light(952,209,45,'255,154,82',.14+.11*Math.cos(a*4))}
 if(aw){scatter(a,s.mode==='gift'?Math.min(1,a/2):.85);if(s.mode==='gift'&&a>2)light(954,658,27,'255,213,142',.71*(.5+.5*Math.sin(a*1.25))**6,1)}
 if(n==='outro'){shells(253,125,(a-12)%15-1);shells(390,139,(a-12)%15-1.7,1)}
 ctx.restore()
 return true
 }
 return shoot
})()

