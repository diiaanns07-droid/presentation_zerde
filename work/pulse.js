/* All animation, including the conductor's ball, is evaluated at the show's time.
   One bit per gesture. 3 means the two teams play their different parts together. */
window.ZPulse=(()=>{
  'use strict'
  const rounds=[
    {start:0,    demo:6,     beat:.8,  pattern:[1,2,1,2],         repeats:2},
    {start:18,   demo:19.5,  beat:2/3, pattern:[1,1,2,1,2,2],     repeats:2},
    {start:33.5, demo:36.25, beat:.45, pattern:[1,1,2,2,1,2,1,3], repeats:3}
  ]
  const sounds=[
    {at:1.38,which:1},{at:2.84,which:2},
    {at:33.77,which:1},{at:35.04,which:2}
  ]
  for(const r of rounds){
    r.duration=r.pattern.length*r.beat
    r.count=r.demo+r.duration
    r.play=r.count+3*r.beat
    for(let i=0;i<3;i++)sounds.push({at:r.count+i*r.beat,which:4})
    for(let n=0;n<=r.repeats;n++)
      r.pattern.forEach((which,i)=>sounds.push({at:(n?r.play+(n-1)*r.duration:r.demo)+i*r.beat,which,response:!!n}))
  }
  sounds.sort((a,b)=>a.at-b.at)
  const TAU=2*Math.PI, sin=Math.sin, cos=Math.cos, clamp=t=>Math.max(0,Math.min(1,t))
  const smooth=x=>clamp(x)**2*(3-2*clamp(x)), out=x=>1-(1-clamp(x))**3
  const kick=(x,k=7)=>x<0?0:Math.exp(-x*k)
  const gold=['#4e1c06','#b77127','#fff0a9','#ffce61','#945018','#74320e','#eda544','#fffbc8','#bd7626','#633008']
  const side=[
    {x:346,dark:'#4f090d',mid:'#a61b19',hot:'#ff6838',light:'#ffc688',tag:'ХЛОП',team:'Мандарины'},
    {x:1254,dark:'#00322c',mid:'#05715c',hot:'#29d7a0',light:'#9bffe2',tag:'СТОЛ',team:'Оливье'}
  ]
  let g,frame=0,scene,quiet=false,scale=1,lastTime=-1,art,root
  const active=new Set()
  let randomSeed=113
  function rand(){randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296}
  const dust=Array.from({length:152},()=>[rand(),rand(),rand(),rand(),rand(),rand()])
  const confetti=Array.from({length:195},()=>[rand(),rand(),rand(),rand(),rand(),rand()])

  function shade(gradient,colors){
    colors.forEach((v,i)=>gradient.addColorStop(i/(colors.length-1),v))
    return gradient
  }
  const lin=(x,y,u,v,...colors)=>shade(g.createLinearGradient(x,y,u,v),colors)
  const rad=(x,y,r,...colors)=>shade(g.createRadialGradient(x,y,0,x,y,r),colors)
  function paint(fill,line,w,path){
    if(fill){g.fillStyle=fill;path?g.fill(path):g.fill()}
    if(line){g.lineWidth=w;g.strokeStyle=line;path?g.stroke(path):g.stroke()}
  }
  function oval(x,y,r,h,fill,line,w=1){
    g.beginPath();g.ellipse(x,y,r,h,0,0,TAU);paint(fill,line,w)
  }
  const disc=(x,y,r,f,s,w)=>oval(x,y,r,r,f,s,w)
  function path(d,f,s,w=1){paint(f,s,w,new Path2D(d))}
  function poly(p,f,s,w=1){
    g.beginPath();g.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1])
    g.closePath();paint(f,s,w)
  }
  function point(x,y,rad,n=4,inner=.22){
    const p=[]
    for(let i=0;i<n*2;i++){
      const a=i*Math.PI/n,r=rad*(i%2?inner:1)
      p.push(x+r*sin(a),y-r*cos(a))
    }
    return p
  }
  function star(x,y,r){
    const pts=point(x,y,r,5,.46)
    poly(pts,'#d48534','#ffdf8f',2)
    ;['#fffad1','#ffc34d','#fff7c1','#b56d1d','#ffe080','#8b4e17','#ffe28c','#c08126','#ffe9a4','#d6902c'].forEach((c,i)=>{
      const j=(i+1)%10
      poly([x,y,pts[i*2],pts[i*2+1],pts[j*2],pts[j*2+1]],c)
    })
  }
  /* Bake the brass, gloves, velvet, and wood once. The frame loop moves the
     pieces around their own pivots, so it can also run without WebGL. */
  function make(w,h,fn,density=1.5){
    const old=g,c=document.createElement('canvas')
    c.width=Math.round(w*density);c.height=Math.round(h*density)
    g=c.getContext('2d');g.scale(c.width/w,c.height/h);g.translate(w/2,h/2)
    g.lineJoin='round';g.lineCap='round';fn();g=old
    return {c,w,h}
  }
  function put(s,x=0,y=0,z=1,alpha=1){
    if(alpha<=0)return
    const a=g.globalAlpha
    if(alpha<1)g.globalAlpha*=alpha
    g.drawImage(s.c,x-s.w*z/2,y-s.h*z/2,s.w*z,s.h*z)
    g.globalAlpha=a
  }
  function dial(s){
    const bevel=lin(-117,-180,131,218,...gold),edge=lin(-190,195,190,-195,...gold)
    disc(0,6,201,'#180901','#360d02',4)
    disc(0,2,201,bevel,'#ffd083',1)
    disc(0,0,195,edge,'#552509',1.4)
    disc(0,0,190,lin(0,-189,0,185,'#9d4c0c','#42200c','#301003','#a34b0a'),'#3c1005',2)
    disc(0,0,166,edge,'#ffce69',1.4)
    disc(0,0,160,bevel,'#441508',2)
    disc(0,0,154,rad(4,-16,172,s.hot,s.mid,s.dark,'#130708'),'#fdda83',1.4)
    g.save()
    for(let i=0;i<28;i++){
      g.rotate(TAU/28)
      poly([0,0,-7,-152,6,-152],lin(0,-148,0,0,'#ffcf8740','#ffc0770b','#ffd56f00'))
      poly([-1,-148,1,-148,0,-113],'#ffe2a579')
    }
    g.restore()
    g.save();disc(0,0,151,null);g.clip()
    oval(-67,-143,193,111,lin(0,-159,0,-41,'#fff4db47','#ffedbd08'))
    g.restore()
    for(let i=0;i<40;i++){
      const a=i*TAU/40,x=178*sin(a),y=-178*cos(a)
      disc(x,y,9.4,'#230c04','#e9a643',1)
      disc(x,y,6.8,rad(x-1,y-2,9,'#fff0be','#da9142','#7b3d10'))
      disc(x-2,y-2.8,1.7,'#fff1c9')
    }
  }
  function ribbon(s,teams){
    const trim=lin(0,-42,0,44,...gold)
    for(const n of [-1,1]){
      g.save();g.scale(n,1)
      path('M125 -23 Q177 -21 228 -45 L205 -4 L228 27 Q190 36 134 42 Z',
        lin(130,0,216,0,s.dark,'#240408',s.mid,s.dark),'#fcbd5e',1.8)
      path('M147 44 L175 29 L157 12 Z','#300c04','#ba7130',1.25)
      path('M187 -22 L212 -30 M183 27 L212 21',null,'#ffd87891',1.5)
      g.restore()
    }
    path('M-177 -46 Q0 -24 177 -46 L173 30 Q0 58 -173 30 Z',trim,'#4c1c05',2)
    path('M-172 -40 Q0 -18 172 -40 L168 24 Q0 51 -168 24 Z',
      lin(0,-37,0,37,s.mid,s.dark,s.mid,s.dark),'#803309',1)
    path('M-165 -34 Q0 -13 165 -34 M-161 19 Q0 44 161 19',null,'#f6c06bb0',1.4)
    for(const n of [-1,1])poly(point(n*147,-3,teams?7:11),'#ffe195')
    g.font=teams?'bold 40px Georgia,serif':'900 48px "Segoe UI",Arial,sans-serif'
    g.textAlign='center';g.textBaseline='middle'
    const name=teams?s.team:s.tag
    g.fillStyle='#270500';g.fillText(name,0,5,264)
    g.fillStyle='#fff2cf';g.fillText(name,0,2,264)
  }
  function cuff(){
    const trim=lin(-50,0,50,0,...gold)
    path('M-37 66 L-43 112 Q-3 138 43 112 L38 66 Z',lin(-38,0,40,0,'#0e0c0b','#494038','#100c09','#2d241f','#100903'),'#3b220c',2)
    path('M-41 101 Q0 125 41 101 L42 108 Q0 131 -42 108 Z',trim,'#64360f',.8)
    path('M-45 53 Q0 64 45 53 L43 87 Q-1 104 -43 87 Z',
      lin(-44,0,45,0,'#a28165','#fff9df','#fffef3','#ebdfcb','#a9764a'),'#63361a',1.8)
    path('M-43 82 Q3 98 43 81',null,'#b49468',1.2)
    disc(17,75,8,'#a75819','#fff4be',2)
    disc(17,74,6,rad(15,70,9,'#fffbdc','#f9bb46','#7d3911'))
  }
  function clapGlove(){
    const silk=lin(-52,0,35,0,'#a68a6b','#fff7e3','#fffcf4','#fffcf0','#ccb496')
    path('M-30 67 C-30 48 -54 38 -53 7 L-50 -56 Q-48 -76 -31 -67 L-29 -85 Q-27 -103 -10 -97 C-9 -121 15 -119 15 -100 Q36 -109 35 -82 L33 -17 Q39 29 25 62 Z',
      silk,'#613919',2)
    path('M-52 -7 L-49 -58 Q-46 -74 -32 -65 L-30 -8 Q-39 15 -52 -7Z',
      lin(-50,0,-27,0,'#cdb99a','#fffdf4','#eddabf'))
    path('M-31 -3 L-29 -84 Q-28 -102 -10 -95 L-9 -15 Q-18 3 -31 -3Z',
      lin(-30,0,-6,0,'#d5c1a9','#fffcf1','#fffef9','#f0e2ca'))
    path('M-10 -15 L-9 -99 Q-7 -120 11 -107 L14 -12 Z',
      lin(-11,0,14,0,'#ccae86','#fffae8','#fffef5','#fbf1db'))
    path('M15 -19 L15 -93 Q32 -109 34 -84 L32 -10 Z',
      lin(15,0,36,0,'#c6a983','#fffdf5','#fffdf3','#dfc9ac'))
    path('M-32 -68 L-30 -4 M-10 -96 L-8 -14 M15 -99 L14 -22',null,'#b79871',1.5)
    path('M-47 18 C-35 43 -12 48 4 40 C-21 43 -26 5 3 -28 Q30 -58 35 -20 L33 34 L24 57 Q-6 63 -29 57 Z',
      lin(0,7,0,56,'#a27b5510','#bc95776b','#916b47a1'))
    path('M-9 32 C-21 8 0 1 5 -24 C9 -47 31 -41 32 -23 L33 14 Q33 39 20 55',
      lin(-11,0,33,0,'#bd9c72','#faf3da','#fffef0','#f0dfbf','#cea77f'),'#af8c60',1.45)
    path('M-23 34 Q-38 21 -35 6 M-27 48 Q-16 54 -6 50',null,'#bb9568',1.6)
    cuff()
  }
  function tapGlove(){
    const silk=lin(0,-56,0,45,'#dbc4a1','#fffcec','#fffdf8','#e5cfad','#a98863')
    path('M75 -31 C27 -58 6 -42 -28 -40 L-92 -35 C-112 -33 -116 -18 -105 -12 Q-142 -10 -121 14 C-135 25 -117 38 -98 32 L-79 31 C-89 47 -65 49 -48 44 L3 43 Q36 45 84 23 Z',silk,'#694121',2)
    path('M-101 -14 L-32 -17 Q-20 -18 -4 -22 M-120 12 L-41 8 M-81 32 Q-49 28 -28 23',null,'#b59873',2)
    path('M-116 -2 L-44 -6 M-110 20 L-51 15 M-95 -26 L-45 -31',null,'#fffef6',5)
    path('M-42 -27 Q-5 -38 35 -34 M-13 -16 Q15 -21 35 -19',null,'#b397654f',2.5)
    path('M56 17 Q31 48 -22 48 L-53 44 C-76 43 -77 19 -53 14 C-39 10 -16 16 1 8 C18 -8 38 0 56 17Z','#946c4438')
    path('M52 22 C38 46 7 46 -16 42 L-47 42 C-70 42 -80 22 -48 19 Q-18 20 0 11 C12 2 23 2 36 6',
      lin(0,3,0,44,'#fff9eb','#fffdf5','#f8e8c7','#bfa47f'),'#c59e70',1.6)
    g.save();g.translate(3,-6);g.rotate(-1.46);cuff();g.restore()
  }
  function table(){
    const wood=lin(-154,0,153,0,'#2d0d02','#99532f','#631e0c','#933d14','#561907','#310905')
    path('M-149 -10 L-148 21 C-126 83 126 83 148 21 L149 -10 Z',wood,'#2d1101',2)
    const trim=lin(-146,0,153,0,...gold)
    path('M-148 14 C-126 76 126 76 148 14 L148 22 C126 84 -126 84 -148 22 Z',trim)
    oval(0,-6,151,45,trim,'#491b0a',2)
    oval(0,-10,150,42,lin(0,-52,0,31,'#64200b','#ab5a21','#d38342','#904312'),'#ffdd8c',2.5)
    g.save();g.clip()
    for(let i=-25;i<25;i++)oval(35*i%240,2*i-6,55+i,1.1,i%2?'#36130729':'#ffbb7a38')
    oval(0,-10,128,33,null,'#ffe28599',1.4)
    oval(0,-10,120,30,null,'#ffdb7b99',.8)
    g.restore()
  }
  function artwork(){
    const glow=(...colors)=>make(128,128,()=>disc(0,0,63,rad(0,0,63,...colors)),1)
    const a={
      gold:glow('#fff3c8','#ffc66a96','#fb803d44','#ff621b11','#ff5b1800'),
      shade:glow('#100300c0','#1003008f','#10030040','#10030000'),
      ball:make(52,52,()=>{
        disc(0,0,20,rad(-9,-10,31,'#fffee2','#fff6a3','#ffd04c','#ff9c15','#804407'),'#fff0b4',1.5)
        oval(-8,-9,7,4,'#fffde6')
      }),
      clap:make(155,286,clapGlove,2),tap:make(285,142,tapGlove,2),
      table:make(323,147,table,2),
      lamp:make(66,66,()=>{
        disc(0,0,32,rad(0,0,32,'#fff7ce','#ffc950ab','#ee752037','#fc912f00'))
        disc(0,0,7.8,rad(0,0,8,'#ffffff','#fffee6','#ffeba4'))
      }),
      fan:make(700,700,()=>{
        g.rotate(.63)
        for(let i=0;i<52;i++){
          g.rotate(TAU/52)
          const y=i%4?281:336,x=i%4?4:12
          poly([-x,-140,0,-y,x,-140],lin(0,-151,0,-y,'#ffe4acbd','#ffba58af','#ffc54b00'))
          if(! (i%4))poly(point(0,-y+31,11),'#ffebbe')
        }
      },1),
      spot:make(450,940,()=>{
        poly([-21,-467,21,-467,220,465,-220,465],lin(0,-465,0,465,'#ffdc9f93','#fec96a31','#fed59a10','#fda02900'))
        poly([-4,-467,4,-467,99,465,-99,465],lin(0,-465,0,465,'#ffe1ad4a','#fedd8f0f','#fed59a00'))
      },.65),
      decor:make(490,320,()=>{
        for(const n of [-1,1]){
          g.save();g.scale(n,1)
          const brass=lin(37,0,236,0,...gold)
          poly([45,-130,211,-130,67,-124],brass)
          poly([52,-118,146,-118,68,-115],brass)
          poly([28,143,192,137,60,144],brass)
          poly([17,140,32,132,46,139,32,141],brass)
          g.restore()
        }
        star(0,-127,21)
        poly(point(0,141,13),'#ffda87')
      }),
      trophy:make(390,355,()=>star(0,4,163),2),
      sides:side.map(s=>({
        dial:make(436,436,()=>dial(s)),ribbons:[false,true].map(b=>make(470,110,()=>ribbon(s,b),2)),
        glow:glow(s.hot+'f9',s.hot+'88',s.hot+'46',s.hot+'16',s.hot+'00')
      }))
    }
    return a
  }
  function background(t,state){
    const {beat,which,age,mode,rn}=state
    const strength=mode==='play'?.64+.12*rn:mode==='final'?1:.45
    g.save()
    g.globalCompositeOperation='lighter'
    for(let i=0;i<2;i++){
      const x=i?1584:16,power=which>>i&1?kick(age,9):0
      g.save();g.translate(x,-18)
      const sweep=quiet?0:sin(t*(.92+rn*.17)+i)*.24
      g.rotate((i?1:-1)*(.51+sweep))
      put(art.spot,0,468,1,.51*strength+power*.22)
      g.rotate((i?1:-1)*(.3+.18*cos(t*1.3)))
      put(art.spot,0,468,1,.25*strength+power*.37)
      g.restore()
      put(art.sides[i].glow,side[i].x,436,7.4,.22+power*.47)
      put(art.gold,x,0,2+power,0.38+power*.17)
      g.save()
      g.translate(side[i].x,640);g.scale(1,.14)
      put(art.sides[i].glow,0,0,6,.42+power*.55)
      put(art.gold,0,0,3,.32+power*.68)
      g.restore()
    }
    for(const [a,b,c,d,e] of dust){
      const y=(b*918+(quiet?0:t*17*(1+c)))%918
      const x=a*1600+(quiet?0:15*sin(d*TAU+t*.72))
      const shimmer=.45+.45*sin(e*6+t*c*2)
      if(x>510&&x<1090&&y<590)continue
      if(d>.75)put(art.gold,x,y,.1+.09*e,shimmer*.3)
      disc(x,y,.6+e*1.65,'rgba(255,207,126,'+shimmer*.76+')')
      if(!quiet&&d>.91&&shimmer>.73)poly(point(x,y,40*(shimmer-.73)),'#ffe39a')
    }
    g.restore()
  }
  function impact(x,y,size,age){
    if(age<0||age>.34||quiet)return
    g.save();g.translate(x,y)
    const e=out(age/.34)
    g.scale(size,size)
    g.globalAlpha*=1-smooth(age/.33)
    put(art.gold,0,0,1.53*(1-.69*e))
    for(let i=0;i<10;i++){
      const distance=(i%2?105:133)*e+12
      g.rotate(TAU/10)
      poly([0,-distance+38,-4,-distance+14,0,-distance-8,4,-distance+14],'#fff6b0')
    }
    g.restore()
  }
  function hands(i,press,pre,age,t){
    const f=quiet?0:.032*sin(3*t+i)
    if(i===0){
      for(const sign of [-1,1]){
        g.save()
        const tilt=.025+(.335+f+.105*pre)*(1-press)
        g.translate(-sign*(34+13*(1-press)),-22)
        g.scale(sign,1);g.rotate(-tilt)
        put(art.clap,0,0,1)
        g.restore()
      }
      impact(0,-56,1.03,age)
    }else{
      put(art.table,0,63,1)
      oval(-5,55,111,19,rad(-10,55,108,'#220502ad','#27070079','#18060100'))
      const lift=(1-press)*(69+19*pre+f*120)
      g.save();g.translate(-1,13-lift);g.rotate((.21+pre*.08+f)*(1-press))
      put(art.tap)
      g.restore()
      impact(-43,50,.84,age)
    }
  }
  function badge(i,t,state){
    const {age,beat,which,rn,mode,next}=state
    const s=side[i],pieces=art.sides[i]
    const hit=!!(which>>i&1),since=hit?age:100
    const anticipation=next>>i&1?smooth((age-beat+.26)/.23):0
    const press=Math.max(1-smooth((since-.056)/.24),anticipation*smooth((age-beat+.078)/.078))
    const force=kick(since,7)
    const intro=quiet?1:out((t-i*.11)/.72)
    const z=quiet?1:(1+.052*force+.013*anticipation+.014*sin(t*1.61+i))*(.43+.57*intro)
    const lit=mode==='intro'||mode==='next'||mode==='final'||mode==='count'||which===0||hit
    g.save();g.translate(s.x,423+370*(1-intro)+(quiet?0:sin(2.2*t+i)*3))
    g.scale(z,z)
    g.save()
    g.rotate(quiet?0:(i?1:-1)*(.12*t+.075*force))
    put(art.fan,0,0,.93+force*.2,.14+force*.77)
    g.restore()
    put(art.shade,0,21,4.4,.92)
    put(pieces.dial)
    g.save()
    g.globalCompositeOperation='lighter'
    put(pieces.glow,0,-20,3,.18+force*.61)
    for(let j=0;j<40;j++){
      const a=j*TAU/40,light=.29+.27*sin(a*5+(quiet?0:t*8)*(i?1:-1))
      const x=178*sin(a),y=-178*cos(a)
      put(art.lamp,x,y,1,.07+light*(lit?1:.24)+force*.72)
    }
    if(hit&&!quiet&&since<.38){
      g.globalAlpha=.68*(1-smooth(since/.38))
      disc(0,0,200+33*out(since/.38),null,'#ffca66',2.6)
    }
    g.restore()
    hands(i,press,anticipation,since,t)
    if(!lit)disc(0,0,199,'#16030163')
    put(pieces.ribbons[+(rn===2&&mode!=='final')],0,162,1)
    if(!quiet){
      g.save();g.globalCompositeOperation='lighter'
      for(let j=0;j<3;j++){
        const a=t*(j%2?.39:.58)+j*2.33+i*.94
        const k=(.5+.5*sin(a*5))**5
        if(k>.02){
          const x=195*cos(a),y=195*sin(a)
          g.globalAlpha=k
          put(art.gold,x,y,.84)
          poly(point(x,y,26),'#fff9d9')
        }
      }
      g.restore()
    }
    g.restore()
  }
  function rail(t,state){
    const {r,age,beat,mode,index,loop,from}=state
    const n=r.pattern.length,step=n===4?218:n===6?183:157
    const left=-(n-1)*step*.5,width=n*step*.5
    const on=index>=0,travel=clamp(age/beat),count=mode==='count'
    const goldLine=lin(-width,-4,width,10,...gold)
    const appear=quiet?1:out((t-[4.1,18,33.5][state.rn])/.5)
    g.save()
    g.translate(800,780+135*(1-appear))
    g.scale(1,.16);put(art.gold,0,313,8.7,.27)
    g.scale(1,6.25)
    poly([-width-59,0,-width-29,-7,width+29,-7,width+59,0,width+29,7,-width-29,7],lin(0,-7,0,7,...gold))
    for(const k of [-1,1]){
      poly(point(k*(width+31),0,14),goldLine)
      for(const y of [-8,8])poly([k*width,y,k*(width+8),2*y,k*(width+57),y],goldLine)
    }
    for(let i=0;i<n;i++){
      const id=r.pattern[i],s=side[id-1],current=index===i,spent=on&&i<index
      const x=left+i*step,w=step*(n===4?.78:.91)
      const p=quiet?0:current?kick(age,7):0
      g.save();g.translate(x,-8*p)
      g.scale((current?1.04:1)+p*.038,(current?1.08:1)+p*.065)
      if(current)put(art.gold,0,0,2,.68)
      const edge=lin(0,-46,0,44,...gold)
      const base=s?lin(0,-42,0,42,s.mid,s.dark,s.dark,s.mid):
        lin(-11,0,11,0,'#671416','#6b3512','#044436')
      function tag(d,c,b,sw){
        const h=43-d,r=w*.5-d,a=14-.3*d
        poly([-r+a,-h,r-a,-h,r,-h+a,r,h-a,r-a,h,-r+a,h,-r,h-a,-r,-h+a],c,b,sw)
      }
      tag(0,edge,current?'#fffad4':'#532005',current?3:1)
      tag(4,current?lin(0,-39,0,39,'#fffcd8','#ffe698','#ffc54f'):base,'#652b0b',1)
      tag(8,null,current?'#a56521':'#ffd09280',1)
      g.textBaseline='middle';g.textAlign='center'
      g.font='900 '+(id===3?28:n===4?42:36)+'px "Segoe UI",Arial,sans-serif'
      g.fillStyle=current?'#421907':'#fff6df'
      g.fillText(s?s.tag:'ВМЕСТЕ',0,0,w-29)
      if(spent)tag(-1,'#15040088')
      g.restore()
    }
    if(on||count){
      const cycleEnd=index===n-1
      const goBack=cycleEnd&&mode==='play'&&loop+1<r.repeats
      const next=cycleEnd?(goBack?0:index):index+1
      const dax=quiet?0:goBack?smooth(travel):travel
      const arc=quiet?0:4*travel*(1-travel)
      const x=on?left+(index+(next-index)*dax)*step:left
      const y=-67-(on?12*kick(age,12):0)-arc*(goBack?85:52)
      if(!quiet&&(goBack||on&&!cycleEnd)){
        for(let j=8;j>=1;j--){
          const u=travel-j*.026
          if(u<0)continue
          const tx=left+step*(index+(next-index)*(goBack?smooth(u):u))
          const ty=-67-4*u*(1-u)*(goBack?85:52)
          put(art.gold,tx,ty,.29,(1-j/9)*.5)
        }
      }
      put(art.gold,x,y,1.2,.85)
      put(art.ball,x,y,1)
    }
    g.restore()
  }
  function finalArt(t){
    g.save();g.translate(800,426)
    const k=quiet?1:out((t-52)/.46)
    put(art.fan,0,0,1.07*k,.72)
    put(art.gold,0,0,4.45*k,.9)
    g.rotate(-1.45*(1-k)+(quiet?0:sin(t*4)*.045))
    put(art.trophy,0,0,k)
    g.restore()
    if(quiet)return
    const dt=t-52
    const palette=['#ffe397','#ffb746','#db4424','#ffefb8','#33c196','#ffb633']
    for(const [a,b,c,d,e,f] of confetti){
      const dir=a<.5?1:-1
      const h=dt-f*.28
      if(h<0)continue
      const vx=(168+742*b)*dir,vy=-510-885*c
      const x=800-728*dir+h*vx,y=705+vy*h+552*h*h
      if(y>927)continue
      g.save();g.translate(x,y)
      g.rotate(e*TAU+h*(7+9*f))
      g.fillStyle=palette[Math.floor(d*palette.length)]
      const w=9*cos(h*7+e*9)
      g.fillRect(-w/2,-9,w,14+e*7)
      g.restore()
    }
  }
  function stateAt(t){
    const rn=t>=33.5?2:t>=18?1:0,r=rounds[rn],split=rn===2
    const {beat,demo,start,count,play,pattern,duration}=r
    const state={rn,r,beat,index:-1,which:0,next:0,mode:'next',age:t-start,from:start,
      round:'Раунд '+(rn+1)+' из 3',title:'Слушаем!',word:'',size:7.45,caption:'',foot:''}
    const update=props=>Object.assign(state,props)
    const phrase=(which,age)=>update({
      which,age,word:which===1?'ХЛОП!':which===2?'СТОЛ!':'ВМЕСТЕ!',size:which===3?5.21:7.05,
      caption:split?(which===1?'Мандарины':which===2?'Оливье':'Каждый своё'):(which===1?'В ладоши':'Ладонью по столу')
    })
    if(t>=52)return update({mode:'final',round:'Ритм за столом',age:t-52,from:52,title:'Браво, Зерде!',foot:'Аплодисменты друг другу!'})
    if(t<demo){
      if(!rn){
        update({mode:'intro',round:'Играет весь зал',title:'Ритм за столом',foot:t<4.1?'Сначала слушаем. После «один» повторяем!':''})
        if(t<1.38)return update({word:'ГОТОВЫ?',size:5.35,caption:'Вилки в сторону!'})
        if(t<2.84)return phrase(1,t-1.38)
        if(t<4.1)return phrase(2,t-2.84)
        return update({word:'4 удара',size:6.4,caption:'Сначала слушаем',age:t-4.1,next:1,beat:1.9})
      }
      if(!split)return update({title:'Быстрее!',word:'6 ударов',size:5.79,caption:'Сначала слушаем',beat:1.5,next:1})
      update({title:'По командам!',beat:1.27})
      if(t<35.04)return phrase(1,t-33.77)
      return phrase(2,t-35.04)
    }
    if(t>=count&&t<play){
      const n=Math.floor((t-count)/beat+1e-7)
      return update({mode:'count',title:split?'Команды, на старт!':'Весь зал, на старт!',
        from:count,age:t-count-n*beat,word:String(3-n),size:15.2,next:n===2?pattern[0]:0})
    }
    const response=t>=play,loop=response?Math.floor((t-play)/duration+1e-7):0
    const from=response?play+loop*duration:demo
    const index=Math.max(0,Math.min(pattern.length-1,Math.floor((t-from)/beat+1e-7)))
    const next=index<pattern.length-1?pattern[index+1]:response&&loop+1<r.repeats?pattern[0]:0
    const title=!response?'Слушаем!':!loop?split?'Играем!':'Весь зал!':loop===2?'Финал!':'Ещё раз!'
    update({mode:response?'play':'demo',from,title,next,index,loop})
    if(response)state.round+='   ·   Круг '+(loop+1)+' из '+r.repeats
    return phrase(pattern[index],t-from-index*beat)
  }
  function putText(el,txt){if(el.textContent!==txt)el.textContent=txt}
  function render(t){
    const state=stateAt(t+.000001),{mode,age,which,word,caption}=state
    const {round,title,top,hit,sub,foot}=scene
    putText(round,state.round);putText(title,state.title)
    putText(hit,word);putText(sub,caption);putText(foot,state.foot)
    if(hit.dataset.word!==word){
      hit.dataset.word=word;hit.dataset.face=which
      hit.style.fontSize=state.size+'cqw'
    }
    const dt=t-state.from
    top.style.transform=quiet?'':'translateY('+(-.96*kick(dt,10))+'cqw) scale('+(1+.072*kick(dt,6))+')'
    const p=quiet?0:kick(Math.max(0,age),9)
    hit.style.transform='scale('+(1+.087*p)+') rotate('+((which===2?1:-1)*p*2.6)+'deg)'
    g.setTransform(scale,0,0,scale,0,0)
    g.clearRect(0,0,1600,900)
    background(t,state)
    if(mode!=='final'&&mode!=='count')put(art.decor,800,406,1)
    else if(mode==='count'){
      put(art.gold,800,422,3,.26)
      disc(800,421,143,null,'#bf753388',3)
      if(!quiet){
        g.beginPath();g.arc(800,421,143,-Math.PI/2,-Math.PI/2+TAU*clamp(1-age/state.beat))
        paint(null,'#ffdd80',5)
      }
    }
    badge(0,t,state);badge(1,t,state)
    if(mode==='final')finalArt(t)
    else if(t>=4.1)rail(t,state)
  }
  /* Short Foley sounds, synthesized from noise. No music bed, microphone,
     separate volume controls, or queued sounds past a pause. */
  function sample(ctx,id){
    const sr=ctx.sampleRate,wood=id===2,click=id===4
    const b=ctx.createBuffer(1,Math.ceil((wood?.245:click?.072:.21)*sr),sr)
    const a=b.getChannelData(0)
    let peak=.0001,low=0,smoothNoise=0
    const bands=(wood?[[154,.025,1],[293,.017,.58],[743,.009,.43],[1740,.004,.19]]:
      click?[[2170,.004,.48],[3530,.002,.36]]:[[967,.006,.6],[2321,.003,.76],[3770,.002,.42]])
      .map(([hz,delay,gain])=>{
        const damping=Math.exp(-1/(sr*delay)),omega=TAU*hz/sr
        return {k:2*damping*cos(omega),d:damping*damping,gain:gain*sin(omega)*Math.sqrt(1-damping),y:0,z:0}
      })
    for(let i=0;i<a.length;i++){
      const seconds=i/sr,white=rand()*2-1
      const env=wood?kick(seconds,112):click?kick(seconds,392):
        .8*kick(seconds,365)+kick(seconds-.008,320)+.81*kick(seconds-.016,110)+.23*kick(seconds-.021,29)
      low+=.19*(white-low);smoothNoise+=.6*(white-smoothNoise)
      const noise=white*env
      let v=(smoothNoise-low)*env*(wood?.16:click?.44:.63)
      for(const f of bands){
        const y=noise+f.k*f.y-f.d*f.z
        f.z=f.y;f.y=y;v+=y*f.gain
      }
      a[i]=v*clamp(i/(sr*.00056))*clamp((a.length-i)/(sr*.013))
      peak=Math.max(peak,Math.abs(a[i]))
    }
    for(let i=0;i<a.length;i++)a[i]/=peak
    return b
  }
  function foley(event,bus){
    if(!bus?.ctx||!bus.out)return
    const {ctx,out}=bus
    if(ctx.state==='closed')return
    for(const id of [1,2,4]){
      if(!(event.which&id))continue
      const source=ctx.createBufferSource(),amp=ctx.createGain()
      source.buffer=sample(ctx,id)
      amp.gain.value=(id===4?.36:id===2?.86:.69)*(event.response?.48:1)*(event.which===3?.65:1)
      source.connect(amp)
      const pan=id!==4&&ctx.createStereoPanner?ctx.createStereoPanner():null
      if(pan){pan.pan.value=id===1?-.19:.19;amp.connect(pan);pan.connect(out)}
      else amp.connect(out)
      active.add(source)
      source.onended=()=>{active.delete(source);source.disconnect();amp.disconnect();pan?.disconnect()}
      source.start()
    }
  }
  function silence(){
    for(const src of active){try{src.stop()}catch{}}
    active.clear()
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame)
    frame=0;silence()
    root=scene=art=g=null
  }
  function start(el,getSeconds,sfx){
    stop()
    root=el?.querySelector('.pulse-host')||el
    if(!root)return
    root.innerHTML='<canvas aria-hidden="true"></canvas>'+
      '<div class="zp-top"><div class="zp-round"></div><div class="zp-title"></div></div>'+
      '<div class="zp-command"><div class="zp-hit"></div><div class="zp-caption"></div></div>'+
      '<div class="zp-foot"></div>'
    const find=cls=>root.querySelector('.zp-'+cls)
    const canvas=root.querySelector('canvas')
    scene={top:find('top'),round:find('round'),title:find('title'),hit:find('hit'),sub:find('caption'),foot:find('foot')}
    quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
    scale=Math.min(1.2,Math.max(.72,Math.ceil((root.clientWidth||1280)*(window.devicePixelRatio||1)/16)/100))
    canvas.width=Math.round(1600*scale);canvas.height=Math.round(900*scale)
    g=canvas.getContext('2d');art=artwork();lastTime=-1
    const tick=()=>{
      if(!root)return
      const t=Math.min(54,Math.max(0,getSeconds()))
      if(t!==lastTime){
        if(t<lastTime)silence()
        for(const e of sounds)if(lastTime+.000001<e.at&&t+.000001>=e.at&&t-e.at<.133){
          try{foley(e,sfx?.())}catch{/* The visual cue remains on a silent output. */}
        }
        render(t)
        lastTime=t
      }
      frame=t<54?requestAnimationFrame(tick):0
    }
    tick()
  }
  return {start,stop}
})()
