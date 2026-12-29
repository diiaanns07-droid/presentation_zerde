// ZERDE TV. ZLeica.draw(canvas,t), t от 0 до 28 с
(()=>{
let g,M,u,v;
const{sin,cos,exp,min,max,ceil}=Math,O=Math.PI*2,
E=(a,b,t)=>(t=min(1,max(0,(t-a)/(b-a))),t*t*(3-2*t)),
G=(s,a,b,c,d)=>{const h=d+1?g.createLinearGradient(a,b,c,d):c?g.createRadialGradient(a,b,0,a,b,c):g.createConicGradient(a,0,0);s.split(' ').map((k,i,l)=>h.addColorStop(i/(l.length-1),'#'+k));return h},
B=(x,y,w,h,r,f)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=f;g.fill()},
D=(r,f,x=0,y=0)=>B(x-r,y-r,2*r,2*r,r,f),
Z=(p,f)=>{g.fillStyle=f;g.fill(new Path2D(p))},
A=(p,w,s,...n)=>{g.lineWidth=w;g.strokeStyle=s;g.lineCap=n[0]?'butt':'round';g.setLineDash(n);g.stroke(new Path2D(p))},
R=(r,w,s,n,d,o=0)=>{const p=new Path2D;p.arc(0,0,r,o,o+O);A(p,w,s,...n?[d,O*r/n-d]:[])},
Y=(a,m='source-over')=>{g.globalAlpha=a;g.globalCompositeOperation=m},
// Слой на глубине z
L=(z,x=0,y=0)=>{const k=1+z/800;g.setTransform(M);g.transform(cos(u)*k,sin(u)*sin(v)*k,0,cos(v)*k,z*sin(u),-z*cos(u)*sin(v));g.translate(x,y)},
V='fd9 ffd db6 852 a74 ec8 b84 632 301',H='210 863 ec8 fff ca5 752 b94 641 210',C='ffd 963 fea 641 eb7 752 ffe 853 db7 531 ffd',I='fff 988 fc8 655 fff 766 dcb 433 fff',J='322 a98 fff cba 655 b98 211',
// Цилиндр, винт, ручка
U=(r,a,b,f,h,n,o,x,y)=>{const c=G(f,-r,-r,r,r);for(let z=a;z<b;z+=2){L(z,x,y);R(r-3,6,c);n&&R(r-1,2.2,'#2107',n,1.3,o)}L(b,x,y);D(r-.4,h);R(r-.6,.7,'#fff7')},
W=(x,y,r,a)=>{g.save();g.translate(x,y);D(r+1,'#210a');g.rotate(a);D(r,G(C,1));A(`M${1-r} 0H${r-1}`,1.2,'#210');g.restore()},
N=(x,w,h,f,n,o)=>{L(-26,x,-72);B(-w,-h,2*w,h+2,2,G(f,-w,0,w,0));for(let i=0;i<n;i++)A(`M${-cos((i+o%1)/n*O/2)*w}-1V${3-h}`,.8,'#2108');g.translate(0,-h);g.scale(1,-sin(v));D(w,G(I,1))};
// Кожа
g=new OffscreenCanvas(170,110).getContext('2d');B(0,0,170,110,0,'#28040c');
for(let i=5e3;i--;){const r=n=>(sin(i*n)*1e4%1+1)/2,x=r(1)*170,y=r(7)*110,k=1.3+r(3);D(k,'#28040c',x,y);D(k*.8,'#691424',x-.3,y-.4);D(k*.3,'#a4525a',x-.6,y-.8)}
const X=g.createPattern(g.canvas,'repeat');
window.ZLeica={draw(c,t){
const q=c.width/520,P=E(23.5,24.9,t),T=t>=13&&t<23,p=t%1,n=ceil(23-t),f=E(23,23.06,t)*E(23.5,23.08,t),e=exp(-1.5*t),k=1.34/(1+30*exp(-4*t))*(1-.3*P),F=36+10*sin(t*.75)**2,o=F*.12,m=E(23.4,25,t),d='#1d0f1c',j=7*E(2.2,.7,t);
g=c.getContext('2d');g.save();g.setTransform(q,0,0,q,0,0);g.clearRect(0,0,520,999);
g.translate(260-90*e,174+60*e+3*sin(t*1.1)-64*P);g.rotate(.4*e*cos(3*t)+.012*sin(t*.9)+.02*f*sin(t*60));g.scale(k,k);M=g.getTransform();
u=-2.4*exp(-1.1*t)*cos(1.2*t)+.32*(1-.6*E(12,13,t))*sin(t*.8);v=-.17+.05*sin(t*.63+1)-.4*e;
// Фото с котом
if(m){L(-26,0,146*m-54);for(let i=6;i--;)B(-54-i,-6-i,108+2*i,136+2*i,4+i,'#00000014');B(-54,-8,108,136,4,'#fff3dc');B(-44,12,88,88,0,G('427 b46 fa5 fd8',0,12,0,100));D(27,G('fff ffd feb',11,46,27),11,46);
A('M16 97q20 0 17-16-2-8-7-10',6,d);A('M-12 60l-24-6m24 9h-25m25 3l-23 7M4 60l24-6m-24 9h25m-25 3l23 7',.9,d);Z('M-21 57V31l11 11H2l11-11v26q0 9-6 12 12 9 12 31H-27q0-22 12-31-6-3-6-12z',d);
Y(E(26.3,24.3,t));B(-45,11,90,90,0,'#cbb9a0');Y(1)}
// Корпус
L(0);g.save();g.clip(new Path2D('M-400-300H400V300H-400zM-138-68V80H138V-68z'));g.scale(1,.55);D(190,G('000 0009 0000',0,26,190),0,26);
for(let a=3;a>-.05;a-=a>1.55?.3:.1){const h=142+26*sin(a);a<.05&&g.restore();L(26*cos(a)-26,0,-37);
B(-h,-35,2*h,50,14,G(V,0,-35,0,0));B(-h,107,2*h,14,[0,0,14,14],G(V,0,107,0,121));B(-h,0,2*h,107,0,X);
Y(.8-.8*max(.1,cos(a)));B(-h,-35,2*h,156,14,'#18050e');Y(1)}
Y(1,'source-atop');B(-175,-35,350,156,0,G('fb64 a102 0004 0009',-80-u*150,-20,300));B(-175,-35,350,34,0,G('fc60 fd9a fc60',u*300-45,0,u*300+45,9));Y(1);
A('M-142-1H142M-142 107.6H142',1,'#feb');A('M-142 1H142',2,'#100b');A('M-138-29H138',.7,'#4208');A('M-136 8.6H136M-136 101H136',1.5,'#1008',5,3);A('M-136 7.6H136M-136 100H136',1.3,'#d9865a',5,3);
for(const i of[-1,1]){W(130*i,-10,3.6,i);W(130*i,114,3,2*i)}
N(-122,21,15,H,16,0);N(124,20,18,H,18,9*P);N(86,6,9-f*5,J);
for(let z=-46;z<-1;z+=4){L(z);B(-64,-99,128,30,[9,9,0,0],G(V,0,-99,0,-70))}
B(-25,-93,50,17,4,'#1a0b10');B(-22,-90.5,44,12,2.5,G('c9f 638 214 103 52a',-22,-90,22,-78));A('M-18-87.5H-6',1.4,'#fffb');
for(const x of[-46,46]){L(-2,x,-84);D(9,G(J,-9,-9,9,9));D(6.6,'#120810');D(5.6,G('fff a8f 429 103',-2,-2,8))}
// Индикатор
L(1,-98,-55);D(7,G(J,-6,-7,6,7));D(5,'#400');Y(T?exp(-3*p):.5+.5*sin(t*5));D(5,G('fdc f43 a01',-1,-1,6));D(28,G('f43a f322 f000',0,0,28));Y(1);
U(15,0,6,H,G(C,1),36,t*.1,-112,18);R(10.5,3,'#310',24,.7);W(0,0,4,.8);
// Объектив
L(0);D(96,G('000 000 000 000c 0000',0,6,96),0,6);U(76,0,4,J,G(I,.6+u));for(let a=.78;a<6;a+=O/4)W(71.5*cos(a),71.5*sin(a),2.9,a*2);
U(67,4,22,H,G(C,2+u),90,o);R(62,3.4,'#310c',72,.7,o);R(61,5.6,'#310',18,1.1,o);
U(57,22,F-9,'322 877 211 433 100','#1b1216');R(54.6,2.6,'#eda',60,.6,-o*2);R(53.8,4.2,'#ffe',12,.9,-o*2);
U(51,F-9,F,J,G(I,3.4+u*1.5));g.save();D(46,'#000');g.clip();
// Диафрагма
L(F-24);D(60,G('517 206 000',0,0,37));
const Q=36*max(.03,(.5+.12*sin(t*1.3)-(T&&.1*exp(-5*p)))*(1-f));g.rotate(Q*.04);
for(let i=9;i--;){g.rotate(O/9);Z(`M${Q} 0l20.5 56.4h-41`,G('cce 547 213 435',Q+12,16,Q-12,16));A(`M${Q} 0l20.5 56.4`,.7,'#fff9')}
for(let i=8;i--;){L(F-i*3);R(46-i*1.2,2.8,G('213 a8c 213 101 435 101 213',1.2))}
// Стекло
D(46,G('a8f1 64f3 43e6 62e9 103b',-8,-10,58));g.rotate(-u);A('M36 20A41 41 0 0 1 4 41',2.5,'#fb6b');
Y(1,'lighter');const x=-17-u*46+2*sin(t*.9),r=50*v-10.5;
for(const[k,s,f]of[[1,24,'fffc cdf5 88f0'],[-.7,11,'6af4 6af0'],[-1.2,6,'f6a6 f6a0'],[-1.7,8,'fb65 fb60']])D(s,G(f,x*k,r*k,s),x*k,r*k);
A('M-34-13A36 36 0 0 1-1-36',11,'#bcf6',13,1.5);g.restore();
R(46.4,1.4,G('fff 433 dcb 211 fff',1+u*2));
// Рычаг
L(4,113,4);g.rotate(2.5*(T?(n-E(0,.35,p))/10:E(11.6,12.8,t)*(t<13)));A('M0 0V37',14,'#0005');A('M0 0V36',10,'#421');A('M0 0V36',7.6,G(H,-5,0,5,0));L(7,113,4);W(0,0,8.5,.6);
// Цифра
if(T){L(F);const s=1+.3*exp(-5*p)*sin(13*p);g.scale(s,s);g.font=`bold ${n>9?58:76}px Arial`;const b=k=>g.measureText(n)['actualBoundingBox'+k]/2,x=b('Left')-b('Right'),y=b('Ascent')-b('Descent');
g.lineJoin='round';for(const[w,s]of[[15,'#fb61'],[10,'#fb62'],[6,'#1a0a2ecc']]){g.lineWidth=w;g.strokeStyle=s;g.strokeText(n,x,y)}g.fillStyle=G('fff ffe fdb',0,-26,0,26);g.fillText(n,x,y)}
// Вспышка
L(20);g.scale(1.5,1);Y(f,'lighter');D(120,G('fffe fec9 fb63 fa00',0,0,120));
if(j){g.resetTransform();Y(1,'copy');g.filter=`blur(${j*q}px)`;g.drawImage(c,0,0)}
g.restore()
}}
})();
