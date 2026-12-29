// ZERDE TV, 0,9 с. Главу удобно сменить на пике, 0,4 с
(()=>{
'use strict';
const{sin,cos,abs,min,max,hypot}=Math,D=.9,F=900;
const mix=(a,b,k)=>a+(b-a)*k;
const ease=(a,b,t)=>(t=min(1,max(0,(t-a)/(b-a))),t*t*(3-2*t));
const cross=([a,b,c],[d,e,f],r)=>{ 
const v=[b*f-c*e,c*d-a*f,a*e-b*d],l=r/(hypot(...v)||1); 
return v.map(x=>x*l);
};
const ring=(a,r,z)=>[cos(a)*r*1.3,sin(a)*r,z];
const rnd=(a,b)=>mix(a,b,(seed=seed*16807%2147483647)/2147483647);
const tone=(gold,k)=>gold?`hsl(${34+10*k},74%,${37+47*k}%)`:`hsl(${350+16*k**3},66%,${15+48*k}%)`;
// Узоры: конфетти, звёзды, ёлки, балкон, кресла
const A='11l1lm1m',B=A+' 101m3m30404m5m50h0hmimi0j0jmlml0j0i0h0504030 ';
const KIND=[A,B+'gbdcfhcebjae7h9c6b9a75a8b3c8f5da',B+'gbdfddahae7j7c6c6a7a73a8a5d9d7',B+'h1hlbi8bb4','12h2l6lghk1k 34g4j7jfgi3i'] 
.map(s=>s.split(' ').map(q=>q.match(/../g).map(c=>[...c].map(d=>(parseInt(d,36)-1)/20))));
let cv,g,id,t0,host,items,seed=2027;
const tick=()=>{ 
const t=(TVClock.now()-t0)/1000,S=[]; 
if(t<0||t>=D)return stop(); 
queueMicrotask(()=>{if(cv){TVClock.stop(id);id=TVClock.frame(tick)}}); 
host.lastChild==cv||host.append(cv); 
cv.width=1600;cv.style.opacity=ease(0,.08,t)-ease(.78,D,t); 
g.translate(800,450);g.rotate(.05*sin(t*4-1.6)); 
for(const o of items){  
const P=[...Array(o.n+2)].map((_,i)=>o.p(i-1,t));  
for(let i=0,was;i<o.n&&t>i*.0095;i++){   
const p=P[i+1],z=p[2],T=P[i+2].map((v,j)=>v-P[i][j]);   
const W=cross(T,p.slice(3),o.w/2),M=cross(T,W,1),s=abs(M[0]*.35+M[1]*.55+M[2]*.76);   
const al=min(1,(z-40)/120)*(o.k>2?ease(.33,.46,t):1);   
const e=z-abs(W[2])>40&&[-1,1,0].flatMap(k=>[0,1].map(j=>(p[j]+W[j]*k)*F/(z+W[2]*k)));   
if(e){    
e.push((.06+.5*s+.4*s**12)*(1.1-z/5e3));    
if(was&&al&&abs(e[4])<1300&&abs(e[5])<900)S.push([z,was,e,o,al]);    
if(o.k==3&&i%2)S.push([z-99,e,5e4/z,0,al*.8]);    
if(o.k<3&&s>.95)S.push([z-99,e,min(150,o.w*1200/z),0,al*(s-.95)*12]);   
}   
was=e;  
} 
} 
// Лампы, искры, люстра 
const f=g.createRadialGradient(0,0,0,0,0,1); 
['255,238,196,1','255,196,108,.45','232,136,56,0'].forEach((c,i)=>f.addColorStop(i*i/4,`rgba(${c})`)); 
const dab=(x,y,r,a,k)=>{g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.fillStyle=f;g.translate(x,y);g.scale(r,r*k);g.fillRect(-1,-1,2,2);g.restore()}; 
for(const[,a,b,o,al]of S.sort((a,b)=>b[0]-a[0]))if(o)KIND[o.k].forEach((q,i)=>{  
const w=hypot(a[0]-a[2],a[1]-a[3]),c=e=>tone(o.m^i>0,e[6]);  
if(w<i*13)return;  
let f=c(b);  
if(w>40){f=g.createLinearGradient(a[4],a[5],b[4],b[5]);f.addColorStop(0,c(a));f.addColorStop(1,c(b))}  
g.fillStyle=f;g.globalAlpha=al;g.beginPath();  
for(const[u,v]of q)g.lineTo(...[0,1].map(j=>mix(mix(a[j],b[j],v),mix(a[j+2],b[j+2],v),u)));  
g.fill(); 
});else{dab(a[0],a[1],b,al,1);dab(a[0],a[1],b*3,al/2,.06)} 
dab(0,-650,1300,.7*sin(3.14*ease(0,D,t))**2,.7);
};
const stop=()=>{if(cv){TVClock.stop(id);cv.remove();cv=g=items=0}};
const start=stage=>{ 
stop();host=stage; 
items=[...Array(150)].map((_,k)=>{  
const hero=k<9,rib=k<26,d=k%2*2-1,m=rib^k%3>0,f=hero?rnd(-2.4,-1.2):rnd(0,6.3),a=rnd(0,6.3),x=rnd(-900,900),q=rnd(.29,.38);  
const c=rib?rnd(12,42):rnd(7,15),v=rib?9:rnd(12,24);  
// Старт, пролёт у камеры, уход  
const[S,Q,E]=hero?[[-1700*d,rnd(-500,600),700],[0,k*60-240,rnd(240,330)],[3300*d,rnd(-500,900),600]]   
:rib?[ring(a-1.5,rnd(300,1500),2300),ring(a,290,350),ring(a+.9,1100,-1300)]   
:[[1000*d,720,900],[x,rnd(-420,300),rnd(260,1000)],[x*2.4,rnd(300,1100),rnd(100,900)]];  
return{m,k:rib*(1+m),n:hero?15:rib?17:2,w:hero?90+c*1.4:rib?c+25:c*1.4,p:(i,t)=>{   
const u=t-i*.0095,b=u*(D-u)/q/(D-q),e=u*(u-q)/D/(D-q);   
const h=i*rib*(hero?.3:.5)-t*v+x,r=c*(rib?.3+i/16:i*2-1),w=i*.17+t*v*.55+f;   
return[...S.map((s,j)=>s+(Q[j]-s)*b+(E[j]-s)*e+r*[cos(h),sin(h),sin(h*.7)][j]),sin(w),cos(w),-.35*d];  
}}; 
}); 
// Зал: ярусы и кресла 
[-660,-480,-300,250,330,420].forEach((y,j)=>items.push({m:j>2,k:j<3?3:4,n:33,w:80,p:(i,t)=>{  
const a=i/8-2,r=j<3?760:1200-j*150;  
return[sin(a)*r,y,1300-1400*ease(.35,1,t)+cos(a)*r,sin(a),0,cos(a)]; 
}})); 
cv=document.createElement('canvas');cv.height=900;g=cv.getContext('2d'); 
cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999;opacity:0'; 
stage.append(cv);t0=TVClock.now();id=TVClock.frame(tick);
};
window.ZStreamers={start,stop};
})();