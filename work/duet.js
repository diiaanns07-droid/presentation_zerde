/* A tabletop revue. x,y,z in stage pixels. Cook once and share textured sprites. */
const ZDuet=(()=>{
 const {sin,cos,PI,exp,pow,min,max,abs,sqrt}=Math, tau=PI*2
 const clamp=t=>min(1,max(0,t)), mix=(a,b,x)=>a+(b-a)*x
 const ramp=(a,b,v)=>{let u=clamp((v-a)/(b-a));return u*u*(3-2*u)}
 const centers=[333,1263], golden=['#ffb731','#ffeda3','#fcd79e','#f1971c','#ffe1b1'], green=['#ffda66','#a9ff9c','#f1e4a5','#84c396','#ffe1b1']
 let frame=0,layer=null,hostEl=null,sprites=null,repaint=null
 function stop(){
  TVClock.stop(frame);frame=0;repaint=null;layer?.remove();layer=null
  if(hostEl){hostEl.classList.remove('hasref');hostEl.querySelectorAll('.warm').forEach(e=>e.classList.remove('warm'))}
  hostEl=null
 }
 function prep(){
  let seed=7789
  const random=()=>((seed=seed*48271%2147483647)/2147483647)
  const make=draw=>{const c=document.createElement('canvas');c.width=c.height=140;const g=c.getContext('2d');g.translate(70,70);draw(g);return c}
  const fruit=m=>make(g=>{
   g.save();g.scale(1,m?.93:1)
   const gr=g.createRadialGradient(-23,-24,2,-9,-2,67)
   const pal=m?['#ffed9d','#ffb221','#f97702','#a42d00','#ec7111']:['#d2ef81','#93bf32','#6e9523','#234813','#71942b']
   ;[0,.3,.67,.86,1].forEach((stop,i)=>gr.addColorStop(stop,pal[i]))
   g.fillStyle=gr;g.beginPath();g.arc(0,0,54,0,tau);g.fill();g.clip()
   for(let j=0;j<(m?1820:280);j++){
    let a=random()*tau,r=54*sqrt(random()),x=cos(a)*r,y=sin(a)*r
    g.fillStyle='rgba(127,40,4,'+(.07+random()*.15)+')';g.fillRect(x,y,1.52,1.7)
    g.fillStyle='rgba(255,251,172,'+(.14+random()*.26)+')';g.fillRect(x,y+.95,.88,1.17)
   }
   g.fillStyle='#fffadd75';g.beginPath();g.ellipse(-23,-32,13,5,-.54,0,tau);g.fill()
   g.restore()
   if(m){
    g.fillStyle='#43470b';g.fillRect(-2,-54,5,8)
    const leaf=g.createLinearGradient(-7,-46,0,-66);leaf.addColorStop(0,'#1e430d');leaf.addColorStop(.6,'#4c7d19');leaf.addColorStop(1,'#9cbb2a')
    g.fillStyle=leaf;g.beginPath();g.moveTo(2,-49);g.quadraticCurveTo(20,-69,49,-63);g.quadraticCurveTo(28,-41,2,-49);g.fill()
    g.strokeStyle='#c0d35e88';g.beginPath();g.moveTo(1,-49);g.lineTo(45,-62);g.stroke()
   }
  })
  const glint=make(g=>{
   let grad=g.createRadialGradient(0,0,0,0,0,67)
   grad.addColorStop(0,'#fffcea');grad.addColorStop(.044,'#ffe596');grad.addColorStop(.17,'#ffb34780');grad.addColorStop(.54,'#ffab3822');grad.addColorStop(1,'#ff640000')
   g.fillStyle=grad;g.fillRect(-70,-70,140,140);g.fillStyle='#fff7d7e0'
   for(let i=0;i<4;i++){g.rotate(PI*.5);g.beginPath();g.moveTo(-2.5,0);g.quadraticCurveTo(-.85,-5,0,-48);g.quadraticCurveTo(.85,-5,2.5,0);g.fill()}
  })
  return [fruit(true),fruit(false),glint]
 }
 function start(el,scene,getT){
  stop();hostEl=el
  const isEnd=scene.type==='score', b1=variant==='host'||isEnd?7:6,b2=b1+5,b3=isEnd?16:19
  const h=el.querySelector('.teamtitle'),tagEl=el.querySelector('.tag'),clubs=[...el.querySelectorAll('.club')],center=el.querySelector('.centervs')
  layer=document.createElement('div');layer.className='regatta';layer.setAttribute('aria-hidden','true')
  layer.innerHTML='<canvas width="1600" height="900"></canvas><div class="refShine"></div><div class="refBox">'+img('ref')+'</div><div class="refShine refTop"></div>'
  el.appendChild(layer)
  const g=layer.firstChild.getContext('2d'),ref=layer.querySelector('img'),rings=layer.querySelectorAll('.refShine')
  sprites??=prep()
  let state='',seed=4906,prev=-1
  const r=()=>((seed=seed*16807%2147483647)/2147483647)
  let flourishes=[],sparks=Array.from({length:120},(_,i)=>[r(),r(),r()*tau,r(),r()])
  function toss(start,side,intensity,count){
   for(let i=0;i<count;i++){
    const a=(r()-.5)*1.28,speed=(455+r()*360)*intensity
    const kind=i%10<2?(side?i%2?2:1:0):3
    const z=(r()-.5)*305
    flourishes.push({side,kind,start:start+r()*.41,base:centers[side]+(r()-.5)*188,
     y:(side?338:398)+r()*75,dx:sin(a)*speed,dy:-cos(a)*speed,z,dz:r()*235,angle:r()*tau,spin:(r()-.5)*10,
     size:(kind===0?21:kind===3?6:14)*(.58+r()*.79),color:(side?green:golden)[i%5]})
   }
  }
  for(const side of [0,1]){
   const intro=side*b1
   toss(intro+.38,side,.91,49);toss(intro+2.8,side,.8,29)
   toss(b2+.12,side,.64,19);toss(b3+.3,side,.89,29);toss(b3+2.5,side,.76,22)
  }
  flourishes.sort((a,b)=>a.z-b.z)
  function light(t,side,strength){
   g.save()
   const cx=centers[side], cy=450, sx=cx+(side?120:-120)+sin(t*.7)*94
   const grad=g.createLinearGradient(cx,-5,cx,679)
   const rgb=side?'195,250,156':'255,188,62'
   ;[[0,.04],[.21,.12],[.58,.189],[.93,.05],[1,0]].forEach(([p,v])=>grad.addColorStop(p,'rgba('+rgb+','+v*strength+')'))
   g.fillStyle=grad;g.beginPath();g.moveTo(sx-32,-4);g.lineTo(sx+32,-4);g.lineTo(cx+387,680);g.lineTo(cx-387,680);g.fill()
   g.translate(cx,side?578:603)
   for(let j=0;j<3;j++){
    g.save();g.rotate(.07*sin(t*1.37+side+j));g.scale(1,.21+j*.046)
    const w=271+j*13, a=t*(side?-2:2)+j*.35
    for(let i=0;i<43;i++){
     g.strokeStyle=(side?green:golden)[j];g.globalAlpha=strength*(i/43)**1.8;g.lineWidth=2.2+j;g.beginPath();g.arc(0,0,w,a-2.2+i/20,a-2.2+(i+1.4)/20);g.stroke()
    }
    g.restore()
   }
   for(let i=side;i<sparks.length;i+=2){
    const [q,k,a,v,f]=sparks[i], x=cos(a+t*(.47+v*.6))*(128+192*f),y=60-(q*535+t*(40+62*k))%535
    const s=(.16+.84*((1+sin(t*4+q*29))*.5)**3)*(22+58*v)
    g.globalAlpha=strength*(.5+f*.48)*clamp(-y/52)*clamp((y+470)/92)
    g.drawImage(sprites[2],x-s/2,y-s/2,s,s)
   }
   g.restore()
  }
  function paint(t,l,r,active){
   g.clearRect(0,0,1600,900)
   g.globalCompositeOperation='screen';light(t,0,l);light(t,1,r)
   if(active>0){const s=300*active+(1+sin(t*4))*7
    const grd=g.createRadialGradient(800,473,0,800,473,s);grd.addColorStop(0,'#ffe28a88');grd.addColorStop(.59,'#fe9d252e');grd.addColorStop(1,'#fb7b1500')
    g.fillStyle=grd;g.fillRect(465,135,670,670)
    for(let j=0;j<32;j++){const a=t*.36+j*tau/32,rad=s*(.53+.36*sin(j*29+t*.73)),u=(17+36*(.5+.5*sin(t*2+j)))*active
     g.drawImage(sprites[2],800+rad*cos(a)-u/2,438+rad*sin(a)*1.11-u/2,u,u)}
   }
   g.globalCompositeOperation='source-over'
   for(const o of flourishes){
    let u=t-o.start;if(u<0||u>2.2)continue
    const d=1200/(1200-o.z-o.dz*u),x=800+(o.base-800+o.dx*u)*d,y=450+(o.y-450+o.dy*u+549*u*u)*d
    if(y>705||x<0||x>1600||y<35)continue
    const size=d*o.size,spin=o.angle+u*o.spin
    g.save();g.globalAlpha=ramp(0,.13,u)*(1-ramp(472,687,y))*ramp(44,158,y)*(x>401&&x<1200?ramp(140,212,y):1)
    g.translate(x,y);g.rotate(spin)
    if(o.kind<2)g.drawImage(sprites[o.kind],-size,-size,size*2,size*2)
    else if(o.kind===2){
     g.scale(size/2,size/2);g.fillStyle='#d66215';g.fillRect(-1,-1,2,2);g.fillStyle='#ffa854';g.beginPath();g.moveTo(-1,-1);g.lineTo(-.39,-1.57);g.lineTo(1.61,-1.57);g.lineTo(1,-1);g.fill();g.fillStyle='#9d370c';g.beginPath();g.moveTo(1,-1);g.lineTo(1.61,-1.57);g.lineTo(1.61,.54);g.lineTo(1,1);g.fill()
    }else{const k=sin(spin*2.3+t);g.fillStyle=k>.95?'#fffef3':o.color;g.fillRect(-size,-size*.5*k,size*2,size*k)}
    g.restore()
   }
  }
  function render(){
   const t=getT(),pt=isEnd?points():[0,0],withPoints=pt[0]+pt[1]>0
   const j=t<b1?0:t<b2?1:t<b3?2:3,decided=withPoints&&j>=2,key=j+'/'+pt.join('/')
   let useRef=!withPoints&&t>=b2-.3
   if(state!==key){
    if(isEnd)totals()
    else {
     h.textContent=['Левый стол, как вас зовут?','Правый стол, а вас?','Выберите капитанов','Ладони наготове!'][j]
     tagEl.textContent=['Играют все за столом','Играют все за столом','Один верный ответ — один балл','Дальше играем на слух'][j]
     center.textContent='VS'
    }
    const changed=!state||state.split('/')[0]!==String(j)
    if(!reduced&&changed)h.animate([{opacity:.14,transform:'translateY(-.9cqw)'},{opacity:1,transform:'translateY(0)'}],{duration:420,easing:'ease-out'})
    clubs.forEach((e,i)=>e.classList.toggle('warm',decided?pt[i]===max(...pt):j===i||j===3))
    if(state&&changed&&j>0)Foley(j===2?'shutter':'tap')
    if(decided&&changed&&j===2&&!reduced)burst(105)
    state=key
   }
   const a=useRef?(reduced?1:ramp(b2-.13,b2+.66,t)):0
   el.classList.toggle('hasref',useRef)
   const k=reduced?0:sin(t*2.19),side=t>b3?(t>b3+1.95?1:-1):0
   ref.style.transform='translateY('+((1-a)*108+(.55+k*.55)*a)+'%) rotate('+(a*(k*.9+side*1.32))+'deg)'
   for(const v of rings)v.style.transform='scaleX('+(!useRef?0:reduced?1:ramp(b2-.36,b2+.23,t))+')'
   if(!reduced&&t-prev>=1/50){
    const tone=i=>decided?(pt[i]===max(...pt)?1:.23):.19+.81*(j===3||j===i?1:.06)
    paint(t,tone(0),tone(1),a);prev=t
   }
   return t<scene.len+.15
  }
  function loop(){
   if(render())frame=reduced?TVClock.delay(loop,115):TVClock.frame(loop)
  }
  repaint=()=>{prev=-1;render()}
  loop()
 }
 return {start,stop,refresh:()=>repaint?.()}
})()
