/* Painted theatre for the four winter disguises. Coordinates in stage units
   (1600 by 900). The actual portraits stay in their original image elements. */
window.ZTheatre=(()=>{
  'use strict'
  const looks=[
    {pile:[182,9,39],back:'#521118',glow:'254,159,63',accent:'#ffc467',ink:'#4e0b16',gem:'#bd1f2d'},
    {pile:[5,112,110],back:'#023c42',glow:'107,233,228',accent:'#89e5d9',ink:'#032f37',gem:'#20b99e'},
    {pile:[132,18,103],back:'#460a39',glow:'255,130,151',accent:'#ffc299',ink:'#37082c',gem:'#e73955'},
    {pile:[32,55,126],back:'#071b46',glow:'127,174,255',accent:'#b9d6ff',ink:'#071b3f',gem:'#315292'}
  ]
  const {sin,cos,exp,PI}=Math,TAU=2*PI
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
  const gate=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t))
  const spring=(t,k=5,w=12)=>t<0?0:exp(-k*t)*sin(t*w)
  const mod=(x,n)=>(x%n+n)%n
  const metal=['#5c240b','#cf8a36','#ffefb0','#de983b','#81420e','#ffc35d','#fff6c5','#a35b1d','#5a2507']
  let seed=1719
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const motes=Array.from({length:198},()=>Array.from({length:8},rand))
  const portrait=[247,90,354,472],mask=[856,80,576,720]
  let q,art,g,look,which,handle=0
  function gradient(gr,colors){
    colors.forEach((c,i)=>gr.addColorStop(i/(colors.length-1),c))
    return gr
  }
  const lin=(x,y,x1,y1,...colors)=>gradient(g.createLinearGradient(x,y,x1,y1),colors)
  const rad=(x,y,r,...colors)=>gradient(g.createRadialGradient(x,y,0,x,y,r),colors)
  function finish(p,fill,stroke,width=1){
    if(fill){g.fillStyle=fill;g.fill(p)}
    if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke(p)}
  }
  const path=(d,c,s,w)=>finish(new Path2D(d),c,s,w)
  function oval(x,y,rx,ry,c,s,w){
    const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,TAU);finish(p,c,s,w)
  }
  const dot=(x,y,r,c,s,w)=>oval(x,y,r,r,c,s,w)
  function star(x,y,r,points=4,inner=.21,fill='#ffe8a4',edge){
    const p=new Path2D()
    for(let i=0;i<points*2;i++){
      const a=PI*i/points,m=i%2?r*inner:r
      p.lineTo(x+sin(a)*m,y-cos(a)*m)
    }
    p.closePath();finish(p,fill,edge,1.2)
  }
  function tile(w,h,paint,d=1){
    const old=g,c=document.createElement('canvas')
    c.width=Math.round(w*d);c.height=Math.round(h*d)
    g=c.getContext('2d');g.scale(d,d);g.lineCap='round';g.lineJoin='round'
    paint(w,h);g=old
    return {c,w,h}
  }
  function place(a,x,y,w=a.w,h=a.h,alpha=1){
    if(alpha<.002||w<=0||h<=0)return
    const save=g.globalAlpha
    g.globalAlpha*=clamp(alpha)
    g.drawImage(a.c,x-w/2,y-h/2,w,h)
    g.globalAlpha=save
  }
  function pointLight(rgb){
    return tile(120,120,()=>{
      const gr=g.createRadialGradient(60,60,0,60,60,60)
      for(const [t,a] of [[0,1],[.08,.88],[.19,.49],[.44,.144],[.79,.02],[1,0]]){
        gr.addColorStop(t,'rgba('+rgb+','+a+')')
      }
      dot(60,60,60,gr)
    })
  }
  function glint(x,y,width,a,tilt=.17){
    if(a<.015)return
    g.save();g.globalAlpha*=clamp(a);g.translate(x,y);g.rotate(tilt)
    place(art.lamp,0,0,width*2.1,width*2.1,.74)
    place(art.pearl,0,0,width*3.2,width*.14,.96)
    place(art.pearl,0,0,width*.13,width*1.7)
    star(0,0,width*.58,4,.108,'#fffff0')
    g.restore()
  }
  function jewel(x,y,r){
    dot(x,y,r,lin(x-r,y-r,x+r,y+r,...metal),'#6b350f',.85)
    dot(x,y,r*.73,rad(x-r*.31,y-r*.33,r,'#fff4cc',look.gem,look.ink,look.gem),'#fff1be',.95)
    dot(x-r*.27,y-r*.33,r*.16,'#fffce9')
  }

  /* Bake a velvet nap and seven irregular pleats. The gather line tightens
     the fabric and the bottom hem fans out. Runtime strips move the folds
     with a delay from the rail down to the floor. */
  const fabricW=648,fabricH=566
  let nap,firstSet
  function weave(){
    if(nap)return
    const w=fabricW,h=fabricH
    nap=new Uint8ClampedArray(w*h*2)
    const n=4096,shade=new Float32Array(n)
    for(let i=0;i<n;i++){
      const u=i/n,p=TAU*(7.3*u+.097*sin(27*u)+.134*cos(10*u)+.24)
      const v=.5+.5*cos(p)
      shade[i]=.063+.70*v**1.47+.295*(.5+.5*cos(p-.89))**8+.063*(.5+.5*cos(3*p+.4))**5
    }
    const xs=Array.from({length:w},(_,i)=>{
      const u=i/w
      return [(.884*u+.039)*n,u*(1-u)*3.6*n,.71+.34*u,Math.max(0,u-.91)*319+exp(-(((1-u)*71)**2))*47,
        16.38*sin(18*u),16.38*cos(18*u),14.75*sin(11*u),14.75*cos(11*u)]
    })
    let noise=47
    for(let j=0;j<h;j++){
      const y=j/h,pu=y-.644,a=Math.abs(pu),warp=.036*pu+sin(5*y+.53)*.016
      const light=.84+.21*cos(y*6.44-.2)-.22*exp(-260*a*a)+.17*exp(-38*(y-.29)**2)
      const edge=.22*(1-y)+.08+exp(-100*(y-.82)**2)*.2
      const s1=sin(17*a),c1=cos(17*a),s2=sin(24*a),c2=cos(24*a),pull=.2+exp(-a*3.4)
      for(let i=0;i<w;i++){
        const row=xs[i],creases=(row[4]*c1+row[5]*s1+row[6]*c2-row[7]*s2)*pull
        const k=(row[0]+warp*row[1]+creases)&4095
        noise=(Math.imul(1664525,noise)+1013904223)>>>0
        const grain=((noise>>>16)/65536-.5)*.07
        const l=shade[k]*light*row[2]+grain,p=(j*w+i)*2
        nap[p]=l*197
        nap[p+1]=Math.max(0,l-.61)**2*169+edge*Math.max(0,l-.28)*48+row[3]
      }
    }
  }
  function velvet(w,h){
    weave()
    const img=g.createImageData(w,h),d=img.data,pile=look.pile,plaid=which===4
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=(j*w+i)*2,L=nap[k]/197,gloss=nap[k+1],p=k*2
      const tartan=plaid&&(i%136<2||i%136===6||j%125<2||j%125===7)?L*41:0
      d[p]=5+L*pile[0]+gloss+tartan
      d[p+1]=1+L*pile[1]+gloss*.76+tartan*.65
      d[p+2]=6+L*pile[2]+gloss*.74
      d[p+3]=255
    }
    g.putImageData(img,0,0)
  }
  // The first curtain is ready before its opening line. Other palettes reuse
  // the nap map. Versions with no mask scenes do not allocate these textures.
  if(window.requestIdleCallback)window.requestIdleCallback(()=>{
    if(!q&&!nap&&document.querySelector('section.mask')){
      which=1;look=looks[0];firstSet=bake()
    }
  })
  function swag(w){
    const segments=[-41,198,424,646,822,1026,1250,1445,1641]
    const [r,gc,b]=look.pile
    const tone=k=>'rgb('+[r*k+6,gc*k+1,b*k+5].join(',')+')'
    g.fillStyle=look.ink;g.fillRect(0,0,w,27)
    for(let i=0;i<segments.length-1;i++){
      const a=segments[i]-17,z=segments[i+1]+17,d=z-a,m=(a+z)/2,depth=96+(i%3)*9
      const contour=new Path2D('M'+a+' -22 Q'+m+' '+(depth+32)+' '+z+' -22')
      finish(contour,null,'#1102019c',11)
      finish(contour,tone(.34),'#8b4413',5.5)
      finish(contour,null,lin(a,0,z,0,...metal),3)
      for(let j=0;j<=4;j++){
        const y=depth-35*j
        const p=new Path2D('M'+(a+2)+' -8 Q'+(m-7)+' '+y+' '+(z-2)+' -8')
        finish(p,lin(a,0,z,0,tone(.25),tone(.56),tone(.99-j*.054),tone(.78),tone(.47),tone(.12)),tone(.18),3.4)
        finish(p,null,lin(a,0,z,0,'#00000000','#ffcead26','#f7d4b142','#00000000'),1.3)
      }
      for(let j=1;j<31;j++){
        const u=j/31,x=a+d*u,y=-22+2*u*(1-u)*(depth+54)
        const l=3+2*cos(j*PI)
        oval(x,y+2+l*.5,1.3,l,'#d2984e')
        dot(x,y+1,1.1,'#ffeca0')
      }
    }
    for(const x of segments.slice(1,-1)){
      jewel(x,8,11)
      path('M'+x+' 19 v14',null,'#b48035',1.4)
      star(x,41,11,4,.33,lin(x-6,31,x+7,54,...metal),'#ffdc8a')
    }
  }
  function tassel(){
    g.translate(42,8)
    const gilt=lin(-26,0,26,0,...metal)
    path('M0 -3 Q9 9 1 18',null,'#6c2905',6)
    path('M0 -3 Q9 9 1 18',null,'#f8d176',3)
    path('M-9 39 Q-20 60 -21 92 Q0 102 21 92 Q22 63 9 39Z',gilt,'#854012',1.5)
    for(let i=-10;i<=10;i++){
      const x=i*1.94
      path('M'+(i*.67)+' 39 Q'+(x*1.1)+' 62 '+x+' '+(94+3*sin(i*2.17)),null,i%2?'#5a2808aa':'#fce693b8',1)
    }
    oval(0,31,14,17,gilt,'#7c3405',1.28)
    jewel(0,29,10.5)
    oval(0,42,14,4,lin(-14,0,14,0,...metal),'#4f230a',1)
    oval(0,17,7,3,'#d09a52','#ffe193',1)
  }
  function lamp(){
    g.translate(33,18)
    const brass=lin(-28,0,28,0,...metal)
    oval(0,16,30,3,'#160604')
    path('M-22 13 Q-23 -12 0 -15 Q23 -12 22 13 Z',brass,'#5a290c',1.5)
    oval(0,2,18,14,'#382112','#fdce6e',1.3)
    oval(0,3,14,10,rad(-3,1,20,'#fffbdc','#ffcb71','#d35713','#a52d07'))
    path('M-28 4 L28 4 L26 15 L-26 15 Z',brass,'#3d1904',1.3)
    path('M-27 7 L27 7 L26 13 L-26 13 Z','#2a0e05')
    for(const s of [-1,1])dot(s*20,10,1.95,'#f3bc61')
  }
  function snowCrystal(){
    g.translate(35,35)
    for(let j=0;j<6;j++){
      g.rotate(TAU/6)
      path('M0 0 V-31 M0 -23 L-5 -27 M0 -23 L5 -27 M0 -15 L-8 -21 M0 -15 L8 -21',null,'#fff6db',2.55)
    }
    dot(0,0,5,'#fff9e9')
  }
  function masquerade(){
    g.translate(160,77)
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      const gilt=lin(0,-39,99,31,...metal)
      const brocade=lin(0,-39,65,45,'#f6d58a',look.gem,look.ink,'#0e050e',look.gem)
      const outline='M-1 -19 C39 -56 67 -20 126 -42 C106 -26 118 26 74 34 C42 42 30 22 0 51 Z'
      path(outline,gilt,'#efb961',2.2)
      path('M1 -12 C46 -45 66 -17 117 -35 C101 -16 108 24 72 29 C41 35 27 17 1 42Z',brocade,'#402407',1.3)
      path('M7 7 C29 -8 49 -15 87 -10 C63 21 42 28 7 7 Z',gilt,'#ffe5a2',1.25)
      path('M14 7 Q40 -10 78 -6 Q47 27 14 7 Z','#0e0408','#45230e',1.6)
      path('M7 -4 C43 -36 81 6 102 -21 C90 -28 79 -19 87 -14 M16 20 Q83 53 97 -9 M0 -13 C26 -37 53 -11 37 -9',null,gilt,2.2)
      for(let i=0;i<10;i++){
        const x=23+i*8.8,y=-19-5*cos(i*.63)
        dot(x,y,1.64,i%2?'#ffdfa0':look.accent)
      }
      jewel(92,2,6)
      path('M0 42 Q14 20 9 -10 L-1 -26',gilt)
      g.restore()
    }
    jewel(0,-14,12)
    star(0,-39,which===2?20:22,which===1?5:which===2?6:4,.43,lin(-11,-55,14,-29,...metal),'#ffe7a4')
    if(which===3){
      g.save();g.translate(0,52)
      path('M0 0 V21 H10 V17 H0 M8 20 V25',null,'#ffde8f',3)
      g.restore()
    }
  }
  function beamTexture(w,h){
    const p=g.createImageData(w,h),d=p.data
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const v=j/h,u=(i/w-.5)*2/(.05+.95*v)
      if(Math.abs(u)>1)continue
      const opacity=ease(.97,.39,Math.abs(u))*(.79+.086*sin(u*12)+.043*cos(u*27)+.055*sin(66*u))
      const n=(j*w+i)*4
      d[n]=255;d[n+1]=219;d[n+2]=167
      d[n+3]=255*opacity*(1-v)**1.18*ease(1,.84,v)
    }
    g.putImageData(p,0,0)
  }
  function timerFace(){
    g.translate(65,65)
    const gold=lin(-51,-51,50,54,...metal)
    dot(0,1,51,gold,'#fff2aa',1.2)
    dot(0,0,47,lin(39,-37,-27,44,...metal),'#4c2008',1.1)
    dot(0,0,44,rad(-28,-32,77,look.gem,look.ink,'#1e090b'),'#ffd890',1.2)
    dot(0,0,34,null,'#ffc97851',1)
    for(let i=0;i<21;i++){
      const a=TAU*i/21
      dot(39*sin(a),-39*cos(a),2.3,'#472a13','#c6985c',.72)
    }
  }
  function corner(){
    /* A gilt leaf, repeated and mirrored at the four frame mitres. */
    g.translate(19,19)
    const gilt=lin(-10,-10,52,22,...metal)
    path('M-10 63 Q-20 -19 -11 -11 Q-15 -20 63 -10 L47 -7 Q-10 -4 -7 47 Z',gilt,'#63330a',1.6)
    path('M-9 49 Q-9 -9 49 -9',null,'#ffebae',1.5)
    path('M-10 35 Q-6 -6 35 -10 M-2 23 Q2 -1 22 -2',null,'#6d2a08',1.85)
    path('M-9 36 Q-3 12 8 6 Q12 2 31 -5 M-14 57 V-10 H59',null,'#ffe99e',1.33)
    for(let j=0;j<4;j++){
      dot(18+j*7,-10,1.7,'#ffe8b0');dot(-10,18+j*7,1.7,'#ffe8b0')
    }
    jewel(-5,-5,10.8)
  }
  function bake(){
    return {
      cloth:tile(fabricW,fabricH,velvet),
      valance:tile(1600,96,swag,1.25),
      tail:tile(84,116,tassel,1.65),
      foot:tile(66,40,lamp,1.5),
      flake:tile(70,70,snowCrystal),
      eye:tile(320,160,masquerade,1.6),
      clock:tile(130,130,timerFace,1.65),
      leaf:tile(90,90,corner,1.6),
      ray:tile(164,295,beamTexture),
      lamp:pointLight('255,168,64'),
      pearl:pointLight('255,244,204'),
      glow:pointLight(look.glow)
    }
  }
  function beam(x,y,dx,dy,w,a){
    if(a<.01)return
    g.save();g.translate(x,y)
    const len=Math.hypot(dx-x,dy-y)
    g.rotate(Math.atan2(x-dx,dy-y))
    place(art.ray,0,len/2,w,len,a)
    place(art.ray,0,len*.48,w*.33,len*.96,a*.43)
    g.restore()
  }
  function clockFace(t,time,tilt,closed){
    const n=Math.max(1,Math.ceil(21-time))
    g.save();g.translate(424,7);g.rotate(tilt);g.translate(0,138)
    path('M0 -138V-48',null,'#ad6e1b',3.5)
    path('M1 -138V-48',null,'#f4d595',1)
    for(let j=0;j<7;j++)dot(0,-53-j*6,2.12,j%2?'#c9883f':'#ffe5b3')
    place(art.clock,0,0)
    if(closed)star(0,0,24,5,.43,lin(-17,-23,15,22,...metal),'#ffde92')
    for(let i=0;i<n;i++){
      const a=TAU*i/21
      dot(39*sin(a),-39*cos(a),2.35,'#fff8bf')
    }
    if(n<=4&&!q.still){
      const power=.7*(1-(time%1))**3
      place(art.lamp,0,0,184,184,power*.45)
      g.globalAlpha=power
      dot(0,0,50+13*(time%1),null,'#ffe68a',1.7)
      g.globalAlpha=1
    }
    glint(49*sin(t*.65),-49*cos(t*.65),21,.67)
    g.restore()
  }
  function picture(box,t,a,flash){
    if(a<=.01)return
    const [x,y,w,h]=box
    g.save();g.globalAlpha=a
    const gold=lin(x,y-5,x+w,y+h,...metal)
    g.strokeStyle=gold;g.lineWidth=6.4
    g.strokeRect(x-9,y-9,w+18,h+18)
    g.strokeStyle='#ffefb395';g.lineWidth=1.26
    g.strokeRect(x-11,y-11,w+22,h+22)
    for(const u of [0,1])for(const v of [0,1]){
      g.save();g.translate(x+u*w,y+v*h);g.scale(u?-1:1,v?-1:1)
      place(art.leaf,26,26)
      g.restore()
    }
    /* Highlights travel on the metal rails, not over the eyes. */
    const s=(.5+.5*sin(t*.83))**5
    glint(x+w*.007-9,y+h*(.23+.68*(.5+.5*cos(t*.46))),55,.18+.75*s)
    glint(x+w*(.5+.44*sin(t*.44)),y-8,39,.52+.38*cos(t*1.55))
    if(flash>0&&flash<1){
      const strength=gate(flash,0,.16,.75,1)
      glint(x+w*flash,y-9,104,strength)
      glint(x+w+8,y+h*flash,77,strength)
      glint(x+w*(1-flash),y+h+7,54,strength)
    }
    g.restore()
  }
  function curtainWidth(v,time,t,answer,side){
    const full=side===0?820:811
    const drift=q.still?0:sin(t*(1.08+side*.04)+6.3*v)*3.2+2*cos(11*v+.8*t)
    const resting=61+85*(1-v)**2+62*ease(.74,1,v)+14*v**5+drift
    const pull=q.still?1:ease(.18,1.26,time-.31*v-.09*side)
    const recoil=q.still?0:spring(time-1.21-.31*v-.09*side,4.3,10)
    let w=resting+(full-resting)*(1-pull)-recoil*(5+21*v)
    if(side===1||q.still)return w
    const sweep=gate(answer,.01+v*.047,.27+v*.07,.386+v*.15,1.02+v*.163)
    const rebound=spring(answer-1.016-v*.173,5.3,11)
    if(side===2)return Math.max(0,429*sweep+Math.abs(rebound)*(18+20*v))
    return w+(431-w)*sweep-rebound*(14+18*v)
  }
  function rope(points,width){
    const thread=new Path2D()
    points.forEach(([x,y],i)=>i?thread.lineTo(x,y):thread.moveTo(x,y))
    const lo=points[0],hi=points.at(-1)
    finish(thread,null,'#2a0801',width+3)
    finish(thread,null,lin(...lo,...hi,...metal),width)
    g.setLineDash([1.2,3.2])
    finish(thread,null,'#ffdd859e',width-1.5)
    g.setLineDash([])
  }
  function drape(side,time,t,answer){
    const auxiliary=side===2,railtop=0,bottom=854
    if(auxiliary&&(q.still||answer<0||answer>1.14))return
    const width=v=>curtainWidth(v,time,t,answer,side)
    const samples=[]
    for(let j=0;j<=72;j++)samples.push([width(j/72),bottom*j/72])
    if(auxiliary&&Math.max(...samples.map(a=>a[0]))<2.5)return
    g.save()
    if(auxiliary)g.globalAlpha*=gate(answer,.012,.098,.97,1.14)
    if(side){g.translate(side===1?1600:838,0);g.scale(-1,1)}
    const shape=new Path2D()
    shape.moveTo(-3,railtop)
    for(const [x,y] of samples)shape.lineTo(x,y)
    shape.lineTo(-3,bottom);shape.closePath()
    for(const [w,color] of [[28,'#13010110'],[14,'#0f010326'],[7,'#15020270']])finish(shape,null,color,w)
    g.save();g.clip(shape)
    const cloth=art.cloth.c
    /* A deeper pleat on the outside is independently pulled by the cord.
       Horizontal slices preserve the continuous velvet grain across folds. */
    for(let i=0;i<2;i++){
      for(let j=0;j<samples.length-1;j++){
        const [x,y]=samples[j],[x2,y2]=samples[j+1]
        const dy=y2-y
        const stretch=i?.77+.026*sin(.06*j+t*.4):1
        const a=Math.max(x,x2)*stretch
        const motion=Math.abs(x-x2)
        const strips=motion>4?5:motion>1.1?3:1
        const srcW=cloth.width*Math.min(1,.53+.47*a/620)
        for(let k=0;k<strips;k++){
          const u=k/strips,Y=y+dy*u,H=dy/strips
          const W=(x+(x2-x)*u)*stretch+Math.abs(x2-x)/strips+1
          if(W<1)continue
          g.drawImage(cloth,cloth.width-srcW,Y/bottom*cloth.height,srcW,H/bottom*cloth.height,
            -1,Y,W+1,H+.92)
        }
      }
      if(i===0)finish(shape,lin(0,0,0,bottom,'#0d030223','#10010347','#0b02024c','#10070817'))
    }
    const wm=width(.64)
    finish(shape,lin(0,0,Math.max(wm,15)*.41,0,'#1001028a','#13020200'))
    finish(shape,lin(0,0,0,854,'#1b030189','#16010300','#21000409','#12020300','#0d020345'))
    g.restore()
    rope(samples,5.6)
    if(width(.5)>60)rope(samples.map(([x,y])=>[x-10,y]),2.15)
    const foot=width(1)
    if(foot>10){
      g.save();g.translate(0,bottom);g.scale(foot/154,1)
      path('M-1 1 L-1 -62 Q12 -13 41 -16 C79 -22 73 10 97 -9 Q145 -33 153 -8 L186 3 C149 18 61 13 -1 1Z',
        lin(0,-55,0,9,look.ink,look.gem,look.ink,'#110304'))
      path('M-1 -13 Q19 1 45 -2 Q86 -7 99 1 C122 12 136 -15 157 -5 L186 3',
        null,lin(0,0,180,0,...metal),2.7)
      g.restore()
    }
    if(!auxiliary){
      const gather=(q.still?1:ease(.62,1.16,time))*(1-gate(answer,0,.105,.82,1.13))
      if(gather>.01){
        g.save();g.globalAlpha*=gather
        const w=width(.645),st=551,tip=w-3
        const loose=q.still?0:spring(time-1.05,2.42,7.16)*.64+spring(answer-.99,2.62,8.72)*.87
        const tilt=q.still?0:loose+.055*sin(t*1.54+side*.7)
        const anchor=st+4+cos(t*.85+side)*1.4
        for(let i=0;i<2;i++){
          const cord=[]
          for(let j=0;j<29;j++){
            const u=j/28
            cord.push([-2+u*tip,anchor-(1-u)*(32-24*i)+sin(u*PI)*10])
          }
          rope(cord,6.5)
        }
        g.translate(tip,anchor)
        jewel(0,0,13.8)
        g.rotate(tilt-.13)
        place(art.tail,1,58,72,99)
        glint(-3,0,31,(.5+.5*cos(t*2.4+side))**5)
        g.restore()
      }
    }
    g.restore()
  }
  function dust(t,strength){
    for(const [a,b,c,d,e,f,h,l] of motes){
      const y=mod(b*932+t*(13+23*c),932)-17
      const x=1600*a+sin(e*8+t*(.22+d*.43))*41
      if(x>837&&x<1451&&y>56&&y<821)continue
      const motion=.62+.38*sin(t*(1.55+c)+b*TAU)
      const clear=.13+.87*Math.max(ease(231,363,Math.abs(x-424)),ease(182,352,Math.abs(y-404)))
      const opacity=clear*strength*motion
      if(opacity<.045)continue
      if(h>.89){
        const r=7+32*l
        place(art.pearl,x,y,r,r,opacity*.21)
        if(h>.958){
          g.save();g.translate(x,y);g.rotate(t*.45+f*8)
          place(art.flake,0,0,r*.87,r*.87,.8*opacity)
          g.restore()
        }
      }
      g.globalAlpha=opacity
      dot(x,y,.56+2*f*f,'#fff3dc')
      g.globalAlpha=1
    }
  }
  function theatre(t,glow,hint){
    g.save()
    g.fillStyle=lin(0,0,0,900,'#1504044d','#100504d7','#0e0005d9','#1e070939')
    g.fillRect(0,0,1600,900)
    const color=rad(380,396,655,look.back+'8c',look.back+'52',look.back+'0a')
    g.fillStyle=color;g.fillRect(0,0,1600,900)
    g.globalCompositeOperation='lighter'
    for(const s of [-1,1]){
      const swing=.5+.5*sin(t*.76+1.7*s)
      const x=425+319*s
      beam(x,12,430+s*(215+118*swing),828,382,.17+.27*glow+.05*hint)
      beam(x,16,430+s*(8-315*swing),768,389,.12+.22*glow)
      beam(424+s*254,870,424+s*(168+184*swing),-119,283,.09+.39*glow)
      place(art.lamp,x,69,402,240,.34+.14*glow)
      place(art.glow,420+s*265,452,643,831,.095+.22*glow)
    }
    place(art.glow,1144,430,1195,1331,.29+.31*hint)
    place(art.lamp,429,748,724,148,.075+.11*glow)
    if(!q.still)dust(t,.61+.26*glow)
    g.restore()
  }
  function footlights(t,power){
    g.save()
    g.fillStyle=lin(0,873,0,900,'#0f0601','#4e2514','#1a0805','#070201')
    g.fillRect(0,873,1600,32)
    g.fillStyle=lin(0,871,0,876,...metal)
    g.fillRect(0,871,1600,5)
    for(let i=0;i<19;i++){
      const x=(i+.5)*1600/19,y=872
      const k=clamp(.4+.23*sin(t*2.24-i*.82)+power*.61)
      place(art.foot,x,y+1)
      g.globalCompositeOperation='lighter'
      place(art.lamp,x,y-8,140,102,.67*k)
      place(art.pearl,x,y-4,48,16,.69+.3*k)
      place(art.lamp,x,y-9,37,102,k*.32)
      place(art.lamp,x,y+20,55,11,k*.4)
      g.globalCompositeOperation='source-over'
    }
    g.restore()
  }
  function playbill(t,time,hint){
    const show=q.still?(hint<0?1:0):ease(1.06,1.74,time)*(1-ease(0,.39,hint))
    if(show<.004)return
    g.save();g.translate(424,627+sin(1.2*t)*4+(1-show)*26)
    g.globalAlpha=show
    const s=.68+.23*show
    g.scale(s,s)
    for(const sign of [-1,1]){
      g.save();g.scale(sign,1)
      path('M125 0 Q167 6 223 -6 Q180 8 125 2Z',lin(131,0,223,0,'#f5c163','#fbc46c00'))
      star(154,0,7,4,.26,'#ffe6b0')
      g.restore()
    }
    g.rotate(.043*sin(t*.97))
    place(art.glow,0,6,432,178,.2)
    place(art.eye,0,0)
    glint(-92,3,40,(.5+.5*sin(t*2.3))**5)
    glint(0,-33,53,(.5+.5*cos(t*2))**3)
    g.restore()
  }
  function flourish(time){
    if(time<.31||time>4.6||q.still)return
    const t=time-.31,bloom=gate(t,0,.33,.48,1.79)
    g.save();g.globalCompositeOperation='lighter'
    place(art.glow,424,327,964,928,.75*bloom)
    place(art.pearl,424,347,921,19,.87*gate(t,.05,.22,.28,.79))
    for(let i=0;i<130;i++){
      const [a,b,c,d,e,f,h,k]=motes[i]
      const dt=t-a*.46
      if(dt<=0)continue
      const depth=.62+.41*c,life=1.64+1.71*f
      const power=gate(dt,0,.16,life*.64,life)
      if(power<.026)continue
      const side=i%2?1:-1
      const distance=1-exp(-dt*(1.6+d*.84))
      const x=424+side*(126+(63+188*b)*distance)+cos(h*16+dt*3)*13
      const y=322+(e-.34)*441-(150+277*d)*distance+62*dt*dt
      const a0=power*(.58+.42*cos(a*20+dt*7)**2)*depth
      g.save();g.translate(x,y);g.rotate(k*11+dt*(h*6-3))
      const dir=sin(dt*(3+2*a)+h*PI)
      g.scale(.18+.82*Math.abs(dir),1)
      g.globalAlpha=a0
      if(i%4===0){
        const size=16+18*b
        if(which===2)place(art.flake,0,0,size,size)
        else if(which===3)path('M0 -10 C-8 -10 -14 -6 -18 -7 Q-6 9 0 6 Q6 -1 14 -3 Q1 -2 0 -10Z',look.gem,'#ffae74',.9)
        else star(0,0,size*.47,which===1?5:4,which===1?.46:.42,i%3?look.accent:'#ffe0a2')
      }else{
        dot(0,0,1.1+2.2*h,i%2?'#ffe49d':'#fffbe5')
      }
      g.restore()
      place(i%3?art.lamp:art.glow,x,y,17+23*h,17+23*h,a0*.84)
    }
    g.restore()
  }
  function draw(time,phase){
    const t=q.still?0:time
    const hint=phase>=1?(q.still?6:time-q.hintAt):-1
    const answer=phase>=2?(q.still?6:time-q.answerAt):-1
    const flash=gate(answer,.27,.71,1.05,3.87)
    const invite=gate(hint,0,.43,1.1,2.36)
    const reveal=ease(.315,.355,answer)
    const name=ease(.49,1.05,answer)
    const zoom=1+(q.zoom-1)*(1-clamp(hint/1.47))**3.9
    const wash=hint>=0?ease(.53,2.26,hint):q.still?0:ease(1.31,3.28,time)
    const gloss=ease(1.17,2.9,answer)
    const swing=q.still?0:.37*spring(time-.68,2.03,7.7)+.125*spring(hint,2.25,7.7)
    const drop=q.still?1:ease(.53,1.26,time)
    const css=(k,v)=>{
      if(q.css[k]===v)return
      q.css[k]=v
      q.el.style.setProperty('--zt-'+k,v)
    }
    css('zoom',zoom.toFixed(5))
    css('wash',(154-277*wash).toFixed(2)+'%')
    css('gloss',(154-277*gloss).toFixed(2)+'%')
    css('flicker',ease(.18,.63,hint).toFixed(3))
    css('ask',(drop*(1-ease(.225,.315,answer))).toFixed(3))
    css('enter',((1-drop)*1.65).toFixed(3)+'cqw')
    css('clock-x',(-8.625*sin(swing)).toFixed(3)+'cqw')
    css('clock-y',(8.625*(cos(swing)-1)).toFixed(3)+'cqw')
    css('portrait',reveal.toFixed(3))
    css('word',name.toFixed(3));css('up',((1-name)*1.64).toFixed(3))
    const begin=(canvas)=>{
      g=canvas.ctx;g.setTransform(q.scale,0,0,q.scale,0,0)
      g.clearRect(0,0,1600,900);g.globalAlpha=1;g.globalCompositeOperation='source-over'
    }
    begin(q.behind)
    theatre(t,flash,invite)
    flourish(answer)
    if(answer<.3)clockFace(t,Math.min(21,time),swing,answer>=0)
    if(answer<0)playbill(t,time,hint)
    begin(q.front)
    picture(mask,t,1,answer>0?ease(.48,2,answer):wash)
    picture(portrait,t+3.2,reveal,gloss)
    drape(0,time,t,answer)
    drape(1,time,t,answer)
    drape(2,time,t,answer)
    place(art.valance,800,48)
    footlights(t,flash+.58*invite)
  }
  function tick(){
    if(!q)return
    const time=q.time(),p=q.phase()
    if(p!==q.p){
      const step=n=>q.s.steps?.[n]??[10,21][n]
      const anchor=n=>q.last<step(n)&&time>=step(n)?step(n):time
      if(p>0&&q.p<1)q.hintAt=anchor(0)
      if(p>1&&q.p<2)q.answerAt=anchor(1)
    }
    if(p!==q.p||time<q.last||time-q.last>=1/(q.still?8:60)){
      draw(time,p);q.last=time;q.p=p
    }
    handle=q.clock.frame(tick)
  }
  function stop(){
    if(!q)return
    q.clock.stop(handle)
    const prev=q
    q=g=art=null
    const clear=()=>{
      prev.behind.el.remove();prev.front.el.remove()
      if(prev.el===q?.el)return
      prev.el.classList.remove('zt-playhouse')
      for(const k of Object.keys(prev.css))prev.el.style.removeProperty('--zt-'+k)
    }
    // During crossfades keep the last painted frame until the outgoing section
    // is transparent. A restart on the same section replaces both planes.
    queueMicrotask(()=>{
      if(prev.el===q?.el||prev.el.classList.contains('on'))clear()
      else prev.clock.delay(clear,480)
    })
  }
  function start(el,s,getSeconds,getPhase){
    stop()
    if(!el||s?.type!=='mask')return
    const clock=typeof TVClock!=='undefined'?TVClock:{
      frame:fn=>requestAnimationFrame(fn),stop:id=>cancelAnimationFrame(id),delay:(fn,n)=>setTimeout(fn,n)
    }
    const scale=Math.min(1.25,Math.max(.68,Math.ceil((el.clientWidth||1280)*(window.devicePixelRatio||1)/16)/100))
    const plane=cls=>{
      const c=document.createElement('canvas')
      c.className='zt-'+cls;c.width=1600*scale;c.height=900*scale
      c.setAttribute('aria-hidden','true')
      const ctx=c.getContext('2d')
      if(ctx){ctx.lineCap='round';ctx.lineJoin='round'}
      return {el:c,ctx}
    }
    const behind=plane('set'),front=plane('silk')
    if(!behind.ctx||!front.ctx)return
    which=Math.min(4,Math.max(1,s.k||1));look=looks[which-1]
    q={el,s,time:getSeconds,phase:getPhase,clock,still:matchMedia('(prefers-reduced-motion:reduce)').matches,
      behind,front,scale,css:{},zoom:parseFloat(el.style.getPropertyValue('--scale'))||1,p:-1,last:-1}
    art=which===1&&firstSet?firstSet:bake()
    firstSet=null
    el.classList.add('zt-playhouse')
    el.append(behind.el,front.el)
    tick()
  }
  return Object.freeze({start,stop})
})()
