/* Local two-player round. Each physical input wins at most one try. */
(function(){
'use strict';
let active=null;
const names=['Мандарины','Оливье'];
function stop(){if(active){const p=active;active=null;p.destroy()}}
function start(el,notify){
 stop();
 const $=s=>el.querySelector(s);
 const teams=names.map((name,i)=>{
   const side='rc-'+(i?'r':'l'),key=i?'L':'A';
   return '<div class="rc-winpad '+side+'"><div class="rc-name">'+name+'</div><div class="rc-tally"><div class="rc-dot"></div><div class="rc-dot"></div></div></div><div class="rc-ring '+side+'"><span></span></div><button type="button" tabindex="-1" aria-label="'+name+', '+key+'" class="rc-btn '+side+'"><b>'+key+'</b></button>';
 }).join('');
 el.innerHTML='<div class="rc-halo"></div><div class="rc-sun"></div><div class="rc-head" aria-live="polite"><div class="rc-title"></div><div class="rc-sub"></div></div><div class="rc-fir"><img alt="" draggable="false"></div><div class="rc-bed"><canvas class="rc-fx" width="1600" height="900"></canvas></div><canvas class="rc-shine"></canvas>'+teams+'<div class="rc-floor"></div>';
 $('.rc-fir img').src=media.tree;
 const keys=Array.from(el.querySelectorAll('.rc-btn')),discs=Array.from(el.querySelectorAll('.rc-ring')),teamsUI=Array.from(el.querySelectorAll('.rc-name')),stars=Array.from(el.querySelectorAll('.rc-dot'));
 let state='ready',waitId=0,rafId=0,signal=0,lightAt=0,alive=true,shot=[0,0],wins=[0,0],burstList=[],last=0;
 const effect=$('.rc-fx'),fx=effect.getContext('2d'),title=$('.rc-title'),detail=$('.rc-sub'),footer=$('.rc-floor');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let render=null;try{render=makeKeys($('.rc-shine'));if(render)el.classList.add('rc-webgl')}catch(e){}
 function mark(tag,winner,headline,body,status){
   state=tag;el.dataset.race=tag;title.textContent=headline;detail.textContent=body;footer.textContent=status;
   if(typeof notify==='function')notify(tag,winner)
 }
 function ready(){el.classList.remove('rc-light');mark('ready',-1,'Зажги ёлку','Нажмите свою кнопку, как только загорится ёлка. Побеждает самый быстрый.','Играем до двух побед')}
 function advance(){
   if(!alive||(state!=='ready'&&state!=='round'))return false;
   lightAt=0;burstList=[];el.classList.remove('rc-light');stillRendered=false;
   shot=[0,0];teamsUI.forEach(t=>t.classList.remove('rc-mark'));discs.forEach(t=>t.classList.remove('rc-victor'));
   mark('waiting',-1,'Внимание…','Дождитесь огней. Нажмёте раньше — раунд выиграют соперники.','Раунд '+(1+wins[0]+wins[1])+' из 3');
   waitId=setTimeout(()=>{
    if(state!=='waiting'||!alive)return;
    waitId=0;
    function reveal(t){
     if(!alive||state!=='waiting')return;
     if(document.hidden){waitId=setTimeout(()=>requestAnimationFrame(reveal),380);return}
     el.classList.add('rc-light');
     signal=lightAt=performance.now();spark(800,287,86);spark(800,607,56);
     mark('lit',-1,'Жми!','Кто быстрее?','Раунд '+(1+wins[0]+wins[1])+' из 3')
    }
    requestAnimationFrame(reveal)
   },1750+Math.random()*3310);
   return true;
 }
 function hit(n){
   if(!alive||(n!==0&&n!==1))return false;
   const when=performance.now();
   if(state!=='lit'&&state!=='waiting'){
    if(state==='ready')press(n,when);
    return false
   }
   clearTimeout(waitId);
   const early=state==='waiting',winner=early?1-n:n;
   wins[winner]++;
   press(n,when);const done=wins[winner]===2;
   stars[2*winner+wins[winner]-1].classList.add('rc-got');
   teamsUI[winner].classList.add('rc-mark');discs[winner].classList.add('rc-victor');
   spark(winner?1276:324,410,done?104:54);
   let headline,desc;
   if(done)headline='Победили «'+names[winner]+'»!';
   else headline=early?'Фальстарт!':'«'+names[winner]+'» быстрее!';
   const time=(Math.max(1,Math.round(when-signal))/1000).toFixed(3).replace('.',',');
   if(early)desc=done?'«'+names[n]+'» нажали до сигнала.':'«'+names[n]+'» нажали слишком рано. Раунд забирают «'+names[winner]+'».';
   else desc='Время реакции команды «'+names[winner]+'» — '+time+' с';
   mark(done?'done':'round',winner,headline,desc,done?'Итоговый счёт   '+wins.join(' : '):'Счёт   '+wins.join(' : ')+'     ·     До двух побед');
   return true
 }
 function press(n,t){
   shot[n]=t;stillRendered=false;
   for(const e of [keys[n],discs[n]]){e.classList.remove('rc-tap');void e.offsetWidth;e.classList.add('rc-tap')}
   if(render)render.draw([n===0?.14:0,n===1?.14:0],-1)
 }
 keys.forEach((button,n)=>{
    button.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();if(e.button!==0)return;try{button.setPointerCapture(e.pointerId)}catch{}hit(n)});
    button.addEventListener('pointerup',e=>{e.stopPropagation();e.preventDefault()});
    button.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();if(e.detail===0)hit(n)});
    button.addEventListener('contextmenu',e=>e.preventDefault())
 });
 const flare=document.createElement('canvas');flare.width=flare.height=128;let fc=flare.getContext('2d'),grad=fc.createRadialGradient(64,64,0,64,64,64);
 [[0,'#fffde9'],[.038,'#fff8b3'],[.157,'#ffd044db'],[.321,'#ffaa29a4'],[.7,'#ff93172c'],[1,'#ffa91f00']].forEach(([x,c])=>grad.addColorStop(x,c));
 fc.fillStyle=grad;fc.fillRect(0,0,128,128);
 function gleam(x,y,s,energy=.8,rot=0){
   fx.save();fx.globalAlpha=Math.min(1,energy);fx.translate(x,y);fx.rotate(rot);
   fx.drawImage(flare,-s,-s,s*2,s*2);fx.drawImage(flare,-s*1.126,-s*.054,s*2.252,s*.108);fx.drawImage(flare,-s*.052,-s*.92,s*.104,s*1.84);fx.restore()
 }
 const bulbs=[[.5,.104,127],[.5,.302,43],[.443,.378,38],[.522,.414,47],[.333,.53,49],[.522,.594,46],[.687,.658,36],[.344,.754,58],[.603,.772,51]];
 const snow=Array.from({length:105},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6]);
 function spark(x,y,n){if(reduced)return;for(let i=0;i<n;i++){
   const a=Math.random()*Math.PI*2,s=65+320*Math.random();
   burstList.push({x,y,vx:s*Math.cos(a),vy:s*Math.sin(a)-92,t:0,size:2+14*Math.random()})
 }}
 let stillRendered=false;
 function draw(t){
   if(!alive)return;rafId=requestAnimationFrame(draw);
   const dt=Math.min(.047,(t-last)*.001),moving=shot.some(a=>a&&t-a<405);
   if(!moving&&t-last<31)return;
   last=t;
   if(render&&(moving||!stillRendered)){
     const depression=shot.map(s=>{const d=t-s;if(!s||d<0||d>360)return 0;if(d<60)return d/60;if(d<101)return 1;const h=d-101;return Math.cos(h*.029)*Math.exp(-h*.021)});
     render.draw(depression,discs.findIndex(d=>d.classList.contains('rc-victor')));
     stillRendered=!moving
   }
   fx.clearRect(0,0,1600,900);fx.globalCompositeOperation='lighter';
   if(!reduced&&state!=='waiting')for(const [x,y,z,r] of snow){
    fx.globalAlpha=.08+.22*z;fx.fillStyle='#ffd38f';fx.beginPath();fx.arc(523+x*554+Math.sin(t*.00054+r)*20,236+(y*563+t*.024*z)%563,z*1.8+.14,0,Math.PI*2);fx.fill()
   }
   if(lightAt){
    const bright=Math.max(0,1-(t-lightAt)*.00184);
    bulbs.forEach(([x,y,r],i)=>{let s=r*(.865+.14*Math.sin(i*4.234+t*.0062)+bright*.57);
     gleam(528+544*x,247+544*y,s,.683+.224*Math.cos(t*.009+i*7)+bright*.62,i*.49+t*.0002)
    });
    if(bright>0&&!reduced)gleam(800,523,495,bright*.42);
   }
   for(let j=burstList.length-1;j>=0;j--){
    const p=burstList[j];p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.exp(-dt*1.181);p.vy+=dt*280;
    if(p.t>1.237)burstList.splice(j,1);else gleam(p.x,p.y,p.size*(1-.59*p.t),Math.max(0,.855-.684*p.t),p.t*3)
   }
   fx.globalAlpha=1
 }
 function destroy(){alive=false;cancelAnimationFrame(rafId);clearTimeout(waitId);if(render)render.dispose();el.classList.remove('rc-webgl','rc-light');delete el.dataset.race;el.replaceChildren()}
 active={advance,hit,destroy};ready();rafId=requestAnimationFrame(draw)
}
window.ZRace={start,stop,advance:()=>active?.advance()||false,hit:n=>active?.hit(n)||false};

function makeKeys(canvas){
 const T=window.THREE;if(!T)return null;
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})||canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
 if(!context)return null;
 const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});renderer.setClearColor(0x000000,0);
 renderer.setSize(2400,480,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-3.43,3.43,2.286,-2.286,.1,55);
 camera.position.set(0,9.83,15);camera.lookAt(0,0,0);
 const shader=new T.ShaderMaterial({uniforms:{team:{value:0},win:{value:0}},
 vertexShader:`
  attribute float finish;varying float kind;varying vec3 V,N,P;
  void main(){vec4 pos=modelViewMatrix*vec4(position,1.);kind=finish;N=normalMatrix*normal;P=position;V=-pos.xyz;gl_Position=projectionMatrix*pos;}`,
 fragmentShader:`
  uniform float team,win;varying float kind;varying vec3 V,N,P;
  float glow(vec3 r,vec3 pos,float power){return pow(max(0.,dot(r,normalize(pos))),power);}
  float band(float k,float v,float w){float d=abs(k-v);return 1.-smoothstep(w*.45,w,d);}
  float grain(vec2 p){return fract(sin(dot(p,vec2(178.12,293.52)))*1197.672);}
  void main(){
    vec3 n=normalize(N),v=normalize(V);vec3 r=reflect(-v,n);
    vec3 g=vec3(1.,.719,.304),warm=vec3(1.,.933,.723),cool=vec3(.841,.934,1.);
    float fres=pow(1.-max(0.,dot(n,v)),3.);
    float angle=atan(r.x,r.z),hn=r.y;
    float b=glow(r,vec3(-.61,.454,.149),19.);
    float f=glow(r,vec3(.952,.431,.202),38.);
    float c=glow(r,vec3(-.18,.614,-.88),21.);
    float gradient=0.5+0.5*n.y;
    float lantern=glow(r,vec3(-.731,.49,.219),99.)+glow(r,vec3(.518,.406,-.31),98.);
    vec3 light=warm*(b*.85+lantern*.89+c*.85)+cool*(f*.834);
    float windowLight=(band(hn,.495,.088)+band(hn,.284,.07))*band(angle,-1.39,.64);
    vec3 clr;float rough=(grain(floor(gl_FragCoord.xy))-.5)*.025;
    if(kind<.5){
      float strip=band(angle,-1.06,.26)+band(angle,1.52,.29)*.924+band(angle,-2.32,.34)*.71+band(angle,.53,.042)*.77+band(angle,-.263,.077)*.65;
      float strip2=band(hn,.81,.122)+band(hn,.136,.116)+band(hn,-.275,.123);
      float env=.073+.546*gradient+.178*sin(angle*3.)+.121*sin(angle*7.8)+.048*sin(angle*18.1)+.139*cos(hn*7.);
      clr=g*env+warm*(.51*strip+.247*strip2)+light+rough+.16*fres;
      clr=mix(clr,vec3(.16,.065,.016),.31*band(hn,-.54,.122));
    }else if(kind<1.5){
      clr=vec3(.028,.022,.014)+light*.196+.055*gradient+.1*fres+rough;
    }else{
      vec3 tint=mix(vec3(.998,.061,.023),vec3(.007,.599,.309),team);
      vec3 bright=mix(vec3(1.,.34,.111),vec3(.18,.924,.519),team);
      float a=max(0.,dot(n,normalize(vec3(-.28,.80,.57))));
      float d=length(P.xz)/2.32;
      vec3 col=tint*(.157+.79*a+.143*gradient)+bright*pow(d,6.)*.084;
      float strip=band(hn,.622,.075)*band(angle,-1.34,.407)+band(hn,.746,.054)*band(angle,-1.19,.35);
      clr=col+warm*strip*.482+light*.378+lantern*.34+.12*fres+windowLight*.15;
      clr+=bright*win*.204+warm*glow(r,vec3(-.295,.928,-.376),99.)*.434+cool*glow(r,vec3(.522,.846,-.256),144.)*.326;
      float rim=band(d,.923,.009)*smoothstep(.35,.71,n.y);
      clr+=rim*.15+rough*.31;
    }
    gl_FragColor=vec4(clr,1.);
  }`
 });
 const geometries=[];
 function spin(profile,id){
   const geo=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),116),tag=new Float32Array(geo.attributes.position.count);tag.fill(id);
   geo.setAttribute('finish',new T.BufferAttribute(tag,1));geometries.push(geo);
   const obj=new T.Mesh(geo,shader);scene.add(obj);return obj;
 }
 spin([[.01,-.81],[2.56,-.81],[2.671,-.787],[2.713,-.749],[2.749,-.681],[2.75,-.593],[2.705,-.573],[2.656,-.553],[2.667,-.481],[2.77,-.373],[2.794,-.303],[2.829,-.287],[2.911,-.249],[2.944,-.179],[2.949,-.08],[2.914,-.026],[2.848,.015],[2.758,.026],[2.716,.020],[2.698,.005],[2.642,.011],[2.589,.043],[2.532,.012],[2.474,-.071],[2.451,-.131]],0);
 spin([[2.576,-.917],[2.65,-.849],[2.65,-.794],[2.53,-.77]],1);
 spin([[2.691,-.557],[2.763,-.524],[2.776,-.502],[2.774,-.454],[2.728,-.420]],1);
 spin([[2.249,-.444],[2.477,-.434],[2.508,-.089],[2.493,-.055],[2.418,-.012],[2.345,-.013],[2.25,-.179]],1);
 const cap=spin([[2.303,-.526],[2.304,.116],[2.29,.232],[2.26,.314],[2.196,.412],[2.112,.49],[1.969,.584],[1.811,.651],[1.63,.702],[1.322,.754],[.919,.803],[.508,.834],[.15,.845],[0,.847]],2);
 function draw(amount,win){
   renderer.autoClear=false;renderer.setScissorTest(false);renderer.clear();
   for(let i=0;i<2;i++){
    shader.uniforms.team.value=i;shader.uniforms.win.value=win===i?1:0;shader.uniformsNeedUpdate=true;
    cap.position.y=-.393*amount[i];
    renderer.setViewport(i?1555:125,0,720,480);renderer.render(scene,camera)
   }
 }
 draw([0,0],-1);
 function dispose(){geometries.forEach(g=>g.dispose());shader.dispose();renderer.dispose();renderer.forceContextLoss()}
 return {draw,dispose}
}
})();

