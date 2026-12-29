// ZERDE TV. ZMedal.draw(canvas,t,place), t от 0 до 12 с
(()=>{
const{sin,cos,min,max,exp,log2,sqrt,ceil,abs,acos,atan2,hypot,PI}=Math,W=544,
S=['210 531 a62 eb3 fd6 ffb fff','111 343a40 6a727a 9aa3ab c9d0d6 eef fff','210 421 843 c74 e96 fda fff'].map(s=>s.split(' ')),
L=x=>min(1,max(0,x)),
E=(a,b,t)=>(t=L((t-a)/(b-a)),t*t*(3-2*t)),
G=(h,s)=>(s.map((k,i)=>h.addColorStop(i/(s.length-1),'#'+k)),h),
C=(w=W)=>new OffscreenCanvas(w,W).getContext('2d');
let z=7;const R=()=>(z=z*16807%2147483647)/2147483647;
// Чеканка: карта высот, по ней два освещения
const T=S.map((c,p)=>[0,1].map(k=>{ 
const g=C(),I=l=>`hsl(0 0% ${l}%)`,O=(r,x=0)=>{const q=new Path2D;q.arc(x,0,r,0,7);return q}, 
F=(q,w,s,...d)=>{g.setLineDash(d);g.lineWidth=w;g.strokeStyle=s;g.stroke(q)}, 
U=(w,a,b,s,f)=>{for(let i=w;i>0;i-=s){g.lineWidth=i;g.strokeStyle=I(b-(b-a)*(i/w)**1.5);f.map?g.strokeText(...f):g.stroke(f)}}; 
g.fillStyle=I(37);g.fillRect(0,0,W,W);g.translate(272,272);g.scale(2,2); 
// Гравировка, кольца, бусины 
F(O(76),36,I(29),.9,1.5);for(let i=40;i--;g.rotate(PI/20))F(O(28,28),.6,I(31)); 
g.lineJoin=g.lineCap='round';U(13,31,92,1,O(125.5));g.setLineDash([0,7.46]);U(6,31,84,1,O(114)); 
g.setLineDash([]);U(3,35,84,.5,O(108.5));U(3,35,84,.5,O(97.5));U(2.4,27,67,.5,O(57.5)); 
if(k){const q=new Path2D;for(let i=6;i--;)q.addPath(new Path2D('M0 0V-84M-13-41L0-28 13-41M-19-65L0-46 19-65M-10-78L0-68 10-78'),new DOMMatrix().rotate(60*i));U(12,35,96,1,q)} 
else{  
const q=new Path2D('M0 0Q9-10 26 0Q9 10 0 0z'),h=g.createLinearGradient(0,-6,0,6);[43,92,55,92,43].map((l,i)=>h.addColorStop([0,.42,.5,.58,1][i],I(l)));  
U(4,35,78,1,new Path2D('M-29 70A76 76 0 0 0 29 70'));  
for(const m of[-1,1])for(let i=0;i<12;i++)for(const j of[-1,1]){g.save();g.rotate(PI/2+m*(.14+i*.225));g.translate(76,0);g.rotate(m*PI/2+j*.5);F(q,1.4,I(27));g.fillStyle=h;g.fill(q);g.restore()}  
g.font='bold 130px "Times New Roman",serif';const b=k=>g.measureText(p+1)['actualBoundingBox'+k]/2,f=[p+1,b('Left')-b('Right'),b('Ascent')-b('Descent')];  
U(11,31,96,1,f);g.fillStyle=I(96);g.fillText(...f) 
} 
// Микроцарапины 
for(let i=600;i--;){const f=R()*7,l=R()*44;F(new Path2D(`M${R()*260-130} ${R()*260-130}l${cos(f)*l} ${sin(f)*l}`),.2,i%2?'#fff1':'#0001')} 
// Эмаль выпуклая, помечена синим 
for(let i=8;i>0;i-=.5)F(O(103),i,`rgb(${76-i*3} 50 255)`); 
const Z=r=>{const b=C();b.filter=`blur(${r}px)`;b.drawImage(g.canvas,0,0);return b.getImageData(0,0,W,W).data},a=Z(1),o=Z(11),M=[5,50,37]; 
g.resetTransform();g.fillStyle=G(g.createLinearGradient(0,0,256,0),c);g.fillRect(0,0,256,1);const l=g.getImageData(0,0,256,1).data; 
return[-.55,.6].map(X=>{  
const b=C(),m=new ImageData(W,W),d=m.data;  
for(let i=W*32;i<W*W*4-W*8;i+=4){   
const u=i/4%W-272,v=(i/4/W|0)-272,D=a[i]>225,K=D?300:900,   
x=(a[i-4]-a[i+4])*.05+u/K,y=(a[i-W*4]-a[i+W*4])*.05+v/K,n=1/sqrt(x*x+y*y+1),s=(x*X-y*.55+.6)*n,h=max(0,(s+n)/1.78)**40,e=L((a[i+2]-a[i])/170),   
q=L(.09+.52*max(s,-.4*s)+1.1*h+(a[i]-o[i])/300-max(0,a[i+(X<0?-20:20)-W*20]-a[i])/600+(R()-.5)*.05)*255<<2;   
for(let c=3;c--;)d[i+c]=l[q+c]*(1-e)+e*(M[c]*(.4+s)+h*200);   
d[i+3]=255*L(264-hypot(u,v))*(.3+(1-n)*3+e+D*.45)  
}  
b.putImageData(m,0,0);  
// Копии, сжатые по ширине, для острых углов  
return[1,2,4,8].map(s=>{const h=C(W/s);h.imageSmoothingQuality='high';h.drawImage(b.canvas,0,0,W/s,W);return h.canvas.transferToImageBitmap()})})
}));
window.ZMedal={draw(c,t,p){ 
const g=c.getContext('2d'),r=S[p-1],w=-4*PI*(1-min(1,t/2.2))**2.4+E(1.3,2.8,t)*(.3+.07*sin(1.1*t-2.4)), 
k=Math.round(w/PI),a=w-k*PI,X=cos(a),Y=sin(a),H=18,D=1300,B=PI/2,q=c.width/360,f=atan2(-.1,-Y),v=acos(min(1,.1/hypot(.1,Y))), 
// Точка борта: угол, глубина 
P=(f,h)=>{const x=130*cos(f),z=h*X-x*Y,m=D/(D-z);return[(x*X+h*Y)*m,130*sin(f)*m+z*.1]}, 
K=(a,b,n,h)=>{for(let i=0;i<=n;i++)g.lineTo(...P(a+(b-a)*i/n,h))}, 
Q=(a,b,n,h,e)=>{g.moveTo(...P(a,h));K(a,b,n,h);K(b,a,n,e);g.closePath()}, 
J=(h,s)=>{g.fillStyle=G(h,[...s].map(i=>r[i]));g.fill()}, 
// Рёбра гурта, доля шага 
N=(a,b,s)=>{for(let i=ceil((f-v)/B*32);i*B/32<f+v;i++)Q((i+a)*B/32,(i+b)*B/32,1,15,-15);const y=14*sin(t);J(g.createLinearGradient(0,y-140,0,y+140),s);g.beginPath()}, 
// Заливка поверх: режим, сила, цвет 
U=(m,a,s)=>{if(a>.01){g.globalCompositeOperation=m;g.globalAlpha=a;g.fillStyle='#'+s;g.fill();g.globalAlpha=1;g.globalCompositeOperation='source-over'}}, 
V=(x,w,n=2)=>exp(-(abs(x/w)**n)); 
g.save();g.setTransform(q,0,0,q,0,0);g.clearRect(0,0,360,392);g.translate(180,192); 
g.beginPath();Q(f-v,f+v,40,H,-H);U('source-over',1,r[1]);g.beginPath(); 
Q(f-v,f+v,40,H,15);Q(f-v,f+v,40,-15,-H);N(-.33,.33,'2354321123432');N(-.25,.08,'3455543245554'); 
Q(f-v,f+v,40,H,-H);U('source-over',-Y*X,r[0]);U('color-dodge',V(a-.95,.3),'665'); 
g.beginPath();K(0,PI*2,72,H); 
if(X>.02){  
const l=P(PI,H),n=P(0,H),o=P(-B,H),b=P(B,H),A=s=>g.transform((n[0]-l[0])/260,(n[1]-l[1])/260,s,(b[1]-o[1])/260,(l[0]+n[0])/2,(o[1]+b[1])/2),  
N=u=>(u*(D-H*X)-D*H*Y)/(D*X-u*Y),d=min(t<1.5?16:10,ceil(4*X/abs(Y))),w=L(.5+(1.2+.6*sin(t*.9)-4*Y)*(t<1.2?9:1)),s=min(3,-log2(X*.75)|0),q=2.03/(1<<s);  
g.save();A(0);J(g.createConicGradient(t*.35-a*2.4,0,0),'02131041302120');g.restore();  
// Чеканка вертикальными полосами в перспективе  
[L(4-4*w),w].map((e,j)=>{if(g.globalAlpha=e)for(let u=-136;u<n[0];u+=d){const x=N(u),y=N(u+d),z=H*X-(x+y)/2*Y,m=D/(D-z),h=sqrt(max(0,18e3-min(x*x,y*y)));g.drawImage(T[p-1][k&1][j][s],(x+134)*q,272-h*2.03,(y-x)*q,h*4.06,u,z*.1-h*m,d,h*2*m)}});  
g.globalAlpha=1;U('source-over',Y*.5-.2,r[0]);  
// Живой свет  
g.globalCompositeOperation='color-dodge';  
g.save();A(-.3);let h=g.createLinearGradient(-170,0,170,0);  
for(let i=0;i<69;i++){const x=(i*5+790+a*300-24*sin(t))%420-210,y=i*5+60-460*E(0,.4,(t-1.9)/2.9%1);h.addColorStop(i/68,`hsl(40 5% ${max(48*V(x+30,36,4)+38*V(x-40,18,4),(t>1.9)*(50*V(y,30)+34*V(y,11)))}%)`)}  
g.fillStyle=h;g.fill();g.restore();  
g.save();A(0);h=new Path2D;h.arc(0,0,125,0,7);g.lineWidth=7;g.strokeStyle=G(g.createConicGradient(t*.8-a*4,0,0),'000 332 000 000 998 000 000 000 554 000 000'.split(' '));g.stroke(h);  
g.restore();g.globalCompositeOperation='source-over' 
} 
// Кант 
g.lineWidth=1;g.strokeStyle='#'+r[5]+5;g.stroke(); 
g.restore()
}}
})();