/* Winter at Zerde. Standalone three.js r160 miniature. */
(function () {
'use strict';
let handle=0,release=null,kick=()=>{},primed=null;
const TAU=Math.PI*2, sin=Math.sin,cos=Math.cos, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function stop(){primed=null;cancelAnimationFrame(handle);handle=0;kick=()=>{};if(release){release();release=null}}
function pulse(){kick()}
function prepare(el){
 if(!el||primed||release)return;
 start(el,true)
}
function start(el,waiting=false){
 if(!waiting&&primed?.el===el){const ready=primed;primed=null;ready.run();return}
 stop(); if(!el)return;
 const T=window.THREE;
 const canvas=document.createElement('canvas'); canvas.style.cssText='width:100%;height:100%;display:block;pointer-events:none';
 canvas.setAttribute('aria-hidden','true');el.appendChild(canvas);
 let gl;try{if(T)gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})||canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true})}catch(e){}
 if(!gl){if(waiting){canvas.remove();return}fallback(el,canvas);return}
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true,powerPreference:'high-performance'});renderer.setClearColor(0x000000,0);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,45);
 const size=()=>{let w=clamp(Math.round(el.clientWidth*(devicePixelRatio||1)*1.12),460,1240);renderer.setSize(w,w,false)};
 size();window.addEventListener('resize',size);
 const group=(parent,x=0,y=0,z=0)=>{const obj=new T.Group();obj.position.set(x,y,z);parent.add(obj);return obj};
 const world=group(scene),village=group(world);
 let seed=221121;
 function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const M=new Map(),allG=new Set(),allM=new Set(),allTex=new Set();
 function phong(col,spec=0x322517,shine=19,properties={}){let mat=new T.MeshPhongMaterial({color:col,specular:spec,shininess:shine,...properties});allM.add(mat);return mat}
 function mat(c){if(typeof c!=='number')return c;if(!M.has(c))M.set(c,phong(c));return M.get(c)}
 function basic(c,props={}){let b=new T.MeshBasicMaterial({color:c,...props});allM.add(b);return b}
 function mesh(parent,g,m,x=0,y=0,z=0){let node=new T.Mesh(g,mat(m));node.position.set(x,y,z);parent.add(node);allG.add(g);allM.add(node.material);return node}
 const cube=new T.BoxGeometry(1,1,1),ballGeo=new T.SphereGeometry(1,12,8);
 function box(p,x,y,z,w,h,d,m){let o=mesh(p,cube,m,x,y,z);o.scale.set(w,h,d);return o}
 function ball(p,x,y,z,w,h,d,m){let o=mesh(p,ballGeo,m,x,y,z);o.scale.set(w,h,d);return o}
 function cyl(p,x,y,z,rt,rb,h,m,n=20){return mesh(p,new T.CylinderGeometry(rt,rb,h,n),m,x,y,z)}
 function ring(p,x,y,z,r,t,m,n=96){let o=mesh(p,new T.TorusGeometry(r,t,7,n),m,x,y,z);o.rotation.x=Math.PI/2;return o}
 function taper(p,arr,m){return mesh(p,new T.LatheGeometry(arr.map(([r,h])=>new T.Vector2(r,h)),128),m)}
 function tex(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;const a=c.getContext('2d');fn(a,w,h);const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;allTex.add(m);return m}
 function batch(p){
   // Collapse miniature parts once per moving assembly, keeping normals and material boundaries.
   p.updateWorldMatrix(true,true);let im=p.matrixWorld.clone().invert(),bags=new Map(),dead=[];
   p.traverse(node=>{if(!node.isMesh||node.userData.move||node.material.transparent)return;
    const m=node.material;let b=bags.get(m);if(!b)bags.set(m,b=[]);b.push(node)});
   const V=new T.Vector3(),N=new T.Matrix3(),K=new T.Matrix4();
   for(const [m,b] of bags){if(b.length<3)continue;
    let len=b.reduce((v,n)=>v+n.geometry.attributes.position.count,0),verts=new Float32Array(len*3),norm=new Float32Array(len*3),uv=new Float32Array(len*2),idx=[],off=0;
    for(const o of b){K.multiplyMatrices(im,o.matrixWorld);N.getNormalMatrix(K);
     const g=o.geometry,a=g.attributes;
     for(let i=0;i<a.position.count;i++){
      V.fromBufferAttribute(a.position,i).applyMatrix4(K).toArray(verts,(off+i)*3);
      V.fromBufferAttribute(a.normal,i).applyNormalMatrix(N).toArray(norm,(off+i)*3);
      if(a.uv){uv[(off+i)*2]=a.uv.getX(i);uv[(off+i)*2+1]=a.uv.getY(i)}
     }
     if(g.index){for(let j=0;j<g.index.count;j++)idx.push(off+g.index.getX(j))}else for(let j=0;j<a.position.count;j++)idx.push(off+j);
     off+=a.position.count;dead.push(o);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(verts,3));g.setAttribute('normal',new T.BufferAttribute(norm,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(idx);mesh(p,g,m)
   }dead.forEach(n=>n.removeFromParent());
 }
 const wood=tex(1536,256,(a,w,h)=>{
  a.fillStyle='#7b3815';a.fillRect(0,0,w,h);
  for(let i=0;i<1650;i++){
   const y=rnd()*h,phase=rnd()*6;
   a.globalAlpha=rnd()*.44;a.strokeStyle=rnd()<.53?'#321506':'#cf8040';a.lineWidth=.3+rnd()*1.4;a.beginPath();
   for(let x=0;x<=w;x+=8)a.lineTo(x,y+2.3*sin(x*.025+phase)+4*sin(x*.011+y*.028)+6*sin(.029*y+.004*x));
   a.stroke()
  }
  a.globalAlpha=1;
 });
 const carve=tex(4096,256,(a,w,h)=>{
  a.fillStyle='#381407';a.fillRect(0,0,w,h);a.lineCap='round';
  let g=a.createLinearGradient(0,0,0,h);['#62381e','#ffe1a2','#c27029','#fac27d','#623210'].forEach((c,i)=>g.addColorStop(i/4,c));
  a.shadowColor='#170603';a.shadowBlur=7;a.shadowOffsetY=6;a.fillStyle=g;a.strokeStyle=g;
  const u=w/14;
  for(let j=0;j<14;j++){a.save();a.translate((j+.5)*u,125);
    for(let dir of [-1,1]){a.save();a.scale(dir,1);a.lineWidth=5;a.beginPath();a.moveTo(0,44);a.bezierCurveTo(32,-38,104,13,146,-55);a.stroke();
     for(let k=0;k<4;k++){let x=10+28*k,y=22-18*k+13*sin(k);for(let side of [-1,1]){
      a.save();a.translate(x,y);a.rotate(side*(1.07-k*.096)-.17);a.scale(.96-k*.12,1);a.beginPath();a.moveTo(0,0);a.bezierCurveTo(27,-26,60,-15,75,-3);a.bezierCurveTo(51,-4,39,26,0,0);a.fill();a.restore()
     }}
     a.restore()}
    a.beginPath();a.moveTo(0,-80);a.quadraticCurveTo(25,-48,0,-10);a.quadraticCurveTo(-25,-48,0,-80);a.fill();a.beginPath();a.arc(0,54,13,0,TAU);a.fill();a.restore()
  }
 });
 const walnut=phong(0xffffff,0x92522d,28,{map:wood,bumpMap:wood,bumpScale:.013}),filigree=phong(0xffffff,0xfec989,27,{map:carve,bumpMap:carve,bumpScale:.045});
 const brass=phong(0xc3742b,0xffdc77,44), gold=phong(0xf6aa46,0xffffe2,51,{emissive:0x512300}),deep=0x3b1809;
 const snow=phong(0xf6faff,0xb1d0ff,28), cream=0xffdb9c, oak=0x905020, logs=0x693416, dark=0x361c14;
 const amber=basic(0xffde75),hot=basic(0xfff3cb),lights=basic(0xffb44b);
 const pedestal=group(world);
 taper(pedestal,[[.01,-2.66],[2.56,-2.66],[2.7,-2.64],[2.84,-2.56],[2.89,-2.45],[2.87,-2.36],[2.76,-2.28],[2.65,-2.21],[2.63,-1.78],[2.76,-1.67],[2.83,-1.64],[2.85,-1.55],[2.83,-1.49],[2.70,-1.42],[.01,-1.42]],walnut);
 cyl(pedestal,0,-1.974,0,2.657,2.66,.55,filigree,150);
 for(const [y,r,t,c] of [[-2.61,2.73,.027,brass],[-2.53,2.84,.043,gold],[-2.43,2.88,.025,deep],[-2.33,2.82,.04,brass],[-2.26,2.72,.024,gold],[-1.70,2.72,.03,brass],[-1.65,2.8,.028,gold],[-1.50,2.82,.04,gold],[-1.41,2.73,.044,brass]])ring(pedestal,0,y,0,r,t,c,140);
 for(let i=0;i<158;i++)ball(pedestal,2.70*sin(i*TAU/158),-2.264,2.70*cos(i*TAU/158),.038,.038,.038,gold);
 batch(pedestal);
 const floor=-1.10; 
 taper(village,[[2.676,-1.447],[2.718,-1.38],[2.74,-1.284],[2.72,-1.21],[2.63,-1.14],[2.48,floor],[.001,floor+.01]],snow);
 cyl(village,0,floor-.2,0,2.45,2.47,.405,snow,120);
 for(let i=0;i<100;i++){const a=rnd()*TAU,r=2.54+rnd()*.09;ball(village,r*sin(a),floor-.05+rnd()*.041,r*cos(a),.08+rnd()*.12,.056+rnd()*.034,.1,snow)}
 const cottage=group(village,.39,floor,-.25);cottage.rotation.y=-.21;
 const glows=[];
 function glow(p,x,y,z,r,strength=1,type=0){glows.push({p,x,y,z,r,strength,type})}
 function windowpane(p,x,y,z,w,h,side=0){
  let q=group(p,x,y,z);q.rotation.y=side;
  box(q,0,0,0,w+.096,h+.083,.075,dark);box(q,0,0,.048,w+.038,h+.039,.051,cream);box(q,0,0,.078,w,h,.025,lights);
  box(q,0,0,.094,w*.82,h*.88,.017,amber);
  box(q,0,0,.109,.025,h,.022,logs);box(q,0,.043,.109,w,.019,.022,logs);
  box(q,0,-h*.5-.02,.084,w+.116,.042,.144,oak);box(q,0,-h*.5+.002,.123,w+.1,.025,.066,snow);
  glow(q,0,0,.152,w*2.55,.47);
 }
 function roof(q,x,y,z,w,d,slope){
  let len=w*.5/Math.cos(slope);
  for(let s of [-1,1]){const a=group(q,x+s*w*.25,y+w*.25*Math.tan(slope),z);a.rotation.z=-s*slope;
    box(a,0,0,0,len+.018,.112,d,logs);box(a,0,.077,0,len+.055,.097,d+.055,snow);
    box(a,0,-.066,d/2,len+.01,.042,.03,cream);
    for(let j=0;j<9;j++)ball(a,-len*.47+j*len*.119,.065,d*.497,.11,.059+rnd()*.024,.071,snow);
    for(let j=0;j<11;j++)cyl(a,s*(len*.5-.018),.009,-d*.44+d*.088*j,.023,.003,.085+rnd()*.2,snow,6);
  }
  const tri=new T.Shape();tri.moveTo(-w*.425,0);tri.lineTo(w*.425,0);tri.lineTo(0,w*.425*Math.tan(slope));tri.closePath();
  mesh(q,new T.ExtrudeGeometry(tri,{depth:d*.83,bevelEnabled:false}),oak,x,y+.02,z-d*.415);
 }
 box(cottage,0,.804,0,2.24,1.60,1.53,logs);
 for(let i=0;i<16;i++){
  box(cottage,0,.048+i*.099,0,2.27,.088,1.561,i%2?oak:0x824620);
 }
 for(let x of [-1.12,1.12])for(let z of [-.775,.775])box(cottage,x,.81,z,.088,1.62,.09,dark);
 for(let x of [-.785,-.265,.265,.785])windowpane(cottage,x,1.187,.788,.298,.418);
 for(let x of [-.808,.808])windowpane(cottage,x,.488,.788,.356,.473);
 for(let side of [-1,1])for(let z of [-.405,.405])for(let y of [.501,1.197])windowpane(cottage,side*1.144,y,z,.32,.41,side*Math.PI*.5);
 for(let y of [.121,.859,1.534]){box(cottage,0,y,0,2.345,.06,1.642,dark);box(cottage,0,y+.03,0,2.35,.021,1.644,cream)}
 roof(cottage,0,1.554,0,2.757,2.049,.488);
 cyl(cottage,0,1.838,.885,.193,.193,.10,dark,32).rotation.x=Math.PI/2;
 cyl(cottage,0,1.838,.951,.154,.154,.05,amber,32).rotation.x=Math.PI/2;
 ring(cottage,0,1.838,.987,.156,.014,gold,36).rotation.x=0;
 for(let i=0;i<4;i++)box(cottage,0,1.838,.989,.014,.284,.02,logs).rotation.z=Math.PI*i/4;
 glow(cottage,0,1.838,1.01,.88,.48);
 box(cottage,.735,1.985,-.327,.262,.905,.305,0x713024);
 for(let i=0;i<5;i++)box(cottage,.735,2.046+i*.076,-.327,.272,.012,.315,0xb35d30);
 box(cottage,.735,2.45,-.327,.346,.096,.37,logs);box(cottage,.735,2.524,-.327,.353,.063,.381,snow);
 box(cottage,0,.389,.824,.493,.76,.088,dark);
 box(cottage,0,.39,.875,.399,.68,.06,0x0b4638);
 box(cottage,0,.495,.918,.264,.272,.048,amber);
 for(let s of [-1,1]){box(cottage,s*.238,.405,.94,.048,.77,.114,cream);box(cottage,s*.435,.373,1.199,.071,.729,.08,oak);box(cottage,s*.435,.17,1.199,.127,.295,.132,dark)}
 for(let i=0;i<3;i++)box(cottage,0,.032+i*.071,1.433-i*.158,.99-i*.058,.067,.245,i===2?oak:snow);
 roof(cottage,0,.744,1.068,1.21,.691,.477);
 for(let s of [-1,1]){ball(cottage,s*.434,.613,1.289,.046,.07,.046,hot);glow(cottage,s*.434,.61,1.301,.365,1)}
 ring(cottage,0,.476,.979,.106,.033,0x125135,24).rotation.x=0;ball(cottage,0,.38,1.019,.073,.038,.03,0xbe2119);
 for(let i=-14;i<=14;i++){
  const x=i*.091,y=1.507+(1.37-Math.abs(x))*.526;
  ball(cottage,x,y,1.083,.022,.023,.026,i%4?hot:amber);glow(cottage,x,y,1.12,.161,.76,2)
 }
 const pine1=phong(0x123d32,0x345050,9,{side:T.DoubleSide}),pine2=phong(0x205042,0x345050,9,{side:T.DoubleSide});
 const frost=phong(0xdbeafa,0xb1d0ff,20,{side:T.DoubleSide}),red=phong(0xb60414,0xffce98,44);
 function star(p,x,y,z,r){
  const shape=new T.Shape();for(let i=0;i<10;i++){const u=i*Math.PI/5,r2=r*(i%2?.44:1);shape[i===0?'moveTo':'lineTo'](sin(u)*r2,cos(u)*r2)}
  shape.closePath();mesh(p,new T.ExtrudeGeometry(shape,{depth:.04,bevelSegments:1,bevelThickness:.024,bevelSize:.013}),gold,x,y,z);
  mesh(p,new T.ShapeGeometry(shape),hot,x,y,z+.068);glow(p,x,y,z+.091,.98,.94,1)
 }
 function tree(x,z,height,w,decorate=false,angle=0){
  let q=group(village,x,floor,z);q.rotation.y=angle;
  cyl(q,0,height*.49,0,.019,.056,height,logs,8);
  const levels=decorate?12:9,limbs=decorate?15:12;
  for(let layer=0;layer<levels;layer++){
   let t=layer/levels,b=(.11+t*.81)*height,h=height*(.25-.072*t),rad=w*(1-.90*t);
   const offset=rnd()*TAU,count=limbs-Math.floor(t*5),n=count*12,layout=[];
   for(let i=0;i<count;i++)layout.push(.8+.24*rnd());
   const dr=[];
   for(let j=0;j<n;j++){const da=j%12/12,arm=layout[Math.floor(j/12)],r=arm*(.59+.41*Math.pow(Math.sin(da*Math.PI),.59))*(.935+.12*rnd());dr.push(r)}
   for(let s=0;s<2;s++){
    const pos=[],idx=[];let shrink=s?(decorate?.80:.85):1;
    for(let k=0;k<4;k++)for(let j=0;j<n;j++){
     const a=offset+j*TAU/n, r=(k===0?0:k===1?.315:k===2?.75:1)*dr[j]*shrink;
     const e=b+h*(k===0?1:k===1?.692:k===2?.315:.221)-rad*r*.158+(.022+.016*dr[j])*sin(a*count*4.0)+(s?.046:0);
     pos.push(sin(a)*r*rad,e,cos(a)*r*rad);
     let j2=(j+1)%n;if(k){let i=k*n;idx.push(i-n+j,i+j,i+j2,i-n+j,i+j2,i-n+j2)}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    mesh(q,g,s?frost:layer%2?pine1:pine2)
   }
  }
  if(decorate){
   const coords=[];
   for(let i=0;i<119;i++){
    let u=i/119,a=u*TAU*6.33-.74,r=w*(1.025-.88*u);const px=sin(a)*r,py=(.155+.799*u)*height,pz=cos(a)*r;
    coords.push(new T.Vector3(px,py,pz));
    if(i%2===0){ball(q,px,py,pz,.032,.032,.032,hot);glow(q,px,py,pz,.24,.90,2)}
    if(i%3===0)ball(q,px,py-.064,pz,.062,.072,.062,i%2?red:gold);
   }
   mesh(q,new T.TubeGeometry(new T.CatmullRomCurve3(coords),175,.009,4,false),brass);
   star(q,0,height*1.024,0,.209)
  }
 }
 tree(-1.294,.358,3.106,.765,true,.075);
 tree(-1.686,-.723,2.503,.611);
 tree(1.693,-.892,2.72,.599);
 tree(1.916,.32,2.025,.533);
 tree(-.898,-1.49,2.463,.598);
 tree(.16,-1.723,2.812,.68);
 tree(1.358,1.007,1.094,.47);
 tree(-.83,1.318,.819,.347);
 // Cobalt contact shadows on snow below the miniature and trees
 const shade=tex(128,128,(a,w,h)=>{const gr=a.createRadialGradient(64,64,8,64,64,64);gr.addColorStop(0,'rgba(37,26,44,.87)');gr.addColorStop(.53,'rgba(42,41,64,.64)');gr.addColorStop(1,'rgba(53,67,87,0)');a.fillStyle=gr;a.fillRect(0,0,w,h)});
 for(const [x,z,s] of [[.39,0,3.91],[-1.27,.442,2.02],[1.823,.31,1.277],[-.855,1.273,1.01],[1.36,1.009,1.42]]){
  mesh(village,new T.PlaneGeometry(s,s),basic(0xffffff,{map:shade,transparent:true,depthWrite:false}),x,floor+.019,z).rotation.x=-Math.PI/2}
 for(let i=0;i<38;i++){
  const a=rnd()*TAU,r=1.742+rnd()*.277;ball(village,sin(a)*r,floor+.02,cos(a)*r,.112+rnd()*.146,.069+rnd()*.102,.125,snow)
 }
 const track=2.318;
 for(let i=0;i<81;i++){const a=TAU*i/81;box(village,track*sin(a),floor+.023,track*cos(a),.079,.029,.353,dark).rotation.y=a}
 for(let r of [track-.118,track+.118])ring(village,0,floor+.057,0,r,.019,brass,144);
 batch(village);
 const engine=group(village),iron=phong(0x101b24,0x9aabb1,35),green=phong(0x085043,0xb7bbac,37);
 const trainY=floor+.196;
 for(let i=0;i<3;i++){
  const node=group(engine),p=group(node,0,trainY,track);node.rotation.y=-i*.397;
  box(p,0,0,0,.877,.115,.321,dark);box(p,0,.07,0,.865,.05,.354,red);
  for(let s of [-1,1]){
   for(let x of [-.261,.259]){cyl(p,x,-.016,s*.13,.105,.105,.064,iron,14).rotation.x=Math.PI/2;
    cyl(p,x,-.016,s*.165,.073,.073,.012,red,14).rotation.x=Math.PI/2;
    cyl(p,x,-.016,s*.176,.041,.041,.013,gold,10).rotation.x=Math.PI/2}
   box(p,0,-.035,s*.188,.55,.029,.021,brass)
  }
  if(i===0){
   box(p,-.248,.235,0,.30,.32,.292,red);
   box(p,-.26,.416,0,.385,.066,.375,iron);
   box(p,-.26,.457,0,.374,.03,.368,snow);
   for(let s of [-1,1])box(p,-.254,.291,s*.151,.163,.131,.015,amber);
   cyl(p,.138,.192,0,.128,.128,.506,green).rotation.z=Math.PI/2;
   for(let x of [-.07,.02,.202,.381])cyl(p,x,.192,0,.132,.132,.026,gold).rotation.z=Math.PI/2;
   cyl(p,.259,.36,0,.068,.04,.155,iron,10);
   cyl(p,.259,.442,0,.078,.078,.027,brass,12);
   ball(p,.036,.301,0,.069,.079,.069,gold);
   ball(p,.412,.214,0,.038,.068,.068,hot);
   glow(p,.465,.214,0,.667,1,1);
  }else{
    box(p,0,.223,0,.773,.262,.317,i===1?red:green);box(p,0,.348,0,.82,.043,.354,brass);box(p,0,.381,0,.838,.041,.36,snow);
    for(let s of [-1,1]){for(let j=0;j<5;j++)box(p,-.298+j*.151,.241,s*.162,.101,.147,.021,amber);glow(p,0,.249,s*.168,.54,.255)}
  }
 }
 batch(engine);
 // Small transparent additive billboards and lamp flares
 const flare=tex(128,128,(a,w,h)=>{
  let g=a.createRadialGradient(64,64,0,64,64,64);
  [[0,'rgba(255,254,202,1)'],[.073,'rgba(255,211,127,.95)'],[.188,'rgba(255,152,50,.56)'],[.39,'rgba(255,158,50,.25)'],[1,'rgba(255,115,15,0)']].forEach(([v,c])=>g.addColorStop(v,c));
  a.fillStyle=g;a.fillRect(0,0,w,h)
 });
 const emit=glows.map(({p,x,y,z,r,strength,type})=>{
   const m=new T.SpriteMaterial({map:flare,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:strength});allM.add(m);
   const s=new T.Sprite(m);s.renderOrder=4;
   s.position.set(x,y,z);s.scale.set(r,r,1);p.add(s);return {s,r,strength,type}
 });
 const candles=new T.PointLight(0xff912b,2.1,3.23,1.62);candles.position.set(.03,floor+.51,1.31);village.add(candles);
 const starshine=new T.PointLight(0xffb64d,1.4,2.3,1.66);starshine.position.set(-1.295,2.04,.625);village.add(starshine);
 const hemi=new T.HemisphereLight(0xfff1de,0x7a85ab,1.46);hemi.intensity=1.19;scene.add(hemi);
 for(let [x,y,z,c,pw] of [[-6,7,4,0xffdeae,2.10],[4,4,-2,0x9ebdff,2.65],[3,2,5,0xffcb8b,.62]]){let light=new T.DirectionalLight(c,pw);light.position.set(x,y,z);scene.add(light)}
 const warm=new T.PointLight(0xffab44,7,7.45,1.91);warm.position.set(-2.79,-1.23,3.253);scene.add(warm);
 const sphere=new T.SphereGeometry(3.25,110,70,0,TAU,0,Math.acos((-1.413-.40)/3.25));
 const sceneClock={value:0},pulsar={value:0};
 const shell=(back)=>new T.ShaderMaterial({
   uniforms:{t:sceneClock,u:pulsar},
   vertexShader:'varying vec3 N; varying vec3 P; void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);P=mv.xyz;N=normalMatrix*normal;gl_Position=projectionMatrix*mv;}',
   fragmentShader:`
   varying vec3 N; varying vec3 P; uniform float t,u;
   float glint(vec2 uv,vec2 p,vec2 size){vec2 r=(uv-p)/size;return exp(-dot(r,r));}
   float stripe(float a,float b,float x){return smoothstep(a-.013,a+.012,x)-smoothstep(b-.012,b+.013,x);}
   void main(){vec3 n=normalize(N),v=normalize(-P);vec2 p=n.xy;float f=1.0-abs(dot(n,v));vec3 r=reflect(-v,n);
   `+(back?`
     float a=smoothstep(-.41,.9,p.y);
     vec3 col=mix(vec3(.75,.37,.125),vec3(.063,.135,.176),a+.02);
     col=mix(col,vec3(.04,.083,.105),.65);
     col+=glint(p,vec2(-.71,.355),vec2(.51,.59))*vec3(.45,.193,.038);
     col+=glint(p,vec2(.59,.29),vec2(.55,.63))*vec3(.08,.124,.235);
     col+=pow(f,2.0)*vec3(.5,.335,.16);
     gl_FragColor=vec4(col,1.0);`:`
     float deep=pow(f,2.85);
     float rim=pow(f,11.);
     vec3 col=mix(vec3(1.0,.64,.246),vec3(.62,.81,1.0),smoothstep(-.25,.67,p.x));
     float light=deep*.36+rim*.83+.017+pow(f,23.)*.55;
     float phase=.027*sin(t*.353);
     float sharp=glint(p,vec2(-.516+phase,.778),vec2(.031,.037));
     float warm=glint(p,vec2(-.516+phase,.778),vec2(.124,.139))+.64*glint(p,vec2(-.829,.319+phase),vec2(.068,.113));
     float bottom=glint(p,vec2(-.672,-.496),vec2(.185,.056))+glint(p,vec2(.665,-.496),vec2(.171,.057));
     float ring=exp(-pow(abs(f-.68)*42.,2.))*(.155+.205*sin(atan(p.x,p.y)*14.));
     vec3 k=normalize(vec3(.82,.46,-.114));vec3 ax=normalize(cross(k,vec3(0.,1.,0.)));
     float facing=dot(r,k);vec2 win=vec2(dot(ax,r),dot(cross(ax,k),r))/max(.38,facing);win.x+=phase*3.;
     float pane=(stripe(-.292,-.013,win.x)+stripe(.015,.259,win.x))*(stripe(-.44,-.02,win.y)+stripe(.01,.413,win.y));
     pane*=smoothstep(.72,.94,facing);
     float arclight=glint(p,vec2(.449,.837),vec2(.235,.121))*pow(f,.76);
     vec3 color=col*(light+ring)+vec3(1.,.579,.19)*(warm*.73+sharp*1.46+bottom*.758)+vec3(.701,.827,.999)*(pane*(.048+.656*f)+arclight*.467);
     color*=1.+.55*u;
     gl_FragColor=vec4(color,clamp(max(color.r,max(color.g,color.b)),.013,1.));
     `)+`}`,
   side:back?T.BackSide:T.FrontSide,transparent:!back,premultipliedAlpha:!back,depthWrite:back
 });
 const backGlass=mesh(world,sphere,shell(true),0,.4,0),frontGlass=mesh(world,sphere,shell(false),0,.4,0);frontGlass.renderOrder=10;
 const N=2010,fall=new Float32Array(N*3),db=[];
 for(let i=0;i<N;i++){const x=6*(rnd()-.5),z=6*(rnd()-.5),a=Math.sqrt(x*x+z*z);
   if(a>3.01){i--;continue}
   const top=Math.sqrt(3.035*3.035-a*a)+.4,bot=Math.max(-1.126,.4-Math.sqrt(3.035*3.035-a*a));
   db.push({x,z,p:bot+rnd()*(top-bot),top,bot,v:.113+rnd()*.351,phase:rnd()*TAU,d:.019+rnd()*.054,theta:0});
 }
 const posGeo=new T.BufferGeometry(),pos=new T.BufferAttribute(fall,3).setUsage(T.DynamicDrawUsage);posGeo.setAttribute('position',pos);
 const mSnow=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{scale:{value:1.0},u:pulsar},
  vertexShader:`uniform float scale,u;varying float g;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
   float id=fract(sin(float(gl_VertexID)*123.45)*6781.233);g=(.37+.59*id)*(.94+.27*u);gl_PointSize=max(1.1,scale*(.140+.34*id*id)/(-mv.z));}`,
  fragmentShader:`varying float g;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(1.,.954,.862,(1.-smoothstep(.15,1.,r))*g);}`
 });
 const anum=new Float32Array(N);for(let i=0;i<N;i++)anum[i]=rnd();posGeo.setAttribute('flake',new T.BufferAttribute(anum,1));
 mSnow.vertexShader="attribute float flake;"+mSnow.vertexShader.replace("fract(sin(float(gl_VertexID)*123.45)*6781.233)","flake");
 const snowflakes=new T.Points(posGeo,mSnow);snowflakes.frustumCulled=false;snowflakes.renderOrder=3;world.add(snowflakes);allG.add(posGeo);allM.add(mSnow);
 const steam=tex(128,128,(a)=>{let g=a.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,247,232,.72)');g.addColorStop(.47,'rgba(255,247,232,.398)');g.addColorStop(1,'rgba(252,245,242,0)');a.fillStyle=g;a.fillRect(0,0,128,128)});
 const mist=[...Array(19)].map((_,i)=>{const m=new T.SpriteMaterial({map:steam,transparent:true,depthWrite:false});allM.add(m);const s=new T.Sprite(m);s.renderOrder=2; (i<10?cottage:engine).add(s);return s});
 let began=performance.now(),last=began,flash=0,theta=-.303;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 kick=()=>{flash=1.43};
 function frame(now){
  if(!el.isConnected)return stop();
  handle=requestAnimationFrame(frame);if(now-last<19.8&&last!==began)return;
  const t=(now-began)*.001,dt=Math.min(.06,(now-last)*.001);last=now;
  sceneClock.value=t;flash=Math.max(0,flash-dt);pulsar.value=clamp(flash,0,1);
  const j=pulsar.value,ramp=1-Math.exp(-.83*t),push=reduced?0:1-ramp;
  const ang= -.18*push+.338*sin(.23*t)+.039;
  camera.position.set(0,2.24+.99*push+.19*sin(t*.31),13.59+2.08*push-.139*j+.086*cos(.327*t));camera.lookAt(0,.052,0);
  world.rotation.y=ang;
  theta+=dt*(.442+.47*j);engine.rotation.y=theta;
  for(let i=0;i<19;i++){
   const s=mist[i],home=i<10,q=(t*(home?.376:.976)+i/(home?10:9))%1,d=home?.151+.494*q:.099+.329*q;
   s.position.set(home?.735-.39*q*q+.046*sin(q*9+t*2):.259-.667*q,home?2.5+1.028*q:trainY+.436+.466*q,home?-.328:track-.089*q*q);
   s.scale.set(d,d,1);s.material.opacity=(1-q)*.55
  }
  candles.intensity=1.86+.21*sin(t*3.1)+j*3.76;starshine.intensity=1.456+.318*sin(t*2.4)+j*5.11;
  for(let i=0;i<emit.length;i++){
    const {s,r,strength,type}=emit[i];
    const a=(type===2?.76+.24*sin(2.3*t+i*.51):.915+.083*sin(2.6*t+i));
    const v=r*a*(1+(type?1.12:.247)*j);s.scale.set(v,v,1);s.material.opacity=clamp(strength*a*(1+j*.923),.01,1)
  }
  for(let i=0;i<N;i++){
   const o=db[i];o.p+=dt*o.v*(-1+j*5.37);o.theta+=dt*(j*.661+o.v*.116);
   if(o.p<o.bot)o.p+=o.top-o.bot;if(o.p>o.top)o.p-=o.top-o.bot;
   fall[3*i]=o.x*cos(o.theta)+o.z*sin(o.theta)+o.d*sin(1.7*t+o.phase);
   fall[3*i+1]=o.p;
   fall[3*i+2]=o.z*cos(o.theta)-o.x*sin(o.theta)+o.d*cos(.89*t+o.phase)
  }
  mSnow.uniforms.scale.value=canvas.width*.172;pos.needsUpdate=true;
  renderer.render(scene,camera);
 }
 release=()=>{
  window.removeEventListener('resize',size);allG.forEach(g=>g.dispose());allM.forEach(m=>m.dispose());allTex.forEach(tex=>tex.dispose());renderer.dispose();renderer.forceContextLoss();canvas.remove()
 };
 frame(began);
 if(waiting){
  cancelAnimationFrame(handle);handle=0;
  primed={el,run(){if(gl.isContextLost()){stop();return start(el)}began=last=performance.now();frame(began)}}
 }
}
function fallback(el,c){
 c.width=1000;c.height=1000;
 const a=c.getContext('2d'),photo=new Image();
 photo.src=typeof media!=='undefined'&&media[0]||'';
 let flash=0;const f=Array.from({length:320},()=>[Math.random(),Math.random(),Math.random()]);
 const start=performance.now();
 function paint(n){
   if(!el.isConnected)return stop();handle=requestAnimationFrame(paint);
   const t=.001*(n-start);a.clearRect(0,0,1000,1000);a.save();a.translate(500,500);const k=1-.099*Math.exp(-t)+.009*sin(t*.91);a.scale(k,k);a.translate(-500,-500);
   a.beginPath();a.arc(500,460,429,Math.PI*.783,Math.PI*2.218);a.lineTo(869,729);a.lineTo(869,842);a.lineTo(889,875);a.lineTo(879,919);a.quadraticCurveTo(523,991,125,922);a.lineTo(111,878);a.lineTo(127,846);a.lineTo(128,723);a.closePath();a.clip();
   if(photo.naturalWidth)a.drawImage(photo,934,0,671,671,0,15,1000,1000);
   a.fillStyle='#fff5d2';flash=Math.max(0,flash-.016);
   f.forEach(([x,y,u])=>{a.globalAlpha=.41+.52*u;a.beginPath();a.arc(66+x*878+13*sin(t+x*100),16+((y*664+t*(9+34*u))%664),.62+2.66*u,0,TAU);a.fill()});
   if(flash){const g=a.createRadialGradient(500,420,30,500,420,428);g.addColorStop(0,'#ffdb81');g.addColorStop(1,'#ffbe3e00');a.fillStyle=g;a.globalAlpha=.57*flash;a.fillRect(0,0,1000,780)}
   a.restore()
 }
 kick=()=>flash=1;release=()=>c.remove();paint(start)
}
window.ZGlobe={start,stop,pulse,prepare};
})();

