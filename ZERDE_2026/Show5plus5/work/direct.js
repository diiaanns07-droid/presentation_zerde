'use strict'
function theatre(out,assets,mk){
const W=1600,H=900, TAU=Math.PI*2, u=out.width/W, primary=out.getContext('2d',{alpha:false})
let g=primary,clockT=0
const cut=x=>Math.min(1,Math.max(0,x)),ease=x=>(x=cut(x),x*x*(3-2*x)),S=(t,a,b)=>ease((t-a)/(b-a)),ramp=(t,a,b)=>(1-Math.pow(1-cut((t-a)/(b-a)),3)),mix=(a,b,x)=>a+(b-a)*x
const ink='#0d1c1a',paper='#fff9eb',oat='#efcf98',P='Georgia',B='Segoe UI',A='Arial'
let audit=null
const font=(s,f=B,wt='normal')=>{g.font=wt+' '+s+'px "'+f+'",Arial,sans-serif'}
const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
function wash(x,y,x2,y2,col){const z=g.createLinearGradient(x,y,x2,y2);for(let [at,c] of col)z.addColorStop(at,c);return z}
function glow(x,y,r,c,f=0){let z=g.createRadialGradient(x,y,f,x,y,r);z.addColorStop(0,c);z.addColorStop(1,'rgba(0,0,0,0)');rect(x-r,y-r,2*r,2*r,z)}
function scope(fn){g.save();fn();g.restore()}
function alpha(a,fn){if(a>0.0001)scope(()=>{g.globalAlpha*=cut(a);fn()})}
function text(str,x,y,size,co=paper,f=B,wt='normal',align='left',wid=1550){
 if(!str)return;font(size,f,wt);g.fillStyle=co;g.textAlign=align;g.textBaseline='alphabetic'
 let real=g.measureText(str).width
 if(audit&&real>wid*1.022)audit.push([str,Math.round(real),wid])
 g.fillText(str,x,y,wid)
}
function tag(str,x,y,size=26,color=oat,align='left',mw=760){
 if(!str)return
 let s=str.toLocaleUpperCase('ru'),f=size
 font(f,B,'bold')
 const emp=()=>g.measureText(s).width
 const spacing=Math.max(0,Math.min(3,(mw-emp())/(s.length-1||1)))
 const st=g.letterSpacing;g.letterSpacing=spacing+'px'
 while(emp()>mw&&f>20){font(--f,B,'bold')}
 text(s,x,y,f,color,B,'bold',align,mw);g.letterSpacing=st||'0px'
}
function lines(str,maxW,f,typ=B,wt='normal',manual=false){
 if(!str)return[]
 font(f,typ,wt);return str.split('\n').flatMap(p=>{
 if(manual)return [p]
 let q=[],r=''
 for(let word of p.split(/\s+/)){
   if(r && g.measureText(r+' '+word).width>maxW){q.push(r);r=word}else r=r?r+' '+word:word
 }
 if(r)q.push(r);if(q.length>1&&q.at(-1).length<7&&q[q.length-2].includes(' ')){
 let w=q[q.length-2].split(' '),l=w.pop()+' '+q.at(-1)
 if(g.measureText(l).width<maxW){q[q.length-2]=w.join(' ');q[q.length-1]=l}
 }return q
 })
}
function fit(str,mw,maxS=70,minS=36,f=P,limit=3){
 let size=maxS;let ls
 do{ls=lines(str,mw,size,f,'normal',!!str?.includes('\n'))
 if(ls.length<=limit&&ls.every(a=>g.measureText(a).width<=mw))break
 size-=1}while(size>minS);return[ls,size]
}

function write(ls,x,y,s,mw,col,f,lh=1.165,align='left',wt='normal'){
 for(const [i,line] of ls.entries())text(line,x,y+i*s*lh,s,col,f,wt,align,mw)
}
function cover(img,x=0,y=0,w=W,h=H,fx=.5,fy=.5,z=1){
 if(typeof img==='string') img=assets[img]
 if(!img)return
 let iw=img.videoWidth||img.width,ih=img.videoHeight||img.height
 if(!iw||!ih)return
 let sc=Math.max(w/iw,h/ih)*z,sw=Math.min(iw,w/sc),sh=Math.min(ih,h/sc),sx=Math.max(0,Math.min(iw-sw,(iw-sw)*fx)),sy=Math.max(0,Math.min(ih-sh,(ih-sh)*fy))
 g.drawImage(img,sx,sy,sw,sh,x,y,w,h)
}
function contain(img,x,y,w,h){
 const im=assets[img];if(!im)return;let sc=Math.min(w/im.width,h/im.height);g.drawImage(im,x+(w-sc*im.width)/2,y+(h-sc*im.height)/2,im.width*sc,im.height*sc)
}
function round(x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r);g.closePath()}
function doc(n,t=80){
 const blue='#1d426d',dark='#1c344e',muted='#444e59',tit=(s)=>text(s,100,257,66,dark,A,'bold')
 rect(0,0,W,H,'#fff');rect(0,0,W,21,blue);text('ЗЕРДЕ',100,101,51,blue,A,'bold')
 text('Декабрь 2026 г.',1500,101,29,'#606873',A,'normal','right');rect(100,132.5,1400,3.5,blue);rect(100,137,1400,5,'#e0e5ec')
 rect(0,805,W,95,blue)
 const items=['Утверждение повестки','Основные вопросы','Результаты за год','Аналитическая часть','Разное']
 text('Пункт '+n+'. '+items[n-1],100,862,30,'white',A)
 text(n+' из 184',1500,862,30,'white',A,'normal','right')
 if(n===1){text('Годовой отчёт',100,431,106,dark,A,'bold')
 text('Итоги работы учебного центра за 2026 год',100,516,47,muted,A)
 text('Диас',100,597,32,'#666d78',A)}
 if(n===2){tit('Содержание')
 ;['Основные показатели','Результаты по направлениям','Планы на 2027 год'].forEach((s,i)=>{
 text((i+1)+'.',111,383+107*i,42,blue,A,'bold')
 text(s,196,383+107*i,44,muted,A)})}
 if(n===3){tit('Выдача сертификатов за 2026 год')
 ;[['Направление','Количество'],['Государственные учреждения','1 652'],['«Профессиональный бухгалтер РК»','358'],['Итого','2 010']].forEach(([s,v],i)=>{
 const yy=322+i*98,co=i===0?'white':dark;rect(100,yy,1400,95,[blue,'#e9eff5','#f5f8fb','#e1e9f3'][i])
 text(s,129,yy+61,i===0?32:38,co,A,i===3?'bold':'normal')
 text(v,1465,yy+61,i===0?32:39,co,A,'bold','right')})}
 if(n===4){tit('Структура выдачи сертификатов')
 const y=317
 ;[['Государственные учреждения',1652],['«Профессиональный бухгалтер РК»',358]].forEach(([s,v],i)=>{
 const top=y+i*174;text(s,106,top+37,35,muted,A)
 const w=v*.724;rect(106,top+61,w,64,i?'#7399be':'#305b8a')
 text(i?'358':'1 652',132+w,top+107,38,dark,A,'bold')})
 text('Всего выдано 2 010 сертификатов.',106,721,31,muted,A)}
}
function curtain(b,tm,maxW=730,x=91,style='normal',d=0){
 const {head,k,copy}=b,upper=style==='winner',light=style==='gift',isT=style==='intro'
 const [title,size]=fit(head,maxW,isT?94:upper?77:style==='pair'?62:76,39,P,4)
 let fs=style==='pair'?36:upper?37:39,sub=lines(copy,maxW-3,fs)
 while((sub.length>4||size*1.1*title.length+sub.length*fs*1.27>528)&&fs>31){fs--;sub=lines(copy,maxW,fs)}
 let th=title.length*size*1.10,cH=sub.length?fs*sub.length*1.27+29:0,kh=k?72:0,total=th+cH+kh
 const start=Math.max(70,(H-total)/2-3)
 if(audit &&start+total>845)audit.push(['overflow',head,start,total])
 const co=light?ink:paper,secondary=light?'#414e4d':'#efeee8',hot=light?'#905338':oat
 const move=ramp(tm,0,.8)
 alpha(S(tm,0,.5),()=>tag(k,x,start+29+7*(1-move),upper?35:31,hot,'left',maxW))
 const Y=start+kh+size*.82
 alpha(S(tm,.08,.69),()=>write(title,x,Y+(1-move)*19,size,maxW,co,P,1.10))
 const arrive=upper?2.25:Math.max(.83,d)
 alpha(S(tm,arrive,arrive+.62),()=>write(sub,x,start+kh+th+fs+22+(1-ramp(tm,arrive,arrive+.95))*16,fs,maxW,secondary,B,1.27))
}
function strip(b,tm,dark=1){
 const [ls,size]=fit(b.head,1430,55,38,P,2);let c=39;const d=lines(b.copy,1370,c,B)
 const need=(b.k?47:0)+ls.length*size*1.16+(d.length?20+d.length*1.23*c:0)
 let y=H-need-57
 if(need>2){rect(0,Math.max(0,y-200),W,H-(y-200),wash(0,y-200,0,H,[[0,'#03080700'],[.40,'#04100eb5'],[.80,'#020706ed'],[1,'#040d0cf9']]))}
 alpha(S(tm,0,.44),()=>{
 if(b.k)tag(b.k,W/2,y+24,30,oat,'center',1380)
 if(b.k)y+=47
 write(ls,W/2,y+size*.85+(1-ramp(tm,0,.58))*12,size,1430,paper,P,1.16,'center')
 })
 if(tm>1&&d.length){const k=b.k?47:0,base=H-57-d.length*1.23*c+c*.9
 alpha(S(tm,1.5,2.14),()=>write(d,W/2,base+10*(1-ramp(tm,1.5,2.25)),c,1370,'#ffdfac',B,1.23,'center'))}
}
function fantasy(x=1540,y=59){scope(()=>{g.shadowColor='#03080cee';g.shadowBlur=6; text('Фотомонтаж',x,y,23,'#fffefa',B,'normal','right')})}
function focus(b,s,t,tm,i){
 const which={system:[48],bayan:[39,41],grandpa:[34],wheel:[51],exam:[49],help:[47,52],welcome:[36,36]},who=which[s.id][i]||which[s.id][0]
 const pt={34:[989,143],36:[471,206],39:[710,213],41:[815,202],47:[1235,237],48:[1312,240],49:[1408,254],51:[870,352],52:[980,353]}
 const travel=i>0&&which[s.id][i-1]===who?t:tm
 const [cx,cy]=pt[who],a=assets.P03,zoom=1.15+1.07*S(travel+1.2,0,4.8)+.03*S(travel,3,13)
 const X=Math.max(1600-1600*zoom,Math.min(0,800-zoom*cx)),Y=Math.min(0,303-zoom*cy)
 g.drawImage(a,X,Y,1600*zoom,1200*zoom)
 let px=X+cx*zoom,py=Y+cy*zoom
 alpha(.55*S(travel,0,2.5),()=>{
 let light=g.createRadialGradient(px,py,55,px,py,471);light.addColorStop(0,'#071b1700');light.addColorStop(.33,'#0719163c');light.addColorStop(1,'#03110ded')
 rect(0,0,W,H,light)
 })
 strip(b,tm)
}
function exposure(tm){alpha(.56*Math.exp(-8*Math.max(0,tm)),()=>rect(0,0,W,H,'#fff4da'))}
function wide(b,s,t,tm,i){
 let id=b.pic,mode=b.style
 if(mode==='race'||mode==='strong'){
 const run=mode==='race',base=run?'W29':'W03',f=run?.45:.476,z=run?1.04:1
 const pose=k=>cover(k,0,0,W,H,.50,f,z)
 pose(base)
 if(id!==base){scope(()=>{
 // Photograph is constant over the runner's face and the speaker's face.
 g.beginPath()
 if(run)g.rect(0,0,579,H)
 else{g.moveTo(0,0);g.lineTo(338,0);g.lineTo(339,333);g.lineTo(408,356);g.lineTo(440,389);g.lineTo(521,391);g.lineTo(557,367);g.lineTo(649,380);g.lineTo(656,900);g.lineTo(0,900)}
 g.closePath();g.clip();pose(id)
 });fantasy()}
 strip(b,tm);return
 }
 
 const fy={P03:.03,P31:.62,P32:.69,T43:.57,T44:.58,W30:.44,W29:.45,P28:.61,P29:.61,T40:.61,T41:.61,statue:.56,laugh2:.34,toys:.4}[id]??.4
 let z=['P29','T40','P28','T41','P03','P32','P31','T43','T44'].includes(id)?1+.018*S(t,0,16):1+.060*S(t,0,12)
 if(s.id==='burn'){
  if(t<5.98){
   let v=assets.fire
   if(v&&(!('readyState' in v)||v.readyState>1))g.drawImage(v,0,0,W,H)
   else if(t<2.9)doc(4);else cover(id)
   return
  }
  z=1+.092*S(t,6,17.7);if(i===0)tm=t-6
 }
 if(false){let k=1-S(tm,0,3.1);z=1+k*.85;cover(id,0,0,W,H,.05,.15,z)}
 else cover(id,0,0,W,H,.5,fy,z)
 if(s.id==='burn'){if(t>6.25)fantasy(1541,59)}else strip(b,tm)
 if(id==='toys')fantasy()
}
function shine(t,from,to,xx=1100){
 const k=S(t,from,to)
 if(k===0||k===1)return
 scope(()=>{
 g.globalCompositeOperation='screen';g.translate(-660+(W+1330)*k,0);g.transform(1,0,-.4,1,0,0)
 rect(-350,0,700,900,wash(-350,0,320,0,[[0,'#fff3ea00'],[.42,'#fff0da07'],[.5,'#fff9ec1a'],[.65,'#fff3ea06'],[1,'#ffc9ad00']]))
 })
}
function advert(t){
 rect(0,0,W,H,'#010103')
 let fade=S(t,16.65,17.68),q=S(t,10.98,13.34),show=S(t,.08,.72)
 function line(str,y,a,z=64){alpha(a,()=>text(str,800,y+11*(1-a),z,'#fffdfa',B,'normal','center',1400))}
 if(t<17.68)alpha(show,()=>{
 if(t<6.65){
 const punch=t<3.22,cutAt=punch?.22:3.22
 cover(punch?'wheel':'lights',0,0,W,H,punch?.89:.24,.5,punch?1.1-.096*S(t,-1,3.26):1+.096*S(t,3.09,7.23))
 rect(0,0,W,H,wash(0,0,0,900,[[0,'#0201043f'],[.40,'#14000200'],[.71,'#00000072'],[1,'#010104f9']]))
 shine(t,cutAt,cutAt+2.3)
 alpha(S(t,0,.48),()=>tag('Жарнама   /   Реклама',78,83,26,'#fff7ed'))
 line(punch?'Одно касание.':'Камеры спереди и сзади.',792,S(t,cutAt,cutAt+.55)*(1-S(t,punch?2.9:6.2,punch?3.2:6.64)),65)
 if(!punch)alpha(.22*Math.exp(-6*(t-3.22)),()=>rect(0,0,W,H,'#e8edff'))
 return
 }
 const wd=mix(2026,1040,q),ht=wd*.468,z=ht/900
 const xc=800,yc=mix(450,383,q),x=xc-wd/2,y=yc-ht/2
 glow(809,485,907,'#4b0f20')
 scope(()=>{
 const shell=wash(x,y,x+wd,y+ht,[[0,'#f3d5d2'],[.19,'#501e27'],[.42,'#b17b84'],[.50,'#ebd4c6'],[.88,'#4c1c26'],[1,'#aa5658']])
 g.shadowBlur=45;g.shadowColor='#000000bd';g.shadowOffsetY=21
 round(x-20,y-20,wd+40,ht+40,86);g.fillStyle=shell;g.fill()
 })
 scope(()=>{
 round(x-15,y-15,wd+30,ht+30,81);g.fillStyle='#050305';g.fill()
 round(x,y,wd,ht,67);g.clip()
 rect(x,y,wd,ht,'#010103')
 let w=(1600+160*q)*(1.085-.084*S(t,6.45,11.25))*z,h=w*.5625
 let l=xc-w/2,r=yc-h/2
 cover('car',l,r,w,h)
 alpha(S(t,6.5,7.8)*(.35+.06*Math.sin(t*2)),()=>{
 for(const [px,py] of [[.322,.592],[.772,.597]]){
 scope(()=>{g.globalCompositeOperation='lighter';glow(l+px*w,r+py*h,81*z,'#c0d9f6');g.translate(l+px*w,r+py*h);g.scale(1,.045);glow(0,0,240*z,'#fff')})}
 })
 shine(t,7,8.6)
 alpha(q,()=>{
 round(x+25,yc-70,33,140,16.5);g.fillStyle='#000';g.fill()
 glow(x+41,yc-48,8,'#313866')
 round(703,yc+ht/2-20,194,5,2);g.fillStyle='#fefefeca';g.fill()
 })
 shine(t,12.65,14.1)
 })
 line('Цвет тёмной вишни.',155,S(t,6.6,7.1)*(1-S(t,8.63,9.10)),64)

 alpha(S(t,12.88,13.46),()=>text('iPhone 18 Pro',800,791,78,paper,B,'normal','center',1295))
 })
 if(fade>0)alpha(fade,()=>{
 rect(0,0,1600,900,'#000')
 glow(407,510,671,'#420d1f')
 const l=1-ramp(t,16.59,18.23)
 scope(()=>{g.translate(1171+57*l,457);g.scale(1.16-.12*l,1.16-.12*l);g.drawImage(assets.P15,-452,-450,900,900)})
 tag('Главный приз',98,242,32,oat)
 text('iPhone 18 Pro',94,384,100,paper,B,'bold','left',724)
 alpha(S(t,17.7,18.58),()=>text('Первое место',98,501,48,paper,P,'normal','left',731))
 alpha(S(t,19.51,20.21),()=>{text('Поздравляем,',98,628,48,oat,B);text('Дана Муратбековна!',98,691,49,oat,B)})
 shine(t,17.2,19.05)
 })
}

// A night seen through a real lens. All plates are drawn from geometry, including the sky.
let flow=0
function dice(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function plate(w,h,render){const f=mk(w,h),before=g;g=f.getContext('2d');render(g,w,h);g=before;return f}
function orb(x,y,r,c){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=c;g.fill()}
function linePath(p,color,width=1){g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.strokeStyle=color;g.lineWidth=width;g.stroke()}
function lantern(col,sharp=false){
 return plate(96,96,c=>{
 let grad=c.createRadialGradient(48,48,0,48,48,48)
 for(let [p,a] of (sharp?[[0,1],[.046,.97],[.085,.7],[.115,.38],[.22,.21],[.38,.094],[.7,.024],[1,0]]:[[0,.78],[.26,.75],[.395,.73],[.43,.84],[.45,.78],[.482,.32],[.54,.13],[.67,.06],[.8,.024],[1,0]]))grad.addColorStop(p,'rgba('+col+','+a+')')
 rect(0,0,96,96,grad)
 if(sharp)orb(48,48,2.65,'#fffef5')
 })
}
function winterKit(){
 if(winterKit.store)return winterKit.store
 const rnd=dice(64578),ran=(a,b)=>a+rnd()*(b-a),colors=['255,178,78','255,224,167','181,226,255','255,101,48','251,239,196','124,190,242']
 const blur=colors.map(c=>lantern(c)),flare=colors.map(c=>lantern(c,true))
 const cloud=plate(886,452,(c,w,h)=>{
  const pix=c.createImageData(w,h),p=pix.data
  let map=Float32Array.from({length:16384},rnd)
  const fb=(x,y)=>{const a=Math.floor(x),b=Math.floor(y),xf=ease(x-a),yf=ease(y-b),z=a+127*b
  return mix(mix(map[z&16383],map[(z+1)&16383],xf),mix(map[(z+127)&16383],map[(z+128)&16383],xf),yf)}
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
    let a=x/w,b=y/h,cx=2.3*a,cy=4*b,f=fb(cx,cy)*.57+fb(cx*2,cy*2)*.25+fb(cx*4,cy*4)*.12+fb(cx*9,cy*9)*.06
    let sky=Math.max(0,(.79-Math.abs(b-.66))*1.3),ss=sky*sky,fw=Math.exp(-15*((a-.63)**2+(b-.7)**2)),halo=Math.exp(-32*((a-.27)**2+(b-.595)**2))
    const wave=f*ss+ran(-.019,.019)
    p[i]=5+wave*26+fw*48+halo*64+ss*5
    p[i+1]=13+wave*46+fw*50+halo*51+ss*19
    p[i+2]=28+wave*71+fw*46+halo*24+ss*29
    p[i+3]=255
  }
  c.putImageData(pix,0,0)
  for(let i=0;i<730;i++)orb(rnd()*w,rnd()*h*.61,ran(.16,.8),'rgba(226,234,255,'+ran(.08,.52)+')')
 })
 const skyline=plate(1792,586,c=>{
  c.translate(0,-314)
  for(let z=0;z<3;z++){
   const base=682+z*61,sz=z*.46+1
   for(let x=-10;x<1804;){
    let w=ran(12,40)*sz,h=ran(42,143)*sz+(rnd()<.10?reroll():0)
    function reroll(){return 45*rnd()}
    if(x<510&&x>240)h*=.58
    let y=base-h,mid=x+w*.67,col=['#263749','#14263a','#071324'][z]
    rect(x,y,w,h+43,col)
    rect(mid,y,w*.34,h+43,'#03091130')
    if(rnd()<.45)rect(x+.17*w,y-6,w*.67,7,col)
    if(rnd()<.35){rect(mid,y-18,1,19,col);orb(mid,y-18,1,'#fd6949')}
    let dx=ran(3,5)*sz,dy=ran(4,7)*sz
    rect(x,y,w,1.6,'#adc3d683')
    for(let j=y+5;j<base;j+=dy){
     let group=rnd()>.72
     for(let k=x+2;k<x+w-2;k+=dx){
      if(rnd()<(group?.58:.73))continue
      let c=rnd()<.22?'#c6e2fa':rnd()<.15?'#eca963':'#ffe0aa'
      rect(k,j,dx*ran(.28,.69),dy*ran(.2,.48),c+['33','69','99','d1'][rnd()*4|0])
     }
    }
    x+=w+ran(-3,7)
   }
  }
  // The golden sphere on the open lattice of the Baiterek tower.
  const X=404,Y=465
  rect(X-9,Y+68,18,203,'#597887')
  for(let i=-17;i<=17;i++){
   let m=i/17
   c.beginPath();c.moveTo(X+m*49,Y-14+24*(1-Math.abs(m)));c.bezierCurveTo(X+m*54,Y+81,X-10*m,Y+108,X+24*m,Y+258)
   c.strokeStyle=i%2?'#becec7':'#6b8ea0';c.lineWidth=1.5;c.stroke()
  }
  glow(X,Y,158,'#ffaf4790')
  const ball=c.createRadialGradient(X-11,Y-13,3,X,Y,42)
  ;['#fff7b0','#ffe290','#edb55f','#b66624'].forEach((col,i)=>ball.addColorStop(i/3,col))
  orb(X,Y,40,ball)
  for(let j=0;j<340;j++){let d=Math.sqrt(rnd())*39,h=ran(0,TAU);orb(X+d*Math.cos(h),Y+d*Math.sin(h),ran(.3,1.5),'#fff1b15e')}
  for(let k=-6;k<=6;k++)linePath([X+7.8*k,Y+26-4.7*Math.abs(k),X+3.6*k,Y+83],'#ffe8ae9c',1.1)
  glow(X,Y,95,'#ffdd7971')
  for(let layer=0;layer<3;layer++)for(let i=0;i<135;i++){
   let x=rnd()*1792,y=ran(654,766)+34*layer,r=ran(4,18+4*layer)
   c.globalAlpha=ran(.15,.91);c.drawImage(blur[rnd()<.72?0:rnd()<.6?1:2],x-r,y-r,2*r,2*r)
  }
  c.globalAlpha=1
 })
 // Optical defocus on the city, kept in a dedicated parallax plane.
 const town=plate(1344,440,c=>{c.filter='blur(1.66px)';c.drawImage(skyline,0,0,1344,440)})
 const forest=plate(1920,695,c=>{
  c.translate(0,-205)
  const tree=(x,y,h,z)=>{
   let tone=['#102438','#071b2b','#04111d','#030d14'][z],w=h*ran(.13,.195)
   rect(x-h*.003,y-h,h*.006,h,tone)
   for(let j=0;j<95;j++){
     let v=ran(.04,1),s=rnd()<.5?-1:1,k=x+v*w*s*ran(.55,1.27),m=y-h+v*h
     let yy=m+ran(.035,.12)*h
     linePath([x,m,k,yy],tone,Math.max(1,h*.018*v))
     for(let f=0;f<8;f++){
      let q=.23+.77*f/8,X=mix(x,k,q),Y=mix(m,yy,q)
      linePath([X,Y,X+s*h*.037,Y+h*ran(-.014,.046)],tone,Math.max(1,h*.01))
     }
     if(j%3===0)linePath([x,m-2,k-3,yy-2],z>=2?'#7495aa42':'#9ab4c944',h*.0045)
   }
  }
  for(let i=0;i<50;i++){let x=rnd()*1920;tree(x,901,ran(65,154)+Math.pow(Math.abs(x-960)/960,5)*384,0)}
  for(let i=0;i<25;i++){let X=ran(0,540),x=i%2?X:1920-X;tree(x,919,ran(180,490)*(1-X/752),1)}
  tree(1843,920,626,2);tree(96,932,717,2);tree(1660,942,397,2);tree(246,940,348,3)
  rect(0,691,1920,209,wash(0,691,0,900,[[0,'#07142200'],[1,'#020912']]))
 })
 const points=Array.from({length:195},(_,i)=>{
 let a=rnd(),x=ran(-30,1930),y=(i<121?ran(657,798):838-523*Math.pow(Math.abs(x-945)/980,2.3)+ran(-91,52))
 return [x,y,i<121?ran(6,35):ran(7,68),a<.48?0:a<.77?1:a<.91?2:3,ran(0,TAU),ran(.14,.88),ran(.41,.98)]
 })
 return winterKit.store={cloud,town,forest,blur,flare,points}
}
function winterWorld(t,mode='normal'){
 let f=winterKit(),time=clockT,drift=Math.sin(.061*time),breathe=Math.cos(.139*time),blaze=mode==='honour',edge=mode==='album',night=mode==='night'
 let dx=-160+55*drift,dy=7+6*breathe
 if(!f.plates)f.plates=new Map()
 let m=night?'night':blaze?'red':edge?'edge':'cool'
 if(!f.plates.has(m)){
  f.plates.set(m,plate(1712,916,c=>{
   c.translate(56,8)
   c.drawImage(f.cloud,-86,-8,1772,920)
   c.drawImage(f.town,-96,314,1792,600)
   if(!night)rect(-56,-8,W+112,H+16,blaze?'#40071670':edge?'#030d1bbc':'#02122459')
   c.drawImage(f.forest,-160,209,1920,710)
   rect(-56,-8,1712,916,wash(0,0,0,H,[[0,'#0206134c'],[.32,'#04061700'],[.8,'#050c1827'],[1,'#070e1b66']]))
   if(blaze)glow(1258,673,740,'#a94d16a4')
  }))
 }
 scope(()=>{g.imageSmoothingQuality='low';g.drawImage(f.plates.get(m),-56+Math.round(drift*30),-8+Math.round(breathe*4))})

 scope(()=>{
   for(let [x,y,r,k,phi,freq,a] of f.points){
    let screen=x+dx,y1=y+dy+5*Math.cos(.12*time+phi)
    if(screen<-r||screen>1600+r)continue
    let intensity=a*(.65+.22*Math.sin(freq*time+phi)+.115*Math.sin(2.3*freq*time+phi))
    g.globalAlpha=intensity*(edge?.53:night?1:.77)
    g.drawImage(f.blur[k],screen-r,y1-r,2*r,2*r)
    if(r>25&&a>.64){g.globalAlpha=intensity*.66;g.drawImage(f.flare[k],screen-r*2,y1-r*2,4*r,4*r)}
   }
 })

}
function veil(left=true,strength=.89){
 alpha(strength,()=>rect(0,0,W,H,wash(left?0:1600,0,left?1004:596,0,[[0,'#050e1aeb'],[.5,'#050d1bf0'],[.7,'#050f1bcf'],[1,'#05101b00']])))
}
function spangle(x,y,r,val=1,angle=0){
 alpha(val,()=>{g.translate(x,y);g.rotate(angle)
 g.drawImage(winterKit().flare[1],-r*1.4,-r*1.4,r*2.8,r*2.8)
 for(let j=0;j<4;j++){g.rotate(Math.PI/2);let l=j%2?.56:1
 g.beginPath();g.moveTo(-r*.066,0);g.quadraticCurveTo(0,-.16*r,0,-r*l);g.quadraticCurveTo(.016*r,-r*.17,.08*r,0);g.fillStyle='#fff5cd';g.fill()}
 })
}



// Pyrotechnic trajectories, filmed at a long distance. Render only around chapter changes.
function festivalLights(time,pattern='full'){
 const f=winterKit()
 let bank=festivalLights._patterns
 if(!bank){
  bank=festivalLights._patterns=[]
  const rand=dice(197012)
  for(let r=0;r<7;r++){
   let sparks=[]
   for(let j=0;j<121;j++){
    const a=j*2.39996323+rand()*.146,z=(j+.5)/121*2-1,rad=Math.sqrt(1-z*z)*(.86+rand()*.19)
    const iv=.845+rand()*.329
    sparks.push([rad*Math.cos(a),rad*Math.sin(a),iv,rand()*6.28,rand()>.3?1:r%3===1?2:0,1+rand()*2])
   }
   bank.push(sparks)
  }
 }
 const table=pattern==='full'?[[0,171,257,173],[1.47,1443,292,195],[3.31,1169,153,98],[3.82,394,316,136],[5.26,1493,147,92],[6.35,74,188,121]]:pattern==='side'?[[.4,1209,295,218],[2.23,1462,368,149],[3.56,1005,237,145],[5.64,1234,213,166]]:[[.24,233,172,147],[2.12,637,187,122],[3.7,108,235,170],[4.33,1373,164,148]]
 scope(()=>{
  g.globalCompositeOperation='lighter'
  for(let [id,[start,x,y,r]] of table.entries()){
   let a=time-start
   if(a<0||a>4.3)continue
   if(a<.79){
    const tt=a/.79
    for(let j=0;j<14;j++){
     let p=cut(tt-.009*j),s=20-j
     g.globalAlpha=.8*(1-j/14)*S(a,0,.19)
     g.drawImage(f.flare[1],x+Math.sin(p*4.2)*9-s/2,y+(1-p)**1.44*(697-y)-s/2,s,s)
    }
    continue
   }
   a-=.79;let birth=S(a,0,.067),death=1-S(a,1.01,3.27)
   g.globalAlpha=.77*death*Math.exp(-a*5.6)
   g.drawImage(f.flare[id%2?1:0],x-284,y-284,568,568)
   const length=r*(1-Math.exp(-a*2.24)),fall=a*a*24
   for(let [ax,ay,life,phase,c,size] of bank[id]){
    let lum=birth*(1-S(a,.6*life,2.63*life))*(.56+.42*Math.sin(a*11+phase)**2)
    if(lum<.017)continue
    const mx=x+ax*length+a*5,my=y+ay*length+fall/life
    let v=3.7*Math.exp(-a*2.24)*size
    g.globalAlpha=lum*.57
    linePath([mx-ax*v*1.6,my-ay*v*1.6-fall*.066,mx,my],c===2?'#cee8ff':c?'#fff4cf':'#ff9651',.8+size*.24)
    g.globalAlpha=lum;g.drawImage(f.flare[c],mx-3.7*size,my-3.7*size,size*7.4,size*7.4)
   }
  }
 })
}
function ribbonRain(tm,mode='edges'){
 if(tm<0||tm>=8.5)return
 let rand=dice(2568),palette=['#fff6c7','#d8a95c','#d74c40','#ffe2a3','#b9893b','#efcb76']
 for(let n=0;n<118;n++){
   let sign=n%2?1:-1,t=tm-rand()*2.04,u=rand(),a=rand(),v=rand()*2+3,b=rand(),w=rand()*14+6
   if(t<0)continue
   const x=800+sign*(595-(mode==='all'?353:89)*u+(u-.44)*372+Math.sin(t*2.4+v)*48+b*41),y=-58+60*a+t*(137+b*110)+18*Math.cos(t*4+a)
   if(y>918||x>1630||x<-30)continue
   const ang=(a-.5)*3+t*(u-.54)*3.17,sx=Math.sin(t*v+a*17)
   scope(()=>{g.translate(x,y);g.rotate(ang);g.scale(sx,1);g.globalAlpha=.39+.44*Math.abs(sx);rect(-w*.24,-w*.48,w*.48,w,palette[n%6]);rect(-w*.23,-w*.47,w*.48,w*.23,'#fffde272')})
 }
}
function pinRibbon(t){
 // Foil catches a light travelling down a single thin ribbon.
 const pulse=1-S(t,1.43,2.53)
 if(pulse<.001)return
 scope(()=>{
 const sh=ramp(t,0,2.54)
 for(let j of [0,1]){
  let x=1050+j*340,yc=388+j*64,dx=j?1:-1
  const center=y=>x+Math.sin(y*.003+3.16*j)*54+dx*(632*sh*sh+.68*sh*(570-y))
  const t1=(t*.9)%1
  g.globalAlpha=pulse*.96
  for(let i=0;i<48;i++){
    let y=-20+i*20,q=center(y),r=center(y+20),w=Math.max(1,41*Math.abs(Math.cos(y*.002+sh*4.75+j)))
    g.beginPath();g.moveTo(q-w,y);g.lineTo(q+w,y);g.lineTo(r+w,y+20.5);g.lineTo(r-w,y+20.5);g.closePath()
    g.fillStyle=wash(q-w,y,q+w,y,[[0,'#5a140c'],[.04,'#f5cb86'],[.07,'#65101a'],[.4,'#ae1929'],[.54,'#c62630'],[.88,'#921523'],[.95,'#d29954'],[1,'#591017']]);g.fill()
   }
  }
 })
}



// Convex silvered glass, projected studio softboxes and glitter in the lacquer.
function glassKit(){
 if(glassKit.store)return glassKit.store
 const rnd=dice(99292)
 const ball=plate(940,940,(c,width,h)=>{
  const p=c.createImageData(width,h),d=p.data,r=width/2-2
  const ss=(x)=>Math.min(1,Math.max(0,x)),pow=Math.pow,ex=Math.exp
  const dots=Array.from({length:46},()=>[rnd()*TAU,(rnd()-.5)*.8])
  const sq=x=>x*x
  for(let j=0,k=0;j<h;j++)for(let i=0;i<width;i++,k+=4){
   const x=(i+.5-width/2)/r,y=(j+.5-h/2)/r,q=x*x+y*y
   if(q>=1)continue
   const z=Math.sqrt(1-q),rho=Math.sqrt(q),f=.04+.96*pow(1-z,5)
   const light=ss(.51*z-.51*x-.68*y),brown=ss(.52*x+.39*z+.74*y),core=ss(1-Math.hypot(x+.33,y+.43)*.69)
   const reflection=Math.max(0,.94*z+.13*x+.35*y),low=ex(-16*sq(y-.5+.46*q))
   const h1=ex(-12*sq(y-.89+.76*x*x)-sq(x)*1.5)
   const window=(x+.05*y*y)/Math.max(.1,1-.29*q),height=(y+.08*x*x)/Math.max(.1,1-.29*q)
   const inside=(u,x0,x1,soft=.015)=>ss((u-x0)/soft)*ss((x1-u)/soft)
   const frame=(inside(window,-.62,-.438)+inside(window,-.413,-.215))*(inside(height,-.68,-.467)+inside(height,-.449,-.233))
   const glint=ex(-69*(sq(x+.39)+sq(y+.41)))
   const softbox=ex(-29*sq(window-.55)-13*sq(height+.36))
   const fringe=ex(-76*sq(rho-1))
   let a=37+147*pow(core,2.2)+59*light+17*brown+40*h1+22*fringe,b=2+9*core+14*light+2*low+6*h1,e=11+23*core+13*light+6*fringe+7*h1
   let leather=1-.53*low-.21*reflection
   let base=a*leather,lightness=3.4*(rnd()-.5)+1.3*Math.sin(370*x+238*y)+2.7*Math.sin(y*33+x*18)*Math.sin(44*x-y*17)
   let rim=f*(.28+1.4*ss(-x-.2*y)+.72*ss(x+.3*y)),moon=ex(-400*sq(q-.78)-6*sq(x+.47)-2*sq(y+.65))
   let lightSky=frame*(.47-.38*y)+.82*glint+.22*softbox+.27*moon
   let caustic=ex(-360*sq(rho-.922)-10*sq(x-.56)-5*sq(y-.72))
   const sparkle=rnd()>.991?rnd()*63:0
   const flash=.9*lightSky+.59*caustic
   d[k]=base+182*flash+136*rim+lightness+sparkle
   d[k+1]=b*leather+206*flash+174*rim+lightness*.52+sparkle*.7
   d[k+2]=e*leather+195*lightSky+71*caustic+218*rim+lightness*.46+sparkle*.63
   d[k+3]=255*ss((1-q)*230)
  }
  c.putImageData(p,0,0)
  c.translate(470,470);c.scale(468,468)
  c.beginPath();c.arc(0,0,1,0,TAU);c.clip()
  const lit=winterKit()
  for(let j=0;j<3;j++){
   for(let i=0;i<56;i++){
    let a=i/56*TAU,b=.81+.08*Math.cos(a*4+j)+.041*rnd(),x=b*Math.sin(a),y=.34+j*.07+.1*Math.sin(a*5)-.66*x*x+.024*rnd()
    if(y<0)continue
    if((x>-.32&&x<.38)&&rnd()>.13)continue
    let rad=.022+rnd()*.079
    scope(()=>{c.translate(x,y);c.rotate(Math.atan2(y,x));c.scale(.54,.9)
     c.globalAlpha=.15+.65*rnd();c.drawImage(lit.blur[rnd()>.19?0:1],-rad,-rad,2*rad,2*rad)})
   }
  }
  for(let j=0;j<2;j++)for(let i=0;i<21;i++){
   let t=i*.118-.44,x=-.32+Math.sin(t)*1.405,y=-.324+Math.cos(t*2)*.057,x1=x*.92,y1=y-x*x*.5-.35*j
   let r=.04+rnd()*.059
   if(x1<-.62||x1>.87||y1<-.96)continue
   c.globalAlpha=(.2+.61*rnd())*.84;c.drawImage(lit.flare[rnd()<.25?2:0],x1-r,y1-r,2*r,2*r)
  }
  c.globalAlpha=1
  // Very fine gilded band painted around the foot, projected through the curvature.
  for(let i=0;i<22880;i++){
   let x=rnd()*2-1
   let y=.746-.426*x*x+.021*Math.cos(32*x)+rnd()*.010
   if(i%6===0)y+=.05
   if(i%7===0)y-=.027
   if(i%10===0)y+=.098*rnd()-.038
   if(x*x+y*y>.989)continue
   let a=rnd()
   orb(x,y,.0009+rnd()*.0020,a<.53?'#ffd886':a<.66?'#8d451c':'#fff0ba')
  }
  c.lineWidth=.0025;c.strokeStyle='#fff2cd72';c.beginPath();c.arc(0,0,.993,0,TAU);c.stroke()
 })
 const crown=plate(240,210,c=>{
  c.translate(120,165)
  const gold=wash(-98,-36,98,-45,[[0,'#3b1603'],[.08,'#b4742c'],[.19,'#f6d477'],[.24,'#fff9d1'],[.36,'#98520b'],[.52,'#e6a94a'],[.69,'#814a15'],[.83,'#bc7d2b'],[.89,'#fff3cd'],[1,'#734010']])
  c.lineWidth=8;c.strokeStyle=gold
  c.beginPath();c.ellipse(0,-94,27,45,.13,0,TAU);c.stroke()
  c.fillStyle=gold
  c.beginPath();c.moveTo(-85,-78);c.bezierCurveTo(-61,-84,69,-88,86,-74);c.lineTo(97,16)
  for(let n=0;n<13;n++)c.quadraticCurveTo(89.5-14.85*n,29,82-14.85*n,13)
  c.closePath();c.fill()
  for(let n=0;n<15;n++){
   let x=-89+n*12.6
   linePath([x*.93,-62,x,15],'#421f05a0',3)
   linePath([x*.93+3,-62,x+3,12],'#fff2adab',3)
  }
  for(let j of [-76,-65,2,8]){rect(-93,j,186,5,gold);rect(-93,j+4,186,1.3,'#281100b0')}
 })
 let dust=Array.from({length:650},()=>{let a=rnd()*TAU,L=Math.sqrt(rnd())*.985;return [Math.cos(a)*L,Math.sin(a)*L,rnd()*6.28,rnd()*1.6+.4]})
 return glassKit.store={ball,crown,dust}
}
function bauble(t,pull=0,photo='',cx=1195,cy=73,rad=252,drop=0){
 let k=glassKit(),time=clockT,pend=.022*Math.sin(time*1.085)+drop*.126*Math.sin(t*3.2),y=405
 const XX=cx-y*Math.sin(pend),YY=cy+y*Math.cos(pend),z=Math.pow(4.48,pull)
 let r=rad,X=mix(XX,800,pull),Y=mix(YY,450,pull)
 scope(()=>{
  g.translate(X,Y);g.scale(z,z);g.rotate(pend*(1-pull));g.translate(0,-drop*740)
  const metal=wash(-2,0,2,0,[[0,'#784818'],[.37,'#fff2be'],[.62,'#d49132'],[1,'#996124']])
  rect(-1.55,-y,3.1,y-r+1,metal)
  linePath([-1,-y,1,-y+36,-1,-y+76,1,-y+105],'#ffffffb0',.9)
  glow(0,-20,r*1.56,'#ed692432')
  g.drawImage(k.ball,-1.004*r,-1.004*r,r*2.008,r*2.008)
  if(photo&&assets[photo]){
   let rr=r*.989,im=assets[photo],f=im.width/im.height,appear=.14+.86*S(pull,0,.71)
   scope(()=>{
    g.beginPath();g.arc(0,0,rr,0,TAU);g.clip()
    const w=mix(2.06*r,W/z*(1+.012*(1-pull)),S(pull,.43,1)),h=mix(2.06*r,w*H/W,S(pull,.44,.99))
    alpha(appear,()=>cover(photo,-w/2,-h/2,w,h,.5,photo==='P03'?.12:.62))
    alpha((1-S(pull,.42,.95))*.79,()=>g.drawImage(k.ball,-r,-r,r*2,r*2))
   })
  }
  alpha(1-S(pull,.3,.8),()=>{
   for(let [x,yy,phi,r1] of k.dust){
    let a=.5+.5*Math.sin(phi+time*(2+r1*.65))
    if(a<.94)continue
    let b=(a-.94)/.06
    if(r1>1.93&&b>.6)spangle(x*r,yy*r,4.1*r1,b,.26)
    else rect(x*r,yy*r,r1,r1,'rgba(255,230,188,'+b+')')
   }
   spangle(-.505*r,-.475*r,24,.54+.39*Math.cos(time*1.9),.26)
   spangle(.79*r,.494*r,11,.42+.37*Math.cos(time*2),.10)
  })
  g.drawImage(k.crown,-.212*r,-1.251*r,.424*r,.371*r)
 })
}


// Transparent fir bough. All procedural work happens once, before the first frame.
function spruce(t,mode='edge'){
 const build=()=>{
  const pi=Math.PI,cos=Math.cos,sin=Math.sin,hyp=Math.hypot
  let seed=31421891
  function rand(){ seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296 }
  const r=(lo,hi)=>lo+rand()*(hi-lo)
  const sat=v=>Math.min(255,Math.max(0,v|0))
  const col=(R,G,B)=>'rgb('+sat(R)+','+sat(G)+','+sat(B)+')'
  const originX=686,originY=-80,boxW=964,boxH=306,dens=1.5
  const create=()=>mk(boxW*dens,boxH*dens)
  const base=create(),dc=base.getContext('2d')
  dc.scale(dens,dens);dc.translate(-originX,-originY);dc.lineCap='round'
  function pen(path,width,c) {dc.lineWidth=width;dc.strokeStyle=c;dc.beginPath();dc.moveTo(path[0],path[1]);if(path.length===4)dc.lineTo(...path.slice(2));else dc.quadraticCurveTo(...path.slice(2));dc.stroke()}
  function poly(p,s){dc.beginPath();dc.moveTo(p[0],p[1]);for(let k=2;k<p.length;k+=2)dc.lineTo(p[k],p[k+1]);dc.fillStyle=s;dc.fill()}
  function roundDot(x,y,rx,ry,ang,c){dc.beginPath();dc.ellipse(x,y,rx,ry,ang,0,pi*2);dc.fillStyle=c;dc.fill()}
  const quad=(p,u)=>{
   let q=1-u
   return [q*q*p[0]+2*q*u*p[2]+u*u*p[4],q*q*p[1]+2*q*u*p[3]+u*u*p[5]]
  }
  const cable=[
    [1644,38,1554,107,1486,57],[1486,57,1407,202,1291,78],[1291,78,1238,38,1195,73],
    [1195,73,1134,224,980,106],[980,106,942,72,914,106],[914,106,844,187,786,101]
  ]
  const lamps=[]
  for(const [j,places] of [[0,[.32,.75]],[1,[.17,.51,.8]],[2,[.51]],[3,[.12,.39,.65,.88]],[4,[.42]],[5,[.23,.62,.92]]]){
   for(const u of places){
    let [x,y]=quad(cable[j],u),a=r(-1.1,1.1),s=r(.72,1.17)
    lamps.push({x,y,a,s,px:x+sin(a)*12*s,py:y+cos(a)*12*s,phase:r(0,pi*2),rate:r(.84,1.4)})
   }
  }
  function branch(p,size,depth=1,needleSize=1){
   let len=hyp(p[4]-p[0],p[5]-p[1])
   let light=depth
   pen(p,size*1.15,'#0b0e08');pen(p,size*.89,col(90*light,54*light,27*light))
   pen([p[0],p[1]-size*.31,p[2],p[3]-size*.31,p[4],p[5]-size*.31],size*.21,col(172*light,126*light,74*light))
   // Spruce needles spiral around the twig and taper toward the new growth.
   let count=Math.round(len*1.47),needles=[]
   let nearest=lamps.filter(L=>L.px>=Math.min(p[0],p[4])-110&&L.px<=Math.max(p[0],p[4])+110)
   let baseHue=r(-4,4)
   for(let j=0;j<count;j++){
    const a=(j+.5)/count, [x,y]=quad(p,a)
    const da=Math.atan2((1-a)*(p[3]-p[1])+a*(p[5]-p[3]),(1-a)*(p[2]-p[0])+a*(p[4]-p[2]))
    const azimuth=j*2.39996+r(-.2,.2)+p[0],side=cos(azimuth),z=sin(azimuth)
    const tilt=r(.83,1.43)*(1-.54*Math.pow(a,4)), co=cos(tilt),si=sin(tilt)
    const f=r(18,34)*needleSize*(1-.20*a*a)
    const dx=(cos(da)*co-sin(da)*si*side)*f,dy=(sin(da)*co+cos(da)*si*side)*f+f*.07
    const n=hyp(dx,dy),vx=dx/n,vy=dy/n
    const far=x+dx,bottom=y+dy, bend=r(-.102,.063)*n
    const midX=x+dx*.48-vy*bend,midY=y+dy*.48+vx*bend
    let fall=0
    for(const L of nearest){
     const d2=(far-L.px)**2+(bottom-L.py)**2
     if(d2<5800)fall+=L.s*(1-d2/5800)**4
    }
    needles.push({x,y,far,bottom,midX,midY,z,fall,rad:r(.38,1.1)*needleSize,vx,vy,lum:(r(.48,1.23)+a*.18)*(.84+z*.28+vy*-.18)})
   }
   needles.sort((a,b)=>a.z-b.z)
   for(const {x,y,far,bottom,midX,midY,z,fall,rad,vx,vy,lum} of needles){
    const nx=-vy*rad,ny=vx*rad
    let dl=lum*depth*r(.85,1.14),gold=fall*depth*(r(.17,1.5)+.42*z)
    let R=10+dl*35+baseHue+gold*115,G=14+dl*56+gold*64,B=9+dl*24+gold*12
    dc.beginPath();dc.moveTo(x,y)
    dc.quadraticCurveTo(midX+nx*1.75,midY+ny*1.75,far,bottom)
    dc.quadraticCurveTo(midX-nx*1.52,midY-ny*1.52,x,y)
    dc.fillStyle=col(R,G,B);dc.fill()
    if(z>-.1&&rand()<.76){
     let k=r(1.06,1.8)
     pen([x+(midX-x)*.70,y+(midY-y)*.70,midX+(far-midX)*.76+nx*.3,midY+(bottom-midY)*.76+ny*.3],rad*.55,col(k*R,k*G,k*B))
    }
    if(rand()<.45&&z>-.3)pen([x,y,midX*.56+x*.44,midY*.56+y*.44],rad*.89,col(R*.36,G*.43,B*.36))
    if(gold>.8&&z>.22&&rand()>.59)roundDot(far,bottom,1.4,.48,Math.atan2(vy,vx),col(212+gold*65,118+gold*52,60+gold*14))
   }
  }
  // The concealed branch forks are hand placed to leave a gap around the bauble.
  const back=[
   [1644,-16,1478,15,1283,-12],[1535,-9,1510,59,1435,79],[1450,5,1393,71,1326,95],
   [1452,4,1346,12,1323,-55],[1368,28,1230,13,1166,-43],[1335,44,1272,31,1133,27],
   [1291,52,1151,18,1056,1],[1190,65,1094,30,994,7],[1095,74,1014,36,953,47],
   [1053,83,935,77,894,19],[1008,77,903,103,823,58],[968,93,891,160,790,152],
   [1560,11,1570,96,1502,167],[1560,12,1630,103,1608,143],[1540,55,1470,143,1378,149],
   [1424,42,1374,112,1303,173],[1371,50,1326,123,1251,127],[1174,62,1117,132,1038,171],
   [1091,89,1061,123,938,151],[1005,103,949,176,871,166]]
  for(const p of back)branch(p,3.45,r(.36,.58),r(.85,1.16))
  branch([1650,-20,1464,3,1195,73],10,.62,.79)
  branch([1195,73,990,109,749,135],7.8,.67,.76)
  const mid=[
   [1641,-18,1605,36,1513,86],[1542,5,1501,116,1402,137],[1511,21,1539,93,1491,149],
   [1484,9,1381,66,1327,33],[1435,19,1408,87,1336,111],[1410,28,1335,130,1253,158],
   [1368,36,1299,18,1269,-42],[1346,39,1238,95,1160,62],[1299,49,1230,17,1177,-11],
   [1226,67,1143,32,1094,-30],[1175,74,1140,138,1064,139],[1121,84,1037,77,931,8],
   [1050,92,1025,128,948,161],[1017,98,930,84,865,39],[944,108,868,91,811,85],
   [915,112,889,147,802,167],[898,114,834,103,755,106],[839,123,798,131,749,141]]
  for(const p of mid)branch(p,r(2.5,4.7),r(.69,.92),r(.82,1.23))
  // Fine dark double conductor with a slight twist, lit by its own bulbs.
  for(const p of cable){
   pen(p,2.9,'#10140c'); pen(p,1.53,'#504129')
   for(let j=1;j<91;j++){
    let [x1,y1]=quad(p,(j-1)/90),[x2,y2]=quad(p,j/90)
    pen([x1+.67*sin(j*.66),y1+.56*cos(j*.66),x2+.67*sin((j+1)*.66),y2+.56*cos((j+1)*.66)],.88, j%8<2?'#907454':'#292919')
   }
  }
  for(const [k,L] of lamps.entries()){
   dc.save();dc.translate(L.x,L.y);dc.rotate(-L.a);dc.scale(L.s,L.s)
   pen([0,0,0,7],4.4,'#09110d');pen([-.6,.4,-.6,7],1.7,'#ae8c4e')
   roundDot(0,7,3.4,1.8,0,'#4a391f');roundDot(0,7.9,3.4,1.5,0,'#ca8e49')
   roundDot(0,12.2,3.4,5.5,0,'#fbb440');roundDot(-.3,12.2,2.35,4.35,0,'#fffcca')
   roundDot(-1.3,11,1.12,2.1,.18,'#ffffff')
   dc.restore()
  }
  for(const p of [[1639,1,1623,75,1552,138],[1581,7,1527,77,1471,101],[1473,10,1447,75,1384,84],
     [1439,14,1373,53,1293,42],[1352,36,1300,103,1243,117],[1287,55,1175,16,1137,13],
     [1168,74,1118,55,1054,26],[1112,82,1038,114,986,123],[953,107,930,150,898,150],[882,113,815,99,759,118]]){
    branch(p,2.42,r(.95,1.15),r(.85,1.18))
  }
  const shine=mk(240,240),sc=shine.getContext('2d')
  const z=sc.createRadialGradient(120,120,0,120,120,120)
  for(const [a,c] of [[0,'#fffff3ff'],[.045,'#fffeddf9'],[.097,'#ffca6fdd'],[.19,'#ffab3b82'],[.36,'#ff801a39'],[.7,'#ff72140f'],[1,'#ee620000']])z.addColorStop(a,c)
  sc.fillStyle=z;sc.fillRect(0,0,240,240)
  function small(c,w,h){
    const temp=mk(w,h),d=temp.getContext('2d')
    d.imageSmoothingEnabled=true;d.imageSmoothingQuality='high'
    d.drawImage(c,0,0,w,h)
    return temp
  }
  // Filter once, avoiding subpixel shimmer from distant needles.
  const corner=small(small(base,723,230),362,115),halo=small(shine,46,46)
  return {base,corner,shine,halo,originX,originY,boxW,boxH,lamps}
 }
 const b=spruce.res||(spruce.res=build())
 const {base,shine,originX,originY,boxW,boxH,lamps}=b
 function place(x,y,baseAngle,scale,phase){
  const tt=t+phase
  g.save();g.translate(x,y);g.rotate(baseAngle+.0025*Math.sin(.81*tt)+.00085*Math.sin(1.97*tt+.2));g.scale(scale,scale)
  g.translate(-1195,-73)
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='low';g.drawImage(scale<1?b.corner:base,originX,originY,boxW,boxH)
  g.globalCompositeOperation='screen'
  const master=g.globalAlpha
  for(const [j,L] of lamps.entries()){
   let h=.5+.5*Math.sin(tt*L.rate*2.15+L.phase+.26*Math.cos(tt*3+L.phase))
   let chase=(.5+.5*Math.cos(j*.62+tt*1.7))**6
   let v=.5+.35*h+.15*chase
   let size=(scale<1?64:48)*L.s*(.82+.18*v)
   g.globalAlpha=master*v
   g.drawImage(scale<1?b.halo:shine,L.px-size,L.py-size,2*size,2*size)
  }
  g.restore()
 }
 if(mode==='hero')place(1195,73,0,1,0)
 else{
  place(1488,46,-.258,.322,1.2)
  place(111,855,Math.PI-.213,.319,2.72)
 }
}




// 3D projection of rigid photo stock, with a raking light and a soft landing.
// Call inside theatre(), with local shot time and duration, both in seconds.
function kineticPrints(keys,t,duration=6,mode='burst'){
 const ids=(Array.isArray(keys)?keys:String(keys).trim().split(/\s+/)).filter(Boolean).slice(0,4)
 const n=ids.length,n4=n===4,story=mode==='story',len=Math.max(1.2,duration||6)
 const cache=kineticPrints._stock||(kineticPrints._stock=new Map())
 const groups=ids.join('|'),hash=groups.split('').reduce((a,b)=>(Math.imul(31,a)+b.charCodeAt(0))>>>0,0)
 const side=hash%2?1:-1
 const time=cut(t/len)
 const camera=S(time,0,1)
 const zoom=1+(.021+.004*(hash%3))*camera
 const cy=story?348:450
 const tempo=Math.min(1,len/(n4?4.5:4.1)),beat=.405*tempo
 const planeHeight=story?(n4?449:530):(n4?528:641)
 const planeWidth=n4?346:461
 const pitch=n4?373:493
 const angle=n4?[.055,-.034,.033,-.061]:[-.060,.024,.059]
 const lift=n4?[-18,21,-24,6]:[9,-18,14]
 const shape=(p)=>{g.beginPath();g.moveTo(p[0][0],p[0][1]);for(let k=1;k<p.length;k++)g.lineTo(p[k][0],p[k][1]);g.closePath()}
 function stock(key,image,w,h){
  if(!image||!image.width)return null
  const scale=Math.max(1,Math.min(2.4,Math.ceil(u*1.18*10)/10))
  const id=[key,w,h,scale].join(':')
  if(cache.has(id))return cache.get(id)
  if(cache.size>=14)cache.delete(cache.keys().next().value)
  const sheet=mk(Math.ceil(w*scale),Math.ceil(h*scale)),c=sheet.getContext('2d',{alpha:false})
  c.scale(sheet.width/w,sheet.height/h)
  const border=n4?9.2:11.4
  const space=w-2*border,high=h-2*border-4
  const ivory=c.createLinearGradient(0,0,w,h)
  ivory.addColorStop(0,'#f7f2e7');ivory.addColorStop(.45,'#fffdf5');ivory.addColorStop(1,'#e9e1d1')
  c.fillStyle=ivory;c.fillRect(0,0,w,h)
  c.strokeStyle='#fffdf8';c.lineWidth=1.2;c.strokeRect(.6,.6,w-1.2,h-1.2)
  // Fixed grain on the edges, never on the subjects.
  let seed=23
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  c.fillStyle='#6a46250e'
  for(let j=0;j<2400;j++){
   let x=random()*w,y=random()*h
   if(j&1)x=j&2?w-random()*border:random()*border
   else y=j&2?h-random()*(border+4):random()*border
   c.fillRect(x,y,.75,.75)
  }
  const fx=({T12:.252,T15:.44,W17:.85,T25:.46})[key]??.5
  const fy=({T12:.515,T25:.30,P16:.38,P21:.39,P14:.35,P08:.65,W24:.43,W31:.51,T03:.56,W14:.36,W15:.27,W16:.17})[key]??.45
  const magnify=({T12:1.38,T25:1.028})[key]||1
  const fit=Math.max(space/image.width,high/image.height)*magnify
  const sw=space/fit,sh=high/fit
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
  c.drawImage(image,(image.width-sw)*fx,(image.height-sh)*fy,sw,sh,border,border,space,high)
  c.strokeStyle='#261a1225';c.lineWidth=.9;c.strokeRect(border,border,space,high)
  cache.set(id,sheet);return sheet
 }
 // Seven prefiltered shadow mattes keep large blurs off the real-time path.
 function cast(w,h,height,sn,cs){
  const z=height/363
  const bank=kineticPrints._shade||(kineticPrints._shade=[])
  const step=6*z,lo=Math.min(5,Math.floor(step)),blend=step-lo
  const draw=(index,weight)=>{
   if(weight<.001)return
   if(!bank[index]){
    const sheet=mk(224,240),ctx=sheet.getContext('2d')
    ctx.shadowColor='#000';ctx.shadowOffsetX=320
    ctx.shadowBlur=3.7+1.54*index;ctx.fillStyle='#000'
    ctx.fillRect(40-320,40,144,160)
    bank[index]=sheet
   }
   g.globalAlpha=weight*(.65-.45*z)
   g.drawImage(bank[index],-112*w/144,-120*h/160,w*224/144,h*240/160)
  }
  g.save()
  g.translate(-height*.27-4,height*.52+9)
  g.transform(1,0,.27*sn,cs-.52*sn,0,0)
  draw(lo,1-blend);draw(lo+1,blend)
  g.restore()
 }
 scope(()=>{
  g.imageSmoothingQuality='low'
  g.translate(800,cy)
  g.scale(zoom,zoom)
  g.translate(-800,-cy)
  winterWorld(t,'album')
  if(story)rect(0,545,W,355,wash(0,545,0,900,[[0,'#051c1800'],[.6,'#0315108e'],[1,'#02110fd7']]))
  // Composite the landed photographs once while the background stays live.
  const settled=t>(n-1)*beat+1.41*tempo
  const original=g
  const token=groups+mode+u
  let layer
  if(settled){
   const old=kineticPrints._rest
   if(old&&old.id===token){g.drawImage(old.layer,0,0,W,H);return}
   const scale=Math.max(1,Math.min(u*1.16,2.25))
   layer=mk(Math.round(W*scale),Math.round(H*scale))
   g=layer.getContext('2d');g.scale(layer.width/W,layer.height/H)
   g.imageSmoothingQuality='low'
  }
  try{
  for(let i=0;i<n;i++){
   const key=ids[i],source=assets[key],age=(t-i*beat)/tempo+.145
   if(age<0||!source)continue
   const localX=i-(n-1)/2,edge=Math.sign(localX)
   const orient=edge||side
   const a0=angle[i]*side
   const w=planeWidth
   // A square portrait and a full-length portrait need different paper.
   const ar=source.width/source.height
   const h=ar>1.14?Math.round(w/ar)+5:n4&&ar>.8?Math.round(w/(Math.min(.93,ar))):key==='T12'?392:planeHeight
   const img=stock(key,source,w,h)
   if(!img)continue
   const q=cut(age/.815),air=1-q*q,decay=(1-q)*(1-q)
   const rest=Math.max(0,age-.815)
   const damp=Math.exp(-rest*11),rebound=rest<.35?Math.sin(rest/.35*Math.PI)*damp:0
   const height=363*air+23*rebound
   const x=800+localX*pitch+orient*(edge?540:180)*decay+48*side*air*air+orient*(7*damp-11*rebound)
   const y=cy+lift[i]*side-(edge?525:777)*decay-86*air*air-9*damp+17*rebound
   const angleZ=a0+orient*(.37*decay+.074*air)-orient*(.017*damp-.026*rebound)
   const tilt=(.47+.12*(i%2))*(1-q*q)+.041*rebound
   const sn=Math.sin(tilt),cs=Math.cos(tilt),focal=1650
   const cos=Math.cos(angleZ),sin=Math.sin(angleZ)
   // Perspective pole transformed into the plane of this print.
   const ex=(x-800)*cos+(y-450)*sin,ey=-(x-800)*sin+(y-450)*cos
   function scan(v){
    const y0=(v-.5)*h
    const magn=focal/(focal-height+y0*sn)
    return [(magn-1)*ex,(magn-1)*ey+y0*cs*magn,w*.5*magn]
   }
   const top=scan(0),bottom=scan(1)
   const poly=[[top[0]-top[2],top[1]],[top[0]+top[2],top[1]],[bottom[0]+bottom[2],bottom[1]],[bottom[0]-bottom[2],bottom[1]]]
   scope(()=>{
    g.translate(x,y);g.rotate(angleZ)
    cast(w,h,height,sn,cs)
    scope(()=>{g.translate(-.57,2.28);shape(poly);g.fillStyle='#967e60';g.fill()})
    if(tilt<.0009)g.drawImage(img,top[0]-top[2],top[1],2*top[2],bottom[1]-top[1])
    else {
     // A pinhole camera: project scan lines on the tilted physical sheet.
     g.save();shape(poly);g.fillStyle='#faf7ed';g.fill();g.clip()
     const bands=8+Math.ceil(84*sn)
     let a=top
     for(let j=0;j<bands;j++){
      let b=scan((j+1)/bands)
      let x0=(a[0]+b[0]-a[2]-b[2])*.5
      g.drawImage(img,0,j*img.height/bands,img.width,img.height/bands,x0,a[1],a[2]+b[2],b[1]-a[1]+(j<bands-1?.96/u:0))
      a=b
     }
     g.restore()
    }
    const reflect=S(age,.065,.48)*(1-S(age,.735,1.17))
    if(reflect>.00001){
     scope(()=>{
      shape(poly);g.clip()
      const mid=mix(-w*1.12,w*1.08,S(age,.07,1.08))
      const grad=wash(mid-w*.59,-55,mid+w*.59,55,[[0,'#fff2d100'],[.29,'#fff2d109'],[.46,'#fff9ee25'],[.53,'#fff6de35'],[.69,'#fff2d018'],[1,'#fff7e500']])
      g.globalCompositeOperation='screen';g.globalAlpha*=reflect
      rect(-w*1.6,-h,w*3.2,h*2,grad)
     })
    }
   })
  }
  }finally{g=original}
  if(layer){kineticPrints._rest={id:token,layer};g.drawImage(layer,0,0,W,H)}
 })
}



// The final album. tm is local time in seconds. Draw on top of the winter table.
function reunion(tm){
 const t=Math.max(0,tm)
 const cards=[
  // id, centre, image height, mount, final roll, cue, origin, approach
  ['P03',418,301,504,11,-.032,0,418,301,0],
  ['P11',939,305,480,10,.044,1.75,603,-373,-1],
  ['P12',1302,336,434,10,-.043,2.36,1950,394,1],
  ['P07',127,700,207,7,-.061,3.05,282,392,-1],
  ['W03',315,714,219,7,.032,3.56,331,343,1],
  ['P21',499,702,206,7,-.047,4.06,446,388,-1],
  ['W05',669,713,208,7,.049,4.57,580,349,1],
  ['P02',882,702,197,7,-.044,5.08,617,385,-1]
 ]
 const zoom=S(t,1.04,4.24)
 const quiet=S(t,6.3,22.85)
 const z=mix(1.468+.049*S(t,0,1.65),1,zoom)+.011*quiet
 const camX=mix(800,418,zoom)-3*quiet
 const camY=mix(455,301,zoom)-2.7*quiet
 const tray=reunion._tray||(reunion._tray={})
 const scale=Math.max(1,Math.min(2,u*1.17))
 function mount(i){
  const [key,,,ih,b]=cards[i],img=assets[key]
  if(!img||!img.width)return null
  if(tray[key])return tray[key]
  const iw=ih*img.width/img.height,w=iw+b*2,h=ih+b*2+2,s=i?scale:Math.max(1.77,scale)
  const sheet=mk(Math.ceil(w*s),Math.ceil(h*s)),ctx=sheet.getContext('2d',{alpha:false})
  ctx.scale(sheet.width/w,sheet.height/h)
  const base=ctx.createLinearGradient(0,0,w*.6,h)
  base.addColorStop(0,'#fffdf7');base.addColorStop(.55,'#fbf5e9');base.addColorStop(1,'#eadfcf')
  ctx.fillStyle=base;ctx.fillRect(0,0,w,h)
  let seed=411+i
  const grain=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
  ctx.fillStyle='#6434120f'
  for(let k=0;k<(w+h)*2.7;k++){
   const xx=k%2?grain()*w:k&2?grain()*b:w-grain()*b
   const yy=k%2?k&2?grain()*b:h-grain()*(b+2):grain()*h
   ctx.fillRect(xx,yy,.75,.75)
  }
  ctx.strokeStyle='#fffdfa';ctx.lineWidth=.98;ctx.strokeRect(.49,.49,w-.98,h-.98)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,b,b,iw,ih)
  ctx.lineWidth=.83;ctx.strokeStyle='#230e072c';ctx.strokeRect(b,b,iw,ih)
  return tray[key]={sheet,w,h}
 }
 function shadow(w,h,air,cos,sin){
  // The contact shadow follows the light from the upper left. The footprint
  // broadens as the print lifts; the second matte is its penumbra.
  for(let k=0;k<2;k++){
   if(!tray[k]){
    const sh=mk(304,304),cx=sh.getContext('2d')
    cx.shadowColor='#000';cx.shadowOffsetX=370;cx.shadowBlur=k?14:3.4
    cx.fillStyle='#000';cx.fillRect(64-370,64,176,176)
    tray[k]=sh
   }
   scope(()=>{
    g.translate(2.3+air*.24,5.3+air*.43)
    g.transform(cos-.24*sin,-.43*sin,0,1,0,0)
    g.globalAlpha*=k?.32:.64*Math.exp(-air*.039)
    if(g.globalAlpha>.003)g.drawImage(tray[k],-152*w/176,-152*h/176,w*304/176,h*304/176)
   })
  }
 }
 function poly(path){
  g.beginPath()
  for(let n=0;n<4;n++)g[n?'lineTo':'moveTo'](path[n][0],path[n][1])
  g.closePath()
 }
 function print(i){
  const [,homeX,homeY,,,roll,cue,fromX,fromY,hand]=cards[i]
  const age=t-cue
  if(age<0)return
  const sheet=mount(i)
  if(!sheet)return
  const {w,h}=sheet
  const travel=i===0?0:i<=2?1.18:1.11
  const f=travel?cut(age/travel):1
  const k=1-(1-f)**2*(1+.61*f)
  const settle=age-travel
  const friction=settle>0&&i?Math.sin(15*settle)*Math.exp(-9*settle):0
  const air=(i<=2?198:41)*(1-f*f)+5*Math.max(friction,0)
  const tilt=hand*((i<=2?.55:.22)*(1-f*f)+.038*friction)
  const cos=Math.cos(tilt),sin=Math.sin(tilt)
  const x=mix(fromX,homeX,k)+hand*Math.sin(Math.PI*f)*(i===1?79:i===2?36:12)+hand*friction*5.8
  const y=mix(fromY,homeY,k)+friction*11.3+(i===2?6*Math.sin(Math.PI*f):0)
  const theta=roll+(i?hand*((i<=2?.36:.29)*(1-f)**2+.018*friction):.016*(1-zoom))
  const xx=(x-800)*Math.cos(theta)+(y-450)*Math.sin(theta)
  const yy=-(x-800)*Math.sin(theta)+(y-450)*Math.cos(theta)
  const scan=a=>{
   const px=(a-.5)*w,m=1870/(1870-air+px*sin)
   return [px*cos*m+(m-1)*xx,(m-1)*yy,h*.5*m]
  }
  const left=scan(0),right=scan(1)
  const path=[[left[0],left[1]-left[2]],[right[0],right[1]-right[2]],[right[0],right[1]+right[2]],[left[0],left[1]+left[2]]]
  scope(()=>{
   g.translate(x,y);g.rotate(theta)
   shadow(w,h,air,cos,sin)
   scope(()=>{g.translate(.45,1.88);poly(path);g.fillStyle='#ad9474';g.fill()})
   if(Math.abs(tilt)<.0008)g.drawImage(sheet.sheet,-w*.5,-h*.5,w,h)
   else{
    scope(()=>{
     poly(path);g.fillStyle='#fbf5e9';g.fill();g.clip()
     const count=8+Math.ceil(79*Math.abs(sin))
     let l=left
     for(let j=0;j<count;j++){
      const r=scan((j+1)/count)
      g.drawImage(sheet.sheet,j*sheet.sheet.width/count,0,sheet.sheet.width/count,sheet.sheet.height,
       l[0],(l[1]+r[1]-l[2]-r[2])*.5,r[0]-l[0]+(j+1<count?.93/u:0),l[2]+r[2])
      l=r
     }
    })
   }
   const spec=i?S(age,.055,.4)*(1-S(age,.85,1.36)):.64*S(t,.76,1.74)*(1-S(t,2.25,3.63))
   if(spec>.001){
    scope(()=>{
     poly(path);g.clip();g.globalCompositeOperation='screen';g.globalAlpha*=spec
     const line=mix(-1.13,1.13,i?S(age,.09,1.31):S(t,.81,3.61))*(hand||1)*w
     const glint=wash(line-w*.54,-h*.078,line+w*.54,h*.078,[[0,'#ffeed100'],[.27,'#ffecd90c'],[.47,'#fff8e128'],[.56,'#fffbea33'],[.68,'#ffdcb414'],[1,'#ffdcb400']])
     rect(-w,-h,2*w,2*h,glint)
    })
   }
  })
 }
 scope(()=>{
  g.translate(camX,camY);g.rotate(.009*(1-zoom)-quiet*.002)
  g.scale(z,z);g.translate(-418,-301);g.imageSmoothingQuality='low'
  const stable=t>=7.02
  if(!stable||!tray.album){
   const main=g
   let layer=null
   if(stable){
    layer=mk(Math.round(1600*scale),Math.round(900*scale))
    g=layer.getContext('2d');g.scale(layer.width/1600,layer.height/900)
   }
   try{
    // Bottom prints emerge from beneath the large group portrait.
    for(const i of [7,6,5,4,3,2,1,0])print(i)
   }finally{g=main}
   if(layer)tray.album=layer
  }
  if(stable&&tray.album)g.drawImage(tray.album,0,0,1600,900)
  // One broad, low-contrast reflection crosses the glossy stock as the camera settles.
  if(t>7.5&&t<21.2){
   const line=mix(1900,-305,S(t,7.5,21.2))
   const sheen=wash(line-385,334,line+385,566,[[0,"#ffdeb800"],[.26,"#ffe7bf07"],[.49,"#fff7df11"],[.59,"#fff7ea0f"],[.76,"#ffedc604"],[1,"#ffeacc00"]])
   g.globalCompositeOperation='screen';g.beginPath()
   for(const [id,x,y,,,a] of cards){
    const image=tray[id];if(!image||Math.abs(x-line)>image.w*.5+530)continue
    g.save();g.translate(x,y);g.rotate(a)
    g.rect(-image.w*.5,-image.h*.5,image.w,image.h);g.restore()
   }
   g.clip();rect(0,0,1600,900,sheen)
  }
 })
}




// Keeps the original people in a wardrobe reveal. Coordinates refer to native
// camera frames. The optional four-argument rectangle places the rendered still.
// With no rectangle, return the full-quality canvas for offline frame exports.
function costumeFrame(base,art,x,y,w,h){
 const src=assets[base],newLook=assets[art]
 if(!src||!src.width)return null
 const paint=ready=>{
  if(Number.isFinite(x)&&Number.isFinite(y)&&w>0&&h>0)g.drawImage(ready,x,y,w,h)
  return ready
 }
 if(!newLook||!newLook.width||!['P31','P11'].includes(base))return paint(src)
 const bank=costumeFrame._cache||(costumeFrame._cache=new Map())
 const code=base+'|'+art
 const previous=bank.get(code)
 if(previous&&previous.src===src&&previous.look===newLook)return paint(previous.sheet)
 const group=base==='P31'
 const sheet=mk(src.width,src.height),c=sheet.getContext('2d')
 const sx=src.width/(group?1600:900),sy=src.height/(group?1200:1600)
 // Each path follows hair, ears, chin and a narrow margin of neck.
 // Independent paths for people partly obscured by other members of the group.
 const heads=group?[
  [226,531,230,510,241,499,254,494,266,494,280,500,292,513,296,525,295,545,289,554,283,557,283,567,277,573,268,577,251,576,240,572,240,563,230,554,225,544],
  [330,509,331,485,340,476,356,467,377,466,388,470,400,484,403,497,401,510,402,520,398,533,394,535,389,545,384,551,377,554,365,555,351,552,346,548,340,540,336,531,333,527,330,518],
  [418,541,421,530,429,519,441,513,453,511,465,515,474,526,478,541,478,563,471,573,464,577,459,585,448,583,437,579,426,571,419,558],
  [465,528,473,518,484,511,497,510,510,515,517,524,524,557,519,572,505,575,510,582,506,590,490,588,472,579,466,560],
  [507,613,512,582,515,566,525,551,527,495,565,543,573,545,584,557,592,584,593,615,597,645,597,667,590,676,586,669,576,674,573,663,572,636,561,617,547,617,533,619,519,614],
  [555,542,562,529,574,523,584,523,592,531,599,544,601,570,593,585,576,587,561,570],
  [588,610,590,577,597,557,610,544,649,506,651,547,658,565,664,596,661,620,655,622,640,627,635,627,632,612,621,614,608,612,601,616],
  [647,502,650,481,658,470,668,465,677,465,688,470,696,482,699,504,693,521,679,539,667,540,655,533,649,518],
  [664,555,665,539,675,525,688,519,701,521,714,528,721,543,720,569,714,578,705,584,684,580,669,570],
  [655,597,657,578,665,570,680,565,694,567,704,576,709,588,708,607,705,623,698,634,691,639,683,637,671,631,663,625,657,613],
  [734,567,738,544,742,534,751,526,763,522,775,524,784,529,790,543,793,572,790,586,775,594,773,600,765,600,750,593,742,582],
  [792,533,795,511,798,501,800,473,806,456,816,444,830,437,843,440,856,448,864,461,869,481,869,496,874,505,869,512,857,516,846,535,830,541,805,542,793,541],
  [798,583,795,564,796,541,802,525,813,516,826,512,839,515,849,521,858,540,858,572,847,584,835,588,819,584,811,581,801,585],
  [844,591,851,563,859,537,868,524,893,475,912,521,918,531,921,555,923,586,922,604,916,609,904,602,887,600,884,622,870,619,854,608],
  [955,565,955,542,961,529,971,519,986,516,1001,519,1011,531,1014,545,1009,569,1003,581,989,589,978,592,971,588,962,581,957,575],
  [1031,574,1035,559,1043,543,1055,533,1070,530,1086,533,1097,545,1105,568,1101,597,1096,605,1085,603,1064,603,1048,598,1037,592],
  [1092,605,1094,568,1105,551,1122,537,1140,530,1158,531,1177,541,1194,560,1201,579,1202,589,1192,589,1176,596,1163,606,1149,609,1140,606,1137,624,1127,637,1114,656,1110,662,1109,653,1106,637,1094,628],
  [1237,482,1239,473,1248,462,1261,455,1276,451,1289,453,1300,459,1305,470,1309,486,1314,488,1316,509,1310,514,1308,528,1306,537,1295,548,1279,552,1265,545,1260,544,1247,529,1240,511],
  [1340,582,1341,554,1347,539,1359,527,1373,522,1387,522,1402,527,1415,541,1419,555,1419,574,1410,589,1399,596,1396,605,1387,611,1367,619,1356,609,1347,600]
 ]:[
  [98,701,106,682,120,669,141,662,157,662,175,667,185,674,192,690,192,710,196,724,191,740,175,759,161,766,154,780,145,790,124,795,104,790,102,779,112,766,113,739,102,721],
  [208,805,221,777,234,758,247,730,259,711,277,697,295,692,309,694,325,706,332,720,332,738,327,759,318,772,303,785,291,790,275,786,265,781,269,797,279,832,281,859,261,865,243,864,224,851,217,827],
  [355,770,356,732,362,699,369,682,381,672,396,666,409,668,423,674,436,686,448,701,457,724,468,737,478,751,471,766,483,782,487,801,480,821,456,817,442,806,443,791,430,774,422,769,397,781,376,787,360,789,369,762],
  [481,837,495,812,496,782,504,753,519,738,541,730,558,728,573,734,581,749,586,778,589,808,596,840,594,882,588,916,593,941,569,950,554,953,556,921,544,900,538,874,543,843,547,822,527,819,516,820,510,838,494,853,484,853],
  [606,827,613,809,612,790,610,778,617,754,630,734,643,724,659,720,672,722,685,728,693,738,696,755,692,774,699,792,698,820,688,825,685,842,674,838,669,827,655,826,637,833,632,823,623,831,619,840,608,837],
  [704,827,715,809,718,786,722,764,717,743,717,723,714,703,721,683,732,665,748,652,766,641,784,645,802,655,816,668,824,685,821,711,824,728,817,742,805,748,814,758,796,771,777,783,760,787,756,810,742,826,725,845,712,837]
 ]
 // When the paper hats are off, follow the hair below each old brim.
 const wardrobe=String(art).toLowerCase().split(/[\\/]/).pop().split(".")[0]
 if(group&&!["frost31","kimono31"].includes(wardrobe)){
  heads[4].splice(6,6,525,562,536,556,554,550,565,549)
  heads[5].splice(0,4,569,540,567,532);heads[5].splice(-2,2,567,563)
  heads[6].splice(6,6,608,550,619,545,634,547,644,552);heads[6].splice(-8,8,628,607,618,612,609,608,602,604)
  heads[7].splice(0,2,650,502);heads[7].splice(-2,2,653,519)
  heads[13].splice(6,6,871,532,882,526,896,525,910,527)
 }
 // In the ice costumes the high velvet collars cover the nape and ends
 // of the hair. Stop the source at the seam so no original dress shows.
 if(!group&&wardrobe==="ice11"){
  heads[0].splice(22,14,159,764,153,771,139,765,120,758,117,755)
  heads[1]=[220,795,224,775,240,748,251,722,266,706,281,695,295,692,308,695,326,709,332,721,332,738,327,759,318,772,303,785,293,787,278,778,265,769,258,777,263,797,271,831,270,846,257,855,243,847,233,843,223,818]
  heads[2]=[355,764,356,732,362,699,369,682,381,672,396,666,409,668,423,674,436,686,448,701,457,724,468,737,478,751,471,766,483,782,487,801,480,821,456,817,442,806,435,778,423,762,399,769,377,774,371,766]
  heads[3]=[491,826,497,808,496,781,504,753,519,738,541,730,558,728,573,734,581,749,586,778,586,808,589,840,583,869,579,887,582,917,582,937,568,944,565,921,556,890,549,871,551,845,558,817,549,810,536,817,523,817,515,814,509,820,503,830,491,835]
  heads[4]=[610,811,613,796,610,778,617,754,630,734,643,724,659,720,672,722,685,728,693,738,696,755,692,774,699,792,695,812,681,815,673,813,661,820,651,824,636,821,626,810,620,817]
  heads[5].splice(34,12,805,748,800,755,784,769,765,773,755,803,742,826)
 }
 // The staged station photograph changes the spacing of the group.
 // Register each paper cutout at its own integer offset, from back to front.
 // Crop the masks inside the hairstyle to keep the white office wall out.
 if(group&&wardrobe==='ktz31'){
  const offsets=[[-13,0],[-9,0],[-18,0],[-15,0],[-14,0],[-13,0],[-13,2],[-20,0],[-15,0],[-13,0],[-15,0],[-31,0],[-14,0],[-14,0],[-14,0],[-13,0],[-11,0],[-25,0],[-23,0]]
  const collars=[
   [233,531,237,514,245,504,259,500,273,504,286,515,289,528,288,543,280,552,276,563,263,569,247,562,238,550,233,545],
   [335,506,337,488,344,481,358,472,376,471,387,476,397,490,397,506,397,519,390,524,383,540,378,549,365,554,351,549,346,533,341,520],
   [427,547,430,532,437,523,446,520,458,519,465,525,471,537,471,554,465,569,457,580,448,581,437,572,428,558],
   [472,525,484,516,497,515,508,520,511,530,511,556,503,567,498,572,487,572,478,563,477,546],
   [516,606,520,568,532,557,551,551,565,548,580,556,590,581,590,615,593,644,587,668,576,652,574,628,559,618,547,616,534,617,521,613],
   [569,540,570,532,579,529,588,536,595,544,595,562,592,573,582,564,574,553],
   [594,602,596,578,601,560,610,549,626,546,638,550,646,556,653,577,657,607,652,617,637,621,632,609,618,611,604,606],
   [655,506,658,485,664,475,675,470,685,475,692,486,693,503,688,518,678,529,665,528,658,519],
   [671,553,674,540,680,530,690,526,700,530,707,535,711,545,711,561,705,572,698,575,676,569],
   [659,598,661,582,668,574,682,569,695,572,702,582,706,594,705,612,699,627,691,635,683,634,670,626,662,617],
   [740,563,743,544,753,532,765,527,776,530,786,545,786,564,783,580,772,590,761,591,749,586],
   [801,497,805,473,811,456,819,449,831,443,842,447,852,454,859,468,864,485,866,502,851,507,842,511,826,512,808,507],
   [801,576,800,554,803,537,811,526,824,519,837,521,847,526,856,541,855,563,846,580,833,588,816,582,808,577],
   [853,588,856,566,864,542,874,531,892,525,904,526,916,536,919,560,921,580,919,605,910,601,901,595,884,597,875,610,860,602],
   [957,554,961,538,969,528,979,522,992,522,1004,529,1009,541,1010,557,1005,574,995,584,979,589,963,577,957,569],
   [1039,569,1046,548,1057,538,1071,535,1083,538,1093,547,1100,563,1098,581,1088,590,1077,600,1063,598,1049,590],
   [1099,590,1101,568,1113,550,1127,539,1142,535,1156,536,1171,546,1184,565,1191,580,1181,586,1171,597,1160,605,1147,606,1138,601,1124,617,1119,628,1113,614],
   [1242,492,1247,474,1255,466,1269,459,1282,457,1294,461,1301,472,1305,488,1310,493,1311,503,1306,511,1304,531,1294,545,1281,551,1266,545,1253,530,1245,511],
   [1341,575,1344,556,1350,540,1363,530,1377,527,1392,530,1407,540,1414,554,1414,573,1405,587,1396,598,1389,606,1376,613,1360,611,1348,598]
  ]
  c.drawImage(newLook,0,0,sheet.width,sheet.height)
  const patch=mk(Math.ceil(170*sx),Math.ceil(186*sy)),face=patch.getContext('2d')
  for(const i of [11,7,3,2,10,12,14,15,0,1,17,18,16,6,4,13,9,5,8]){
   const p=collars[i],xx=Math.floor((Math.min(...p.filter((_,i)=>!(i%2)))-8)*sx),yy=Math.floor((Math.min(...p.filter((_,i)=>i%2))-8)*sy)
   face.clearRect(0,0,patch.width,patch.height)
   face.save();face.translate(-xx,-yy);face.scale(sx,sy)
   face.lineJoin='round';face.lineCap='round';face.fillStyle='#fff';face.strokeStyle='#fff'
   face.beginPath();face.moveTo(p[0],p[1])
   for(let j=2;j<p.length;j+=2)face.lineTo(p[j],p[j+1])
   face.closePath();face.fill()
   for(let j=0;j<6;j++){
    face.lineWidth=.93+.83*j;face.globalAlpha=[1,.68,.44,.29,.145,.048][j];face.stroke()
   }
   face.restore()
   face.save();face.globalCompositeOperation='source-in'
   face.drawImage(src,-xx,-yy);face.restore()
   c.drawImage(patch,xx+Math.round(offsets[i][0]*sx),yy+Math.round(offsets[i][1]*sy))
  }
  bank.set(code,{src,look:newLook,sheet})
  return paint(sheet)
 }

 if(!group&&wardrobe==='visit')heads[3].splice(0,2,491,831),heads[3].splice(-4,4,498,844,490,843)
 c.save();c.scale(sx,sy);c.lineJoin='round';c.lineCap='round'
 c.fillStyle='#fff';c.strokeStyle='#fff'
 // Feather exclusively OUTSIDE the protected outlines. Their interiors are
 // opaque, including at the hairline. Overlaps only increase coverage.
 for(const points of heads){
  c.beginPath();c.moveTo(points[0],points[1])
  for(let j=2;j<points.length;j+=2)c.lineTo(points[j],points[j+1])
  c.closePath();c.globalAlpha=1;c.fill()
  const widths=[1,.70,.52,.38,.28,.17,.095,.034]
  for(let k=0;k<widths.length;k++){
   c.lineWidth=(1.7+2*k)*(group?.54:1.04);c.globalAlpha=widths[k];c.stroke()
  }
 }
 c.restore()
 c.globalCompositeOperation='source-in';c.drawImage(src,0,0)
 c.globalCompositeOperation='destination-over';c.drawImage(newLook,0,0,sheet.width,sheet.height)
 c.globalCompositeOperation='source-over'
 bank.set(code,{src,look:newLook,sheet})
 return paint(sheet)
}













// Optics in virtual 1600 x 900 plate coordinates. No simulator state: time can run backwards.
// Pass whole scene time, not the time since a caption changed.
function cinemaSnow(t,mode='snow',intensity=1,z) {
 if(!(intensity>0))return
 const {sin,cos,min,max,PI,exp,abs,pow}=Math
 const clamp=v=>v<0?0:v>1?1:v, smooth=v=>{v=clamp(v);return v*v*(3-2*v)}
 const wrap=(a,d)=>a-d*Math.floor(a/d)
 let store=cinemaSnow._optics
 if(!store){
  let salt=0x2af6ed39
  const random=()=>((salt=(Math.imul(salt,1664525)+1013904223)>>>0)/4294967296)
  const tile=(n,fn)=>{
   const cv=mk(n,n),ctx=cv.getContext('2d'),m=ctx.createImageData(n,n),pixels=m.data
   for(let j=0,l=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)/n*2-1,y=(j+.5)/n*2-1, v=fn(x,y,x*x+y*y)
    pixels[l++]=v[0];pixels[l++]=v[1];pixels[l++]=v[2];pixels[l++]=255*clamp(v[3])
   }
   ctx.putImageData(m,0,0)
   return cv
  }
  // Integrate short shutter trails into four irregular ice-cluster profiles.
  const ice=[], palettes=[[211,231,255],[255,247,222],[255,211,138]]
  for(let colour=0;colour<3;colour++)for(let form=0;form<6;form++){
   const rgb=palettes[colour]
   ice.push(tile(form===5?44:22,(x,y,r)=>{
    const taper=1-smooth((r-.54)*2.17)
    if(form>3){
     const v=r+.053*x-.074*y+.03*sin(5*x+2*y)
     return [...rgb,((form===4?.72:.57)*exp(-r*4.12)+(.28+.33*(form-4))*(1-smooth((v-.125)*2.13)))*taper]
    }
    let v=0
    for(let m=-1;m<=1;m++){
     let a=x+(form-1.4)*y*.143, b=y-.095*m
     let p=a+.195-.062*form,q=b-.114+.07*form,l=a-.146,u=b+.162
     v+=(.72*exp(-19*a*a-8.1*b*b)+.26*exp(-18*p*p-23*q*q)+.39*exp(-42*l*l-16*u*u))/3
    }
    return [...rgb,(v+.16*exp(-3.8*r))*taper]
   }))
  }
  // Bloom and tiny diffraction from warm points in the plate, with a long amber tail.
  const halo=tile(144,(x,y,r)=>{
   const k=exp(-14*r), h=.48*exp(-5*r)+.18*exp(-21*r)+.4*exp(-125*r)
   return [255,133+63*k,49+78*k,h*(1-r)]
  })
  const glare=tile(160,(x,y,r)=>{
   const u=x*.978+y*.208,v=y*.978-x*.208
   const k=.38*exp(-abs(u)*4-abs(v)*85)+.21*exp(-abs(v)*6-abs(u)*89)
   return [255,229+26*exp(-r*130),157+98*exp(-r*145),(k+.83*exp(-r*240)+.15*exp(-r*26))*(1-r)]
  })
  const vapour=tile(72,(x,y,r)=>{
   const k=2.8*x+.7*sin(y*8),f=sin(k*3+y*4)+sin(k*1.5-y*5)
   return [199,215,226,clamp((.65+.12*f)*exp(-r*3.55)*(1-r))]
  })
  // Independent random phases and size distributions for four depth planes.
  const flakes=[]
  for(const [layer,n,ds,spread,vel,alpha] of [[0,346,3.85,4.9,69,.65],[1,190,6,7.8,111,.85],[2,86,8,12,153,.69],[3,26,20,42,196,.24]]){
   for(let i=0;i<n;i++){
    const d=layer+random(),a=random()*2*PI
    flakes.push({
     layer,d,y:random()*1020-60,x:random()*1720-60,phase:a,phase2:random()*2*PI,
     radius:ds+spread*random(),speed:(.72+.53*random())*vel,opacity:(.55+.45*random())*alpha,
     drift:(random()-.61)*vel*.42, period:.88+random()*1.61,scale:.83+.24*random(),
     spin:.75+random()*3.75,kind:layer===3?5:layer===2&&random()<.54?4:i%4,
     warm:random(),fog:random(),lane:i%5
    })
   }
  }
  const dendrites=[],shards=[]
  // Tiny hexagonal ice dendrites. Each crystal has a different branching rhythm and tip wear.
  for(let j=0;j<7;j++){
   const fl=mk(84,84),c=fl.getContext('2d')
   c.translate(42,42);c.lineCap='round';c.lineJoin='round'
   const rng=.73+.26*random()
   const branches=Array.from({length:3+(j%3)},(_,i)=>[8+i*(25/(3+j%3)),6.3+random()*7.1,random()*.57+.71])
   for(let ray=0;ray<6;ray++){
    c.rotate(Math.PI/3);c.save()
    c.scale(1,(.82+.18*random())*rng)
    c.lineWidth=3.25+random();c.strokeStyle='rgba(223,241,255,.92)'
    c.beginPath();c.moveTo(0,.6);c.lineTo(0,-35);c.stroke()
    c.lineWidth=1.4;c.strokeStyle='#fffff8';c.beginPath();c.moveTo(-.9,-3);c.lineTo(-.9,-33);c.stroke()
    for(const [y,b,sl] of branches){
     for(const sign of [-1,1]){
      const len=(.81+.24*random())*b
      c.lineWidth=2.55+(y<16?.4:0);c.strokeStyle='rgba(233,244,255,.98)'
      c.beginPath();c.moveTo(0,-y);c.lineTo(sign*len*.86,-y-len*.66*sl)
      if(len>10){c.moveTo(sign*len*.54,-y-len*.41*sl);c.lineTo(sign*len*.56,-y-len*.86*sl)}
      c.stroke()
     }
    }
    c.restore()
   }
   c.fillStyle='rgba(252,253,255,.85)';c.beginPath();c.arc(0,0,7.4,0,2*PI);c.fill()
   dendrites.push(fl)
  }
  for(let i=0;i<48;i++){
   shards.push({x:random()*1740-70,y:random()*1050-75,s:14+15*random()+(i%9===0?11:0),phase:random()*PI*2,angle:random()*PI,spin:(.22+random()*.77)*(i%2?1:-1),v:54+random()*84,w:22+random()*42,turn:.77+random()*1.09,im:dendrites[i%dendrites.length]})
  }
  store=cinemaSnow._optics={ice,halo,glare,vapour,flakes,shards}


 }
 const snow=mode==='snow',home=mode==='house',still=mode==='still',card=mode==='postcard',storm=mode==='storm',edge=mode==='edges'||card
 if(z==null)z=home?1+.07*smooth(t/16):still?1.077-.068*smooth(t/13):1
 const gx=(home?.73:still?.82:.5)*1600,gy=.48*900
 const tx=x=>gx+(x-gx)*z,ty=y=>gy+(y-gy)*z
 const prior=g.globalAlpha, amount=prior*min(2.25,intensity)
 g.save()
 g.imageSmoothingEnabled=true
 g.imageSmoothingQuality='low'
 function sprite(im,x,y,w,h,opacity){
  if(opacity<.006)return
  g.globalAlpha=clamp(amount*opacity)
  g.drawImage(im,x-.5*w,y-.5*h,w,h)
 }
 // No shift relative to lamps during camera push-in.
 function lamp(x,y,span,brightness,phase,spark=0){
  x=tx(x);y=ty(y);span*=z
  const flux=.66+.16*sin(1.87*t+phase)+.09*cos(2.83*t-phase)+.048*sin(4.91*t+phase*.6)
  const hit=pow(.5+.5*cos(2.08*t+phase*2.1),8)
  sprite(store.halo,x,y,span,span,brightness*(flux+.48*hit))
  if(spark>.01)sprite(store.glare,x,y,span*.85,span*.85,spark*(.25+.75*hit))
 }
 if(home){
  // Condensing vapour in the tiny slice of sky above the chimney.
  for(let i=0;i<13;i++){
   let k=wrap(i*.076923+Math.max(0,t)*.29,1),w=60+178*k
   const x=tx(1317-k*(100+50*sin(t*.82-k*2.4))-k*k*35+sin(t+k*4.2)*k*19)
   const y=ty(48-129*k)
   sprite(store.vapour,x,y,w,w*.73,.115*smooth(k*12)*pow(1-k,1.3))
  }
 }
 g.globalCompositeOperation='lighter'
 if(home){
  lamp(1124,399,363,.22,1.4)
  lamp(1127,400,125,.19,1.6)
  lamp(1215,544,109,.21,-1.5)
  lamp(993,506,98,.16,3.15)
  lamp(1298,357,97,.66,1.5,.85)
  lamp(1299,358,342,.117,1.75)
  const pin=[[1290,383],[1309,393],[1273,431],[1307,439],[1279,463],[1292,487],[1314,502],[1259,507],[1262,536],[1293,545],[1302,526],[1289,572],[1301,584],[1245,568],[1357,580],[1268,597],[1321,551],[1354,551]]
  for(let i=0;i<pin.length;i++){
   let [x,y]=pin[i],v=pow(.5+.5*sin(t*(1.53+.17*(i%6))+i*3.346),4)
   lamp(x,y,31+i%4*9,.19+.68*v,i*1.3,.48*v)
  }
  sprite(store.halo,tx(1158),ty(853),651,94,.075+.031*sin(t*2))
 }else if(still){
  lamp(1457,132,317,.45,.62,.42)
  lamp(1466,127,112,.43,.72,.67)
  lamp(1186,466,160,.16,1.4,.55)
  lamp(1400,609,97,.38,2.82,.89)
  lamp(1404,433,88,.32,4.62,.55)
  lamp(1320,285,91,.25,.2,.85)
  lamp(958,741,173,.29,3.13)
  lamp(753,250,136,.2,-.83)
  lamp(217,743,130,.18,.7)
  lamp(425,82,117,.11,1.4)
  const k=.5+.5*sin(t*.65-.54),a=tx(1201+117*k),b=ty(417-39*sin(.46+k*1.53))
  sprite(store.halo,a,b,54,156,.09+.1*k)
  sprite(store.glare,a,b,75,87,.22+.37*pow(k,3))
 }else if(card){
  lamp(1238,15,134,.45,.8,.73)
  lamp(1391,149,144,.45,1.6,.54)
  lamp(1489,228,118,.53,2.8,.7)
  lamp(5,467,129,.39,2.2,.85)
 }else if(edge){
  const phase=.5+.5*cos(t*1.43),u=.5+.5*sin(t*.74+.2)
  sprite(store.halo,1593,88+220*u,276,327,.047+.065*phase)
  sprite(store.halo,3,694+68*phase,193,235,.11-.056*u)
 }else if(storm){
  const u=.5+.5*sin(t*1.71)
  sprite(store.halo,1770*u-90,510-372*u,948,670,.22)
 }
 g.globalCompositeOperation='source-over'
 const wind=30*sin(t*.88)-11*sin(t*1.97)+8*sin(t*.37)
 const base=.56+.24*sin(t*.65)
 const speed=storm?1.83:still?.61:edge?.78:1
 const t0=t*speed
 for(const flake of store.flakes){
  const p=flake,l=p.layer,a=p.phase
  if(still&&p.lane>2)continue
  const swing=sin(t0*p.period+a),vf=cos(t0*.91+p.phase2)
  let y=wrap(p.y+60+t0*p.speed+5*swing+p.d*3.8*vf,1020)-60
  let x=p.x+wind*(.64+.29*p.d)+p.d*7.5*swing+t0*(p.d*-5+p.d*p.d*-1.25+p.drift)+vf*16
  x+=sin(.004*y+t0*.96)*(.8+p.d*.3)*23
  if(storm){
   x+=sin(t0*.89+y*.0057+p.d*.58)*(95+p.d*56)-t0*(73+p.d*49)
   y+=cos(x*.003+t0*2.16)*(17+p.d*14)
  }
  x=wrap(x+60,1720)-60
  if(y<-32||y>932||x<-32||x>1632)continue
  let weight=1,warm=0
  if(edge){
   // Exclude every face and all central typography even at maximum intensity.
   const dx=min(x,1600-x),dy=min(y,900-y)
   weight=max(1-smooth((dx-28)/118),1-smooth((dy-9)/75))*(card?.96:1.15)
   if(weight<.03)continue
   warm=p.warm>.84?2:p.warm>.41?1:0
  }else if(still){
   weight=max(smooth((x-757)/250),.75*(1-smooth((min(x,1600-x)-8)/152)),.68*(1-smooth(min(y,900-y)/105)))
   if(weight<.03)continue
   // Leave the lacquered ornament legible, and ice dust catches the lantern.
   let d=(x-1310)*(x-1310)+(y-507)*(y-507)
   weight*=.52*(.33+.67*smooth((d-26030)/23930))
   warm=p.warm>.26?2:1
  }else if(snow){
   weight=1.07+.14*cos(.004*x+.65*t0)*sin(.003*y+t0*.47)
   warm=p.warm>.81?1:0
  }else if(home){
   const spread=(x-1154)*(x-1154)/201000+(y-485)*(y-485)/134500
   const lit=clamp(1.25-spread)
   weight=(1.04+.28*lit)*(.77+.23*smooth((x-452)/349))
   if(p.warm<lit*.72)warm=1
  }else if(storm){
   weight=1.19;warm=p.warm<.72?0:(p.warm<.93?1:2)
  }
  const spin=sin(t0*p.spin+p.phase2),bl=.80+.15*spin+.07*vf
  const d=p.radius*(still?.93:storm?1.66:edge?1.55:1.42)*(.92+.108*swing)
  const st=store.ice[p.kind+6*warm]
  const w=d*(p.kind>3?1:.87+.15*spin)*p.scale
  const h=d*(p.kind>3?.98:1.14+.11*vf)*(storm?1.06:1)
  sprite(st,x,y,w,h,p.opacity*weight*bl)
 }
 if(!still)for(const a of store.shards){
  let v=t0,wo=a.phase+v*a.turn
  let x=a.x-v*a.w+.89*wind+sin(.83*wo)*34+cos(1.51*wo)*7
  let y=a.y+v*a.v+cos(wo)*7.9
  if(storm){x+=sin(1.18*v+.007*y+a.phase)*206-v*94;y+=36*cos(v*1.28+.005*x)}
  x=wrap(x+70,1740)-70;y=wrap(y+75,1050)-75
  if(x<-24||x>1624||y<-24||y>924)continue
  let wgt=edge?max(1-smooth((min(x,1600-x)-17)/94),1-smooth((min(y,900-y)-6)/74)):1
  if(home)wgt*=.6+.4*smooth((x-425)/404)
  if(wgt<.025)continue
  const theta=a.angle+v*a.spin+sin(wo)*.32,ang=sin(wo*.87)
  const size=a.s*(storm?1.57:edge?1.04:1)*(.85+.12*cos(wo*.8))
  const glitter=pow(.5+.5*cos(3.21*wo+a.phase),11)
  const vis=clamp(.55+.19*ang+.23*glitter)*wgt
  // Tiny backlit grains twinkle in motion as their facets meet the light.
  sprite(store.ice[4],x,y,size*.94,size*.94,vis*.52)
  if(glitter>.38)sprite(store.glare,x,y,size*1.31,size*1.31,(glitter-.38)*wgt*.72)
  g.save();g.translate(x,y);g.rotate(theta)
  const w=size*(.46+.51*abs(ang))
  sprite(a.im,0,0,w,size,vis)
  g.restore()
 }


 g.restore()
}



// Perspective projection of a miniature electric train crossing a snowy girder viaduct.
// Geometry is expressed in track coordinates. The moving surface is a procedural livery
// with real door reveals, backlit interiors and reflection masks, projected onto the line.
function railPass(t,duration=10){
 const {min,max,floor,sin,cos,PI}=Math,cl=v=>v<0?0:v>1?1:v
 const warp=.00059, H0=488, E=148, pass=x=>x/(1-warp*x), mag=x=>1+x*warp
 const lineY=(x,o=0)=>H0+mag(x)*(E+o), L=478, span=3*L, textureScale=2
 const view=cl(t/Math.max(1,duration)), play=view*10
 const front=145+play*224+play*play*2.3
 let r=railPass._cache
 let c=g
 const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 const path=(d,col,sw=0)=>{let a=d.match(/[MLQCZT]|-?\d*\.?\d+(?:e[-+]?\d+)?/g),i=0,x,y,q,h
  c.beginPath()
  while(i<a.length){
   const code=a[i++]
   if(code==='M')c.moveTo(x=+a[i++],y=+a[i++])
   else if(code==='L')c.lineTo(x=+a[i++],y=+a[i++])
   else if(code==='C')c.bezierCurveTo(+a[i++],+a[i++],+a[i++],+a[i++],x=+a[i++],y=+a[i++])
   else if(code==='Q')c.quadraticCurveTo(q=+a[i++],h=+a[i++],x=+a[i++],y=+a[i++])
   else if(code==='T')c.quadraticCurveTo(q=2*x-q,h=2*y-h,x=+a[i++],y=+a[i++])
   else if(code==='Z')c.closePath()
  }
  if(sw){c.strokeStyle=col;c.lineWidth=sw;c.stroke()}else{c.fillStyle=col;c.fill()}}
 const oval=(x,y,dx,dy,col)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,dx,dy,0,0,PI*2);c.fill()}
 const line=(x,y,X,Y,w,col)=>{c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
 const box=(x,y,w,h,rad,col)=>{c.beginPath();c.roundRect(x,y,w,h,rad);c.fillStyle=col;c.fill()}
 const grad=(x,y,X,Y,cols)=>{let z=c.createLinearGradient(x,y,X,Y);cols.forEach((col,i)=>Array.isArray(col)?z.addColorStop(col[0],col[1]):z.addColorStop(i/(cols.length-1),col));return z}
 const haze=(x,y,rx,ry,col,outer='#dda86a00')=>{c.save();c.translate(x,y);c.scale(rx,ry);let z=c.createRadialGradient(0,0,0,0,0,1);z.addColorStop(0,col);z.addColorStop(1,outer);fill(-1,-1,2,2,z);c.restore()}
 if(!r){
  let seed=8221
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const pines=mk(1640,424),back=mk(1600,424),near=mk(1600,424),atlas=mk(span*textureScale,108*textureScale),stage=mk(1600,260)
  const begin=target=>{c=target.getContext('2d');c.setTransform(1,0,0,1,0,-476)}
  const course=(x1,x2,y1,y2,col)=>{
   c.beginPath();c.moveTo(x1,lineY(x1,y1));c.lineTo(x2,lineY(x2,y1));c.lineTo(x2,lineY(x2,y2));c.lineTo(x1,lineY(x1,y2));c.closePath();c.fillStyle=col;c.fill()
  }
  const post=(x,y,b,h,col)=>course(x,x+b*mag(x),y,y+h,col)
  const truss=(a,A,b,B,w,col)=>line(a,lineY(a,A),b,lineY(b,B),w*mag((a+b)*.5),col)
  begin(back)
  // Receding lamplit town beyond the archways.
  for(let i=0;i<34;i++){
   let x=25+i*49,w=26+random()*73,y=705+random()*111
   fill(x,y,w,900-y,grad(x,y,x,898,['#183140','#101e30']))
   fill(x,y,w,1.5,'#7896ac66')
   for(let j=6;j<w-5;j+=7)for(let h=10;h<900-y;h+=10)if(random()<.29){
    let a=x+j,b=y+h
    fill(a,b,3.2,4,random()>.4?'#e7b77488':'#b1d8ec55')
    haze(a+1,b+1,6,8,'#ebbb861d')
   }
  }
  // Azure haze on a distant snowbank.
  path('M0 816 Q240 806 456 859 T913 870 T1440 832 L1600 819 L1600 904 L0 904Z',grad(0,825,0,900,['#3b5872','#152d40']))
  for(let i=0;i<650;i++){let x=random()*1600,y=847+random()*83;line(x,y,x+random()*12,y-1,.65,'#b9d8f021')}
  // Counterforts, sloped concrete abutments, steel triangulation and snow on the rail bed.
  let viaduct=[-106,127,361,596,831]
  for(const s of viaduct){
   let x=pass(s),y=lineY(x,40),k=mag(x)
   c.save();c.translate(x,y);c.scale(k,k)
   path('M-36 2 L33 2 L15 36 L26 301 L-34 301 L-19 38Z',grad(-30,0,20,0,['#111e2b','#34455a','#263749','#14202b','#0c1923']))
   path('M-34 6 L-13 32 L-22 272 L-38 272 L-23 38Z','#172432aa')
   for(let j=43;j<258;j+=31){
    line(-19,j,16,j+3,.75,'#0b1728cc');line(-19,j+1,16,j+4,.45,'#859eb54c')
   }
   box(-43,0,80,9,2,'#23374e');fill(-44,0,83,1.4,'#758fa6')
   line(-42,9,34,9,2,'#0a121b')
   c.restore()
  }
  course(-2,1602,13,39,'#0b1625')
  for(let s=-21;s<845;s+=29){
   let x=pass(s),b=pass(s+29)
   truss(x,15,b,39,3.3,'#283e51');truss(x,14.1,b,38,.6,'#7192a8')
   truss(x,39,b,15,2.1,'#2b4051');post(x,14,1.6,26,'#3c5165')
   if(random()<.21){haze(x,lineY(x,39),9*mag(x),15*mag(x),'#f0b26a42');post(x,37,2,1.5,'#f7ca8f')}
  }
  for(const [lo,hi,col] of [[39,45,'#263a51'],[38,39,'#607d99'],[44,46,'#0c1825'],[5,14,'#203446'],[6,7,'#5d758f'],[1,5,'#607690'],[-4,2,'#a4b7c9'],[-2,0,'#263847'],[-4,-3.25,'#9daabc']])course(-2,1602,lo,hi,col)
  // Cantilevers and tensioned contact wire behind the roofline.
  for(let s=31;s<1020;s+=189){
   let x=pass(s),b=pass(s+189),k=mag(x),w=6*k
   post(x,-137,5.1,139,'#111e2a');post(x,-137,1.2,139,'#456179')
   post(x,-139,5.4,1.85,'#7390ae')
   for(let q=-127;q<-2;q+=11)truss(x,-1+q,x+w*.85,q+8,.82,'#56728b')
   truss(x,-128,x-39*k,-122,2.2,'#12202e');truss(x,-101,x-36*k,-122,1.6,'#142637')
   truss(x-40*k,-121,x-40*k,-108,1,'#152030')
   for(let q=0;q<5;q++)post(x-42*k,-120+q*1.8,4,1.2,'#344659')
   if(s>=200){
    let a=pass(s-189)
    c.beginPath();c.moveTo(a,lineY(a,-126));c.quadraticCurveTo((a+x)*.5,lineY((a+x)*.5,-113),x,lineY(x,-126))
    c.strokeStyle='#0d1727e6';c.lineWidth=1.22*k;c.stroke()
    for(let u=0;u<6;u++){let m=a+(x-a)*u/6;post(m,-126+6.5*sin(PI*u/6),.64,17.5-6.5*sin(PI*u/6),'#1c3041')}
   }
  }
  truss(0,-108,1600,-108,.92,'#0d1c2b');truss(0,-109.15,1600,-109.15,.5,'#7b99ad55')
  // Inside of the short cut-stone tunnel.
  path('M0 700 L0 512 L105 494 L205 519 Q257 530 274 585 L290 690Z','#08101c')
  haze(227,605,81,95,'#7645277a')
  begin(near)
  // Rail-side cable trough and safety rail in front of the passing train.
  for(let s=0;s<844;s+=12){
   let x=pass(s)
   post(x,-6,1.1,10,'#243445')
   post(x+mag(x)*.5,-6,.6,10,'#86a0ae')
   oval(x+2,lineY(x,10),.75*mag(x),.75*mag(x),'#9dbacf50')
   let j=random()*7+.9
   if(random()>.4)line(x,lineY(x,14),x,lineY(x,14)+j,.66+random(),'#829dba7e')
  }
  truss(0,-6.7,1600,-6.7,1.6,'#394c61');truss(0,-7.5,1600,-7.5,.85,'#d4e4e8')
  course(0,1600,1,3,'#c7d8e6')
  for(let s=170;s<845;s+=78){
   let x=pass(s),k=mag(x),y=lineY(x,7)
   fill(x-3*k,y,6*k,2*k,'#ffdfa4')
   haze(x,y+2,25*k,12*k,'#f6a64c85');haze(x,y+2,48*k,21*k,'#e89a4b2e')
   fill(x-1.8*k,y,3.6*k,1.1*k,'#fff5c3')
  }
  // Arched portal viewed nearly from the side, with a thick stone coping.
  path('M0 522 L51 505 L125 491 Q239 490 269 555 L226 559 Q194 520 164 549 L162 704 L0 729Z',grad(0,510,270,597,['#1c293b','#172838','#34435a','#4a5e73']))
  path('M128 675 L128 571 C130 515 174 488 218 509 Q248 518 270 554 L257 560 C238 522 184 532 182 575 L182 686Z',grad(131,542,255,541,['#364a63','#192b3b','#3f5266','#688096']))
  path('M182 683 L182 574 C183 525 241 520 259 556 L248 557 Q229 535 212 554 L211 685Z','#08121e')
  path('M193 573 Q195 539 231 538 Q252 539 259 556 L249 562 Q224 542 214 557 L210 680 L194 694Z','#0c1723')
  for(let j=0;j<10;j++){
   let angle=PI+j*PI/11
   line(211+82*cos(angle),568+67*sin(angle),219+41*cos(angle),570+42*sin(angle),1.2,'#0e1928a1')
  }
  for(let j=0;j<10;j++)line(1,532+j*16,180,557+j*13,.83,'#071620b0')
  path('M0 520 L0 500 Q76 484 132 488 Q224 488 250 523 Q195 503 149 508 Q51 511 0 520Z',grad(0,486,0,516,['#8cacc7','#486582','#30485d']))
  for(let i=0;i<37;i++){let x=random()*172,y=511+3*sin(.062*x);line(x,y,x-.47,y+3+random()*18,.89+1.2*random(),'#afc5d87f')}
  path('M0 626 Q111 614 145 660 Q195 669 216 708 Q298 747 340 881 L354 902 L0 902Z',grad(0,618,61,891,['#748ba5','#304760','#132636']))
  // Snow-covered pines. The branchlets have their own droop, shadow, and snowy upper edge.
  const pine=(x,y,h,light,co)=>{
   c.save();c.translate(x,y);c.scale(h/200,h/200)
   line(0,1,0,-191,4,co)
   for(let b=0;b<27;b++){
    let f=b/27, u=-197+f*175
    for(let sgn of [-1,1]){
     let l=(.6+random()*.53)*(6+f*56),drop=(8+8*f)+random()*8
     let top=l*sgn
     path('M0 '+u+' Q'+top*.4+' '+(u+4)+' '+top+' '+(u+drop)+' L0 '+(u+23)+'Z',co)
     for(let k=0;k<12;k++){
      let f=k/12, x=f*top, yy=u+f*drop+random()*3
      line(x,yy,x+sgn*(random()*8+2),yy+4+random()*9,1.2+random()*2,co)
      if(random()<.76)line(x,yy-1,x+sgn*6,yy+2+random()*2,1+random()*3,light)
     }
    }
   }
   c.restore()
  }
  for(const [x,y,h] of [[228,877,173],[112,741,216],[51,742,246],[201,865,206],[328,943,221],[461,936,185],[564,948,181],[1489,1002,218],[1567,993,242],[1612,931,272]])pine(x,y,h,'#4c6880','#142837')
  begin(pines);c.translate(18,0)
  for(const [x,y,h] of [[2,888,307],[111,947,274],[212,974,242],[357,985,199],[1434,1012,168],[1541,1107,310],[1622,1006,265]])pine(x,y,h,'#243e56','#091926')
  begin(near)
  // Aurora-amber safety lantern at the tunnel mouth.
  fill(164,567,7,13,'#0c1828');fill(165,570,5,6,'#e29445')
  haze(167,573,40,46,'#ffb75c77')
  fill(165.7,570.5,3.7,5,'#fff3ba')

  c=atlas.getContext('2d'); c.scale(2,2)
  // Brushed aluminium, upper light strip and underbody with bogies, suspension and pipes.
  for(let car=0;car<3;car++){
   c.save();c.translate((car+(car===0?1:0))*L,0)
   if(car===0)c.scale(-1,1)
   const cab=car!==1, n=cab?10:14, length=cab?350:471
   fill(23,82,length-14,12,'#111926')
   for(let bx of [55,length-34]){
    for(let i of [-15,15]){
     oval(bx+i,95,8,8,'#111521');oval(bx+i,95,6.4,6.4,'#516073')
     oval(bx+i,95,5.5,5.5,'#13192a');oval(bx+i,95,2.3,2.3,'#6e7988')
    }
    box(bx-27,89,54,7,3,'#162133')
    for(let i=-19;i<=19;i+=6)fill(bx+i,91,4,2,'#525d6b')
   }
   fill(91,89,length-177,7,'#102033')
   for(let xx=94;xx<length-104;xx+=22)box(xx,91,21,5,1.2,'#283547')
   for(let k=0;k<3;k++){
    let xx=47+96*k
    box(xx,17,61,8,3,'#304254');fill(xx+3,17,54,1,'#a7bdd2')
    for(let j=xx+6;j<xx+54;j+=2.3)fill(j,18,1,3,'#132638')
   }
   if(!cab){
    line(281,21,258,10,2.1,'#0c1f31');line(258,10,297,.5,1.2,'#182737')
    line(280,.69,309,.69,1.5,'#142431');line(272,19,252,10,1.2,'#172a3a');line(252,10,291,.5,.8,'#556579')
   }
   const body=cab?'M5 28 Q5 22 13 22 L324 22 Q360 22 388 38 C415 51 425 57 457 63 Q479 69 477 81 Q477 90 463 92 L370 92 L342 88 L5 88Z':'M5 28 Q5 22 13 22 L465 22 Q473 22 473 28 L473 88 L5 88Z'
   path(body,grad(0,21,0,92,['#758a9e',[.042,'#adc9df'],[.126,'#dceef5'],[.162,'#f6fcff'],[.235,'#dceaf6'],[.59,'#cddbe8'],[.685,'#f2f5fc'],[.822,'#c4d2e1'],[.91,'#8495ac'],'#304055']))
   path(body,'#90a6bd',.6)
   line(13,25,length-23,25,1,'#f3f7fb')
   fill(5,35,length-6,27.5,grad(0,35,0,62.5,['#364758','#0f1721','#17283c','#3c4f5d']))
   fill(5,36,length-6,1.2,'#111925')
   fill(5,65,length-6,1.1,'#bf923b')
   fill(5,70,length-6,7,grad(0,70,0,77,['#126384','#0d445d','#0e7286']))
   fill(5,78,length-6,.7,'#fff6e8')
   fill(6,85,length-6,2,'#384e60')
   if(cab){
    path('M341 22 Q365 23 389 37 C406 45 425 57 450 61 Q409 57 384 49 Q369 46 348 35Z',grad(340,21,402,57,['#425565','#0c1520','#172635','#2f4655','#0f1c2a']))
    path('M362 29 Q380 33 398 44 L420 54 L397 49Z','#647e8c')
    path('M341 22 Q365 23 389 37 C406 45 425 57 450 61','#b0c7df',1.05)
    path('M373 32 L383 44 L391 46 L380 34Z','#12202b')
    path('M346 34 Q383 46 405 56 Q438 61 458 65 Q425 61 349 62.5Z',grad(350,34,380,65,['#2c465a','#0e1c2a','#304156']))
    path('M348 70 Q403 71 443 65 Q420 69 348 77Z','#10627e')
    path('M348 65 Q396 65 440 63 Q387 66 348 66Z','#c69c52')
    path('M334 84 Q373 85 423 82 Q464 81 477 76 Q475 90 463 92 L377 92Z',grad(0,80,0,92,['#465b71','#1b324a','#223a55']))
    path('M433 69 Q448 64 462 67 L468 72 Q447 73 433 69Z','#172f44')
    let co=car===2?'#fff8db':'#ff523d'
    oval(454,69.8,8.3,1.8,co);oval(466,77,2.5,1.7,co)
    line(436,84,472,81,.78,'#8b9aaa')
    for(let k=0;k<6;k++)line(399+k*2,85,398+k*2,88,.8,'#0a1724')
   }
   for(let i=0;i<n;i++){
    const x=46+i*28, y=39, dim=random()<.14
    box(x-1,y-1,25,21,3.7,'#0b1421')
    box(x,y,23,19,3,grad(x,y,x,y+19,dim?['#5f7884','#8c916f','#4a4b48','#192638']:['#da9b56','#ffe2a8','#f3bd73','#78583c','#302d2e']))
    fill(x+3,y+1,17,1,dim?'#ede9bb8c':'#fff8de')
    fill(x+1,y+4,21,.75,'#854c29a6')
    for(let a=0;a<2;a++){
     const xx=x+5.1+a*10, yy=y+10.4+random()*3
     if(random()>.24){
      const hair=random()>.46?'#342a25':'#594337'
      oval(xx,yy,2+random()*.8,2.8,hair);oval(xx+.35,yy+.35,1.7,2.05,'#705038')
      oval(xx-.65,yy-.62,1.85,2.17,hair)
      oval(xx-.3,yy+4.3,3.5,3.7,'#332b2a')
     }
     box(xx-4.9,y+12.6,4.8,6.7,1.8,'#373538')
     line(xx-4.4,y+13,xx-.7,y+13,.65,'#c08651')
    }
    if(random()<.36)fill(x+11,y,.86,18,'#352c2cba')
    path('M'+(x+7)+' 40 L'+(x+12)+' 40 L'+(x+6)+' 57 L'+(x+2)+' 57Z','#fff9dd29')
   }
   for(let x of [13,cab?332:445]){
    box(x,31,20,52,2.8,'#243846');box(x+1,31.8,18,50.6,2.4,grad(0,32,0,84,['#e4ebfa','#8296ad','#dceaf3','#8094a8']))
    box(x+3.7,37,12.6,23.3,2.3,'#19222d');box(x+4.6,38,10.8,21.4,1.7,grad(0,38,0,59,['#f4d194','#a48b66','#494c4f','#2c3338']))
    fill(x+1,70,18,7,'#126381');fill(x+15.5,63,2,4,'#45606d');fill(x+5.6,33,8.8,1.4,'#eda34b')
   }
   for(let i=0;i<17;i++){
    let x=random()*(length-12)+5
    fill(x,33,2+random()*6,46,grad(0,33,0,79,['#b9e2ff00','#e5f2ff12','#c3effa00']))
   }
   c.restore()
  }
  for(let x of [L,L*2]){
   fill(x-5,27,10,60,'#162432')
   for(let j=-4;j<5;j+=2)fill(x+j,28,.92,56,'#526076')
  }
  const tex=new Uint32Array(c.getImageData(0,0,span*2,216).data.buffer)
  const ctx=stage.getContext('2d'),raw=ctx.createImageData(1600,260),pixels=new Uint32Array(raw.data.buffer)
  const wm=new Float32Array(1600), row=new Int32Array(1600*260), amount=new Uint8Array(1600*260), scene=[]
  for(let x=0;x<1600;x++){
   wm[x]=(x+.5)/mag(x+.5)
   for(let y=0;y<260;y++){
    let target=((y+540.5-lineY(x+.5))/mag(x+.5)+102)*2-.5,n=floor(target)
    amount[y*1600+x]=floor((target-n)*256)
    row[y*1600+x]=n>=0&&n<215?n*span*2:-1
   }
  }
  for(let i=0;i<350;i++)scene.push([random(),random(),random(),random(),random()])
  const beam=mk(540,252),bc=beam.getContext('2d'),bm=bc.createImageData(540,252)
  for(let y=0;y<252;y++)for(let x=0;x<540;x++){
   const a=x/540,b=(y-82-x*.113)/(5+x*.115),j=(y*540+x)*4
   bm.data[j]=255;bm.data[j+1]=233;bm.data[j+2]=184
   bm.data[j+3]=Math.exp(-1.3*b*b)*(1-a)*(1-a)*(225+52*random())
  }
  bc.putImageData(bm,0,0)
  r=railPass._cache={beam,pines,back,near,stage,tex,ctx,raw,pixels,wm,row,amount,scene}
  c=g
 }
 const {beam,pines,back,near,stage,tex,ctx,raw,pixels,wm,row,amount,scene}=r
 c.save();c.drawImage(back,0,476)
 if(front-span<850&&front>164){
  pixels.fill(0)
  const lower=max(204,floor(pass(max(0,front-span)))),upper=front>=824?1600:min(1600,Math.ceil(pass(front)))
  const ma=0xff00ff
  const blend=(a,b,w,k)=>a===b?a:((((a&ma)*k+(b&ma)*w)>>>8)&ma)|((((a>>>8&ma)*k+(b>>>8&ma)*w))&0xff00ff00)
  for(let x=lower;x<upper;x++){
   const u=(wm[x]-front+span)*2-.5, f=floor(u), w=floor((u-f)*256), k=256-w
   if(f<0||f>=span*2-1)continue
   const y0=max(0,floor(lineY(x,-102)-541)),yn=min(260,Math.ceil(lineY(x,6)-539))
   for(let j=y0*1600+x;j<yn*1600;j+=1600){
    const v=row[j];if(v<0)continue
    const i=v+f,z=amount[j],b=i+span*2
    const a=blend(tex[i],tex[i+1],w,k),h=blend(tex[b],tex[b+1],w,k)
    pixels[j]=blend(a,h,z,256-z)
   }
  }
  ctx.putImageData(raw,0,0); c.drawImage(stage,0,540)
  haze(202,601,136,101,'#0c1821da','#17253700')
  // Optical reflections from the bridge's warm inspection lamps.
  for(let s=170;s<845;s+=78){
   if(s<front-span+11||s>front-61)continue
   const x=pass(s),k=mag(x),y=lineY(x,-30)
   haze(x,y,19*k,37*k,'#ffd48b64')
   haze(x,y,3*k,35*k,'#fff9d97c')
  }
  // Airborne ice particles carried over the ties, with a vortex behind the last car.
  const tail=front-span,opa=c.globalAlpha
  for(let i=0;i<scene.length;i++){
   const [ph,a,b,d,e]=scene[i]
   let m=(ph+play*(.39+.22*d))%1,s=i<236?174+655*a:tail-102*m+22*e
   if(s<171||s>824||s>front-34||s<tail-115)continue
   let x=pass(s),k=mag(x),y=lineY(x,-3-(5+14*e)*sin(PI*m)+3*sin(13*m+b*6))
   let opacity=.12+.44*(1-m)
   c.globalAlpha=opa*opacity;fill(x,y,k*(.67+1.5*d),k*(.45+.75*e),'#d4ebff')
  }
  c.globalAlpha=opa
 }
 if(front<878){
  const x=pass(front-23),k=mag(x), y=lineY(x,-32)
  let a=c.globalAlpha;c.globalAlpha*=cl((front-150)/60)*cl((1690-x)/108)
  c.globalCompositeOperation='screen'
  c.drawImage(beam,x,y-41*k,270*k,126*k)
  haze(x+99*k,lineY(x+99*k,-4),119*k,12*k,'#ffe4a17d')
  haze(x,y,73*k,33*k,'#ffe399d9');haze(x,y,82*k,2.3*k,'#ffeebb7a')
  haze(x,y,23*k,12*k,'#fff1cadd');oval(x,y,6*k,1.64*k,'#fffdf5')
  c.globalCompositeOperation='source-over';c.globalAlpha=a
 }
 if(front-span>145&&front-span<831){
  const x=pass(front-span+23),k=mag(x), y=lineY(x,-32)
  haze(x,y,46*k,25*k,'#ff652375');haze(x,y,93*k,3*k,'#ff5c3759')
 }
 c.drawImage(near,0,476)
 c.drawImage(pines,-18-17*sin((view-.5)*2.6),476)
 c.restore()
}


// Sequence, foreground choreography and editorial typography.
let coldCues=new Map()
function sparkArc(t,x0,y0,x1,y1,lift,seed=7){
 if(t<0||t>1.45)return
 const f=winterKit(),rand=dice(seed)
 let point=v=>[mix(x0,x1,v),mix(y0,y1,v)-Math.sin(Math.PI*v)*lift+21*Math.sin(v*TAU*1.6)]
 let [x,y]=point(cut(t))
 scope(()=>{
 g.globalCompositeOperation='lighter'
 for(let n=0;n<255;n++){
   let life=rand()*.45,pos=t-life
   if(pos>1||pos<0)continue
   let [qx,qy]=point(pos),d=rand()*life*216,ang=rand()*TAU,sz=(rand()*10.2+3)*(1-.98*life)
   g.globalAlpha=(1-life/.45)**1.4
   g.drawImage(f.flare[n%3?1:0],qx+d*Math.cos(ang)-sz,qy+d*Math.sin(ang)+123*life*life-sz,2*sz,2*sz)
 }
 })
 if(t<=1)spangle(x,y,32,Math.sin(Math.PI*t)**.28,t*2)
}
function signedPic(k){return k.startsWith('look')||['sleigh','snowgirl','surprise','dining','penguins','pile','az0','az1','dad','toys'].includes(k)||k.startsWith('art_')}
function lowerStory(b,tm){
 if(!b.head&&!b.k)return
 const [ls,sz]=fit(b.head,1450,53,36,P,2)
 alpha(S(tm,.44,1.4),()=>{
 rect(0,575,W,325,wash(0,575,0,900,[[0,'#03101b00'],[.32,'#03101bca'],[1,'#020810fa']]))
 const yy=ls.length===2?743:795
 if(b.k)tag(b.k,800,yy-67,29,oat,'center',1400)
 write(ls,800,yy+15*(1-ramp(tm,.55,1.53)),sz,1450,paper,P,1.12,'center')
 })
}
function stencil(id,tm,box,poly){
 const swift=(n,base=.125)=>S(tm,n,n+base)
 switch(id){
 case 'press':
  if(tm>3.1)box(0,0,.279,1)
  if(tm>3.56)box(.749,0,1,1)
  for(let k of [3.13,3.59,4.07,4.87,5.8])if(tm>=k&&tm<k+.21)alpha(Math.exp(-(tm-k)*15),()=>glow(k===3.59||k===4.87?.954:.081,k===4.07||k===4.87?.75:.24,.44,'#fff'))
  return tm>3.1
 case 'liberty':if(tm>2.7)box(0,0,1,.336);return tm>2.7
 case 'goose':if(tm>6.1)box(0,.675,.413,.917);return tm>6.1
 case 'teddy':if(tm>3.1)box(0,.57,1,1);return tm>3.1
 case 'japan':if(tm>3.46)poly([[0,.44],[.412,.44],[.412,.55],[1,.55],[1,1],[0,1]])
 return tm>3.46
 case 'suitcases':{
  if(tm<1.8)return false
  const y=[.796,.715,.636,.561,.469,.383,.293,.207,.117,0][Math.min(9,Math.floor((tm-1.8)*1.98))]
  scope(()=>{g.beginPath();g.rect(0,y,1,1-y);g.clip()
   poly([[0,0],[.377,0],[.377,.59],[.43,.69],[.43,1],[0,1]])})
  return true
 }
 case 'goat':{
  if(tm<3.05)return false
  let r=tm<3.83?.698:tm<4.55?.799:tm<5.24?.895:1
  box(.495,.49,r,1);return true
 }
 case 'swiss':{
  if(tm<3.14)return false
  let d=tm-3.14,off=mix(-.397,-.052,ramp(d,0,.85))+.012*Math.exp(-d*2.24)*Math.sin(d*10)
  scope(()=>{g.translate(off,0);poly([[0,0.4181],[0.0266,0.424],[0.0553,0.4342],[0.0616,0.4336],[0.0893,0.4187],[0.1222,0.4079],[0.1679,0.3977],[0.1902,0.3983],[0.2136,0.4049],[0.2412,0.4205],[0.2604,0.439],[0.2763,0.4581],[0.288,0.4773],[0.305,0.4779],[0.3209,0.485],[0.3262,0.4934],[0.3252,0.5048],[0.3146,0.512],[0.3029,0.5161],[0.2816,0.5185],[0.2657,0.5132],[0.2508,0.509],[0.2497,0.5335],[0.254,0.5371],[0.2806,0.5329],[0.3039,0.5341],[0.3284,0.5407],[0.3486,0.552],[0.3571,0.5646],[0.3496,0.5766],[0.3337,0.5861],[0.3039,0.5921],[0.2774,0.5933],[0.2465,0.5897],[0.2232,0.5831],[0.2094,0.5951],[0.2157,0.6059],[0.2083,0.6322],[0.1966,0.6525],[0.1828,0.6633],[0.1626,0.6669],[0.1477,0.6615],[0.1116,0.6693],[0.0935,0.6878],[0.0744,0.6962],[0.0744,0.7075],[0.0935,0.7135],[0.1031,0.7237],[0.1211,0.7518],[0.1116,0.7566],[0.0691,0.762],[0.0276,0.7632],[0.0128,0.7829],[0,0.7925]])})
  return true
 }
 case 'kym':if(tm>8)box(.706,.28,1,.64);return tm>8
 }
 return false
}
function cameraSheet(keys,tm,xc,yc,mw,mh,angle=0,magnify=1,limit=.74,leave=false){
 let id=keys[0],im=assets[id]
 if(!im||!im.width)return
 let ratio=im.width/im.height,s=Math.min(mh,mw/ratio),h=s,w=ratio*s
 const shift=1-ramp(tm,-.09,1.11),a=Math.exp(-3.14*tm)*Math.sin(7.34*tm)
 let showing=signedPic(id)
 scope(()=>{
  let sway=leave?0:.0034*Math.sin(clockT*.56)
  g.translate(xc+(xc>800?106:-106)*shift,yc+74*shift+11*a)
  g.rotate(angle+(xc>800?.071:-.066)*shift+.011*a+sway)
  g.scale(magnify*(1-.067*shift),magnify*(1-.071*shift))
  // Dense contact shadow and a second wider soft penumbra.
  for(let i=13;i>=0;i--){const d=2*i+2;rect(-w/2-d+3,-h/2-d+13,w+2*d,h+2*d,'#00050c12')}
  rect(-w/2-9,-h/2-7,w+18,h+22,'#bdb4a5')
  rect(-w/2-9,-h/2-9,w+18,h+21,'#fffaf0')
  rect(-w/2-1,-h/2-1,w+2,h+2,'#4b453c')
  scope(()=>{
   g.translate(-w/2,-h/2);g.scale(w,h);g.beginPath();g.rect(0,0,1,1);g.clip()
   let zoom=['P04','W31'].includes(id)?1.114:id==='T12'?1.03:1
   if(zoom>1){g.translate((1-zoom)*.5,(1-zoom)*.375);g.scale(zoom,zoom)}
   g.drawImage(im,0,0,1,1)
   for(let k of keys.slice(1)){
    let art=assets[k];if(!art)continue
    const poly=p=>scope(()=>{g.beginPath();for(let i=0;i<p.length;i++){let [x,y]=p[i];if(i===0)g.moveTo(x,y);else g.lineTo(x,y)}
      g.closePath();g.clip();g.drawImage(art,0,0,1,1)})
    if(stencil(k,tm,(x,y,r,b)=>poly([[x,y],[r,y],[r,b],[x,b]]),poly))showing=true
   }
  })
  const shineAt=(tm-.18)/1.84
  if(shineAt>0&&shineAt<1){
   g.beginPath();g.rect(-w/2-8,-h/2-9,w+16,h+21);g.clip()
   let sx=mix(-w*.91,w*1.04,shineAt)
   g.transform(1,0,-.36,1,0,0)
   rect(sx-110,-h/2-10,220,h+23,wash(sx-110,0,sx+110,0,[[0,'#fff8dd00'],[.47,'#fffce71a'],[1,'#ffeedb00']]))
  }
 })
 return showing
}
function composePortrait(b,s,t,tm,duration){
 let list=b.pic.split(' '),award=b.style==='award',pair=b.style==='duo',left=!award&&!pair&&[0,1,4].includes(s.i%7)
 if(['japan','stamp','daughter','travel','welcome','swiss','almaty','trips'].includes(s.id))left=false
 winterWorld(t,award?'honour':'normal');veil(!left,award?.95:.93)
 cinemaSnow(clockT,'snow',award?.67:.83)
 let centre=left?435:1171,im=assets[list[0]],ratio=im?im.width/im.height:.68
 let start=award&&b.at?t:tm
 let some=false
 if(pair){
  const sizes=[[888,450,431,735,-.042],[1334,446,421,737,.037]]
  for(let [index,k] of list.entries()){
   some=cameraSheet([k],Math.max(0,tm-index*.252),...sizes[index],.977+.023*S(tm,0,duration))||some
  }
 }else{
  let h=award?759:773,w=award?725:759
  let zoom=.992+.026*S(start,-1.7,award?s.len:duration+1.5)
  if(award)zoom+=.011*Math.sin(Math.PI*t/s.len)
  let angle=award?0:left?-.026:.024
  if(s.id==='stamp'||s.id==='dream')angle=-.02
  some=cameraSheet(list,start,centre,446,w,h,angle,zoom)
 }
 let xx=pair?79:left?850:99,mw=pair?539:left?680:668
 if(award){
  let place={third:'III',second:'II',first:'I'}[s.id]
  alpha(.095*S(t,.05,1.4),()=>text(place,435,687,638,'#e2b55a',P,'normal','center',747))
  let first=s.b[0]
  curtain({...first,copy:first.copy},t,mw,xx,'winner')
  if(b.at)alpha(S(tm,0,.91),()=>{
    let ls=lines(b.copy,753,33,B)
    write(ls,xx,729,33,753,'#ffdc97',B,1.21)
  })
  if(t<3.6)sparkArc((t-.09)*.46,870,783,1550,209,267,19)
 }else curtain(b,tm,mw,xx,pair?'pair':'normal',1.22)
 spruce(clockT,'edge')
 cinemaSnow(clockT,'edges',.5)
 if(award)ribbonRain(tm-1.07);if(some)fantasy(left?727:1516,857)
 if(list[1]&&list[1]==='liberty')for(let r of [2.701,6.106])if(tm>r&&tm<r+.33)exposure(tm-r)
 if(list.includes('suitcases'))for(let k=0;k<10;k++){
   let d=tm-1.8-k/1.98
   if(d>0&&d<.38)spangle(1021,667-66*k,33,Math.sin(d/.38*Math.PI),d)
 }
}
function photoRoll(b,s,t,tm){
 const id=b.pic,im=assets[id]
 if(!im)return
 let scale=(id==='lookktz31'?1.047:1.041)+.009*Math.sin(clockT*.5)
 if(im.width/im.height>1.22&&im.width/im.height<1.42){
   let iw=1600,ih=iw*im.height/im.width
   let sy=(ih-900)*.77
   let d=1-S(tm,.25,5.3),z=scale+d*.06
   scope(()=>{g.translate(800,450);g.scale(z,z);g.drawImage(im,-800,-450-sy,1600,ih)})
 }else if(im.width/im.height<1.16){
   winterWorld(t);cinemaSnow(clockT,'snow',.96);cameraSheet([id],tm,800,447,1350,798,.004,1.008)
 }else cover(id,0,0,1600,900,.5,.12,1.001+.021*ramp(tm,-1,6))
 rect(0,721,1600,180,wash(0,721,0,900,[[0,'#04132700'],[1,'#03091788']]))
 cinemaSnow(clockT,'edges',.84)
 fantasy(1538,851)
 if(b.head||b.copy)strip(b,tm)
}
function stat(b,s,t,tm){
 winterWorld(t,'night');if(s.id==='heart'||s.id==='dreamhouse')festivalLights(tm,'full');cinemaSnow(clockT,'snow',1.04)
 let rail=b.style==='train', awards=s.id==='honours'
 if(rail){railPass(t,8.4);cinemaSnow(clockT+.22,'edges',1.2)}
 rect(0,0,W,rail?509:763,wash(0,0,0,rail?509:763,[[0,'#03112536'],[.35,'#03102589'],[.75,'#041528aa'],[1,'#030f1800']]))
 let height=rail?232:355
 const [title,sz]=fit(b.head,1390,rail?107:104,55,P,2),sub=lines(b.copy,1210,42,B)
 let y=height-(title.length-1)*sz*.48-(sub.length-1)*15
 const centre=(str,Y,f,col=paper,style=P)=>text(str,800,Y,f,col,style,'normal','center',1400)
 alpha(S(tm,.08,.73),()=>tag(b.k,800,y-79+(1-ramp(tm,0,.66))*11,32,oat,'center',1390))
 const d=1-ramp(tm,.07,1.37)
 g.save();g.shadowBlur=26;g.shadowColor='#031224c0'
 alpha(S(tm,.1,.96),()=>{
  g.translate(800,y+sz*.42+22*d);g.scale(.962+.038*(1-d),.962+.038*(1-d));g.translate(-800,-y-sz*.42)
  write(title,800,y+sz*.43,sz,1400,paper,P,1.12,'center')
 })
 if(b.copy)alpha(S(tm,1.39,2.16),()=>{
  write(sub,800,y+sz*(title.length-.556)+85+(1-ramp(tm,1.4,2.4))*15,42,1250,paper,B,1.24,'center')
 })
 g.restore()
 if(!rail){
  sparkArc((tm-.21)*.43,265,653,1355,650,61,s.i*911)
  spruce(clockT,'edge')
 }
}


function hero(b,s,t,tm){
 const outro=s.id==='five',intro=s.id==='title',end=s.len
 const pull=b.pic?S(tm,end-3.89,end-.25):0
 const drop=intro?Math.max(0,Math.exp(-2.6*tm)*Math.cos(tm*3.42)):0
 winterWorld(t,s.id==='honours'?'honour':'normal')
 if(outro||s.id==='honours')festivalLights(t,outro?'full':'rim');cinemaSnow(clockT,'snow',1.18)
 veil(true,.47)
 alpha(1-S(pull,0,.59),()=>{
   curtain(b,tm,808,106,'intro',2.15)
   sparkArc((tm-.39)*.44,15,697,1050,447,43,60)
 })
 bauble(tm,pull,b.pic,1195,73,253,drop)
 if(pull<.67)alpha(1-S(pull,0,.47),()=>spruce(clockT,'hero'))
 if(pull>.8)alpha(S(pull,.8,1),()=>cinemaSnow(clockT,'edges',.67));if(pull<1)alpha(1-S(pull,.04,.77),()=>cinemaSnow(clockT+.11,'edges',.56))
}
function firstsnow(b,s,t,tm){
 winterWorld(t,'night')
 cinemaSnow(clockT,'snow',1.19)
 let fontSize=186,z=1.18-.19*S(tm,-.38,7.3)
 scope(()=>{
   g.translate(800,379);g.scale(z,z)
   g.shadowColor='#f7c07463';g.shadowBlur=45
   alpha(S(tm,.84,2.11),()=>text('Зерде',0,31,fontSize,paper,P,'normal','center',1200))
   alpha(S(tm,1.88,2.52),()=>tag('Декабрь  2026',0,119,32,'#ffe0aa','center',980))
 })
 sparkArc((tm-.21)*.45,-151,801,1787,322,252,474)
 if(tm<2.45){
  const sweep=S(tm,-.16,2.43)
  scope(()=>{
   g.beginPath();g.moveTo(0,-20)
   function border(j){
     let m=(j+40)*11
     return sweep*2370-370+.23*(j-450)+57*Math.sin(j*.011+tm*3.4)+37*Math.sin(j*.028-tm)+11*Math.cos(m)
   }
   for(let j=-10;j<=920;j+=5)g.lineTo(border(j),j)
   g.lineTo(1610,920);g.lineTo(1610,-20);g.closePath();g.clip()
   cover('laugh2',0,0,W,H,.5,.34,1+.092*S(t,6,17.7))
   rect(0,0,W,H,wash(2370*sweep-676,0,2370*sweep+198,0,[[0,'#ffefd9aa'],[.53,'#e2f1ff47'],[1,'#fff0']]))
  })
  cinemaSnow(clockT,'storm',Math.sin(Math.PI*cut(tm/2.45))*.93)
 }
 if(tm>4.85){
  let p=S(tm,4.8,7.96);sparkArc((tm-4.85)*.484,500,75,1655,426,-306,378)
  if(tm>6.73)alpha(1-S(tm,7.82,8.8),()=>cinemaSnow(clockT,'storm',p*.88))
 }
}
function finalCard(b,t,tm){
 winterWorld(t,'album')
 cinemaSnow(clockT,'snow',.98)
 reunion(tm)
 alpha(S(tm,5.39,6.5),()=>{
  scope(()=>{g.shadowColor='#000';g.shadowBlur=18
   text('С Новым годом,',1270,646,56,paper,P,'normal','center',478)
   text('«Зерде»!',1270,714,67,paper,P,'normal','center',457)
   alpha(S(tm,6.25,7.38),()=>text(b.copy,1270,783,35,oat,B,'normal','center',473))
  })
 })
 spruce(clockT,'edge')
 cinemaSnow(clockT+.87,'edges',.69)
 if(tm>4.9&&tm<8.4)sparkArc((tm-5)*.47,980,773,1690,572,147,89)
}
function albumPage(b,s,t) {
 const pic=assets[b.pic];if(!pic)return
 const ratio=pic.width/pic.height,wide=ratio>1.706
 const fade=S(t,.025,2.99),dir=s.i%2===0
 if(wide)cover(b.pic,0,0,W,H,.50,.40,1.002+.020*(dir?fade:1-fade))
 else{
  if(!albumPage.stage){
   const save=g,bg=mk(1120,630)
   g=bg.getContext('2d');g.scale(.7,.7)
   winterWorld(3.05,'night');rect(0,0,W,H,'#04142180')
   albumPage.stage=bg;g=save
  }
  g.drawImage(albumPage.stage,0,0,W,H)
  cinemaSnow(clockT,'snow',.91)
  const height=(ratio>1.38?881:848)*(1+.014*(dir?fade:1-fade)),width=height*ratio
  const x=(W-width)/2,y=(H-height)/2
  scope(()=>{g.shadowBlur=30;g.shadowColor='#0009';rect(x-1,y-1,width+2,height+2,'#f1dbb3')})
  g.drawImage(pic,x,y,width,height)
 }
 cinemaSnow(clockT,'edges',.55)
 if(s.id==='pic100'){
   alpha(S(t,.44,1.18),()=>{
    rect(0,560,W,340,wash(0,560,0,900,[[0,'#03111f00'],[.68,'#03111fcd'],[1,'#010b14ee']]))
    text('С Новым годом, «Зерде»!',800,760,69,paper,P,'normal','center',1280)
    text('Жаңа жыл құтты болсын!',800,827,37,oat,B,'normal','center',1300)
   })
 }
 fantasy(1561,864)
}

function paint(s,t,j){
 clockT=s.start+t+flow
 if(s.i<4){doc(s.i+1,t);return}
 let b=s.b[j],style=b.style,tm=Math.max(0,t-b.at),duration=(s.b[j+1]?.at??s.len)-b.at
 if(style==='album')albumPage(b,s,t);else if(style==='sky')firstsnow(b,s,t,tm)
 else if(style==='ball')hero(b,s,t,tm)
 else if(style==='grid'){
  kineticPrints(b.pic,tm,duration,b.head||b.k?'story':'burst')
  spruce(clockT,'edge')
  cinemaSnow(clockT,'edges',1.16)
  lowerStory(b,tm-.2)
  if(b.pic.split(' ').some(signedPic))fantasy(1510,852)
 }
 else if(style==='end')finalCard(b,t,tm)
 else if(style==='cast')photoRoll(b,s,t,tm)
 else if(style==='stat'||style==='train')stat(b,s,t,tm)
 else if(style==='beard'){
  let p=1+.034*S(t,b.at,b.at+duration)
  cover(b.pic,0,0,W,H,.5,.45,p)
  if(b.pic==='az1'&&tm<1.8){
  const q=ramp(tm,.07,1.81),bottom=318+q*761
  for(let n=0;n<7;n++){
   let y=bottom+22-6.8*n
   alpha(n===0?1:.20,()=>{
     g.beginPath();g.moveTo(0,y-28)
     for(let i=660;i<=1435;i+=1){
       const x=(i-1041)/285,noise=4.6*Math.sin(i*2.11+2*n)+3.7*Math.cos(i*.231)+11*Math.sin(i*328.15+n*.5)+5.7*Math.sin(i*.062)
       g.lineTo(i,y-Math.min(128,144*x*x)+noise)
     }
     g.lineTo(1600,y);g.lineTo(1600,900);g.lineTo(0,900);g.closePath();g.clip();cover('az0',0,0,1600,900,.5,.45,p)
   })
  }
  for(let j=0;j<13;j++){
   let x=840+j*31
   spangle(x,bottom-160*((x-1041)/285)**2+Math.sin(6*j+t)*29,9+Math.cos(j+3*t)*7,.73,j)
  }
 }

 if(b.pic==='dad')for(let [x,y,j] of [[912,449,0],[1086,477,1],[935,591,2],[1110,670,3],[889,669,4]])spangle(x,y,11+3*Math.cos(t*2.7+j),.45+.41*Math.sin(t*2.59+j),j)
  rect(0,0,830,H,wash(0,0,823,0,[[0,'#040b13dd'],[.6,'#040b1359'],[1,'#040b1300']]))
  cinemaSnow(clockT,'edges',.63);curtain(b,tm,612,104,'intro');fantasy()
 }
 else if(style==='product'){
  let z=1.02+.066*S(t,-.46,15)
  cover(b.pic,0,0,W,H,.73,.52,z);curtain(b,tm,650,87,'normal',1.4);shine(t,.1,2.25);shine(t,9.25,11.2);pinRibbon(t);ribbonRain(t-.84)
  cinemaSnow(clockT,'edges',.74)
 }
 else if(style==='car'){advert(t);if(t>=17.36)ribbonRain(t-17.36)}
 else if(style==='focus'){focus(b,s,t,tm,j);cinemaSnow(clockT,'edges',.61)}
 else if(['wide','strong','race'].includes(style)){
   wide(b,s,t,tm,j)
   if(style==='wide'&&s.id!=='burn')cinemaSnow(clockT,'edges',.67)
   if(s.id==='burn'&&t>6)cinemaSnow(clockT,'edges',.6*S(t,6,10))
 }
 else composePortrait(b,s,t,tm,duration)
 if(b.pic==='art_confetti'||b.pic==='art_powder'||b.pic==='art_snowdance')ribbonRain(tm,'all');if(b.effect==='snap')exposure(tm)
}


let buf,prevKey=null,prevCan
function surface(c){
 g=c.getContext('2d',{alpha:false});g.setTransform(u,0,0,u,0,0);g.globalAlpha=1;g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium'
}
function draw(s,t,previous=null,errors=null,oldTime=null,extra=0){
 flow=extra
 audit=errors
 surface(out);t=Math.min(s.len,Math.max(0,t))
 let j=Math.max(0,s.b.findLastIndex(v=>v.at<=t)),beat=s.b[j],tm=t-(beat?.at||0)
 const parent=j?s:previous,entry=j?j-1:parent?.b.length-1
 const dt=(j?beat.effect==='snap'?.092:beat.effect==='link'?0:beat.style==='grid'?.27:.59:s.i<5||s.id==='new'?0:s.id==='ad'?.29:beat.style==='album'?.40:.61)
 if(parent&&tm<dt){
  if(!prevCan){prevCan=mk(out.width,out.height);buf=mk(out.width,out.height)}
  const id=parent.id+'-'+entry+'-'+s.id+'-'+(j?'':oldTime)
  if(id!==prevKey){
   prevKey=id;surface(prevCan);paint(parent,j?beat.at-.001:oldTime??parent.len,Math.max(0,entry))
  }
  surface(buf);paint(s,t,j);surface(out);g.drawImage(prevCan,0,0,W,H)
  alpha(S(tm,0,dt),()=>g.drawImage(buf,0,0,W,H))
 }else paint(s,t,j)
}
function warm(what){let old=g;g=mk(160,90).getContext('2d');g.scale(.10,.10);if(what==='world')winterKit();if(what==='glass')glassKit();if(what==='optics')cinemaSnow(0,'snow',1);if(what==='fir')spruce(0,'edge');if(what==='train')railPass(2,10);g=old}return {draw,doc,advert,paint,warm,bauble,winterWorld,cinemaSnow,spruce,railPass,curtain,spangle,compose:typeof costumeFrame==='function'?costumeFrame:null}
}
if(typeof module!=='undefined')module.exports=theatre

