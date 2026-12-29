/* An 800 x 450 optical layer for the physical stage in CarShow. All particles
   have a closed form trajectory, so frame drops never advance the show clock. */
window.ZThunder=(()=>{
  'use strict'
  const PI=Math.PI,TAU=2*PI,{sin,cos,exp}=Math
  const cap=t=>Math.min(1,Math.max(0,t))
  const ease=(a,b,t)=>{const x=cap((t-a)/(b-a));return x*x*(3-2*x)}
  const gate=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t))
  const decay=(t,k)=>t<0?0:exp(-t*k)
  const mod=(n,m)=>((n%m)+m)%m
  let seed=2314
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const field=Array.from({length:224},()=>Array.from({length:9},rand))
  const outline=new Path2D('M0 0 H800 V455 H0 Z M83 242 C99 228 130 204 274 205 C347 164 372 149 436 152 C543 152 610 196 710 210 L709 249 L716 262 L715 278 L707 294 Q678 303 632 311 C620 326 580 329 566 311 H218 C203 329 166 328 152 312 Q99 309 80 300 L87 276 Z')
  const edge=[[710,210],[675,203],[648,195],[605,180],[568,169],[524,159],[490,155],[450,152],[426,152],[400,153],[380,156],[356,163],[319,180],[274,205],[238,205.5],[193,208],[160,212.5],[130,219],[110,226],[95,234],[83,242]]
  let host,plate,g,art,frame=0,clock,phaseOf,startAt,burstAt,observer,scale,quiet,lastTime,lastPhase
  function texture(w,h,draw){
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    draw(c.getContext('2d'),w,h)
    return c
  }
  function flare(rgb){
    return texture(128,128,c=>{
      const grad=c.createRadialGradient(64,64,0,64,64,64)
      for(const [pos,a] of [[0,1],[.039,.94],[.12,.62],[.24,.32],[.48,.1],[.72,.03],[1,0]]){
        grad.addColorStop(pos,'rgba('+rgb+','+a+')')
      }
      c.fillStyle=grad;c.fillRect(0,0,128,128)
    })
  }
  /* Cloud puffs use multiple octaves of warped value noise. Soft edges make
     their spin and expansion read as a single slowly rolling volume. */
  function vapor(){
    return texture(172,172,(c,w,h)=>{
      const img=c.createImageData(w,h),pix=img.data
      const values=Float32Array.from({length:4096},()=>rand())
      function n(x,y){
        const u=Math.floor(x),v=Math.floor(y)
        const dx=ease(0,1,x-u),dy=ease(0,1,y-v),i=(u+v*64)&4095
        return (values[i]*(1-dx)+values[(i+1)&4095]*dx)*(1-dy)+
          (values[(i+64)&4095]*(1-dx)+values[(i+65)&4095]*dx)*dy
      }
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const X=(2*x-w)/w,Y=(2*y-h)/h,edge=1-ease(.07,1,Math.hypot(X,Y))
        if(!edge)continue
        const u=X*2.4+n(X*3,Y*3),v=Y*2.4+n(Y*3,X*3)
        let v0=0,a=.55
        for(let i=1;i<=32;i*=2){v0+=n(u*i,v*i)*a;a*=.52}
        const amount=cap((v0-.26)*1.6)
        const j=(y*w+x)*4
        pix[j]=252;pix[j+1]=108+103*v0;pix[j+2]=49+113*v0;pix[j+3]=255*amount*edge
      }
      c.putImageData(img,0,0)
    })
  }
  function shaft(){
    return texture(216,280,(c,w,h)=>{
      const img=c.createImageData(w,h),pix=img.data
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const u=y/h,q=(x-w*.5)/w/.5/(.06+.94*u)
        if(Math.abs(q)>1)continue
        const i=(y*w+x)*4,grain=.86+.068*cos(17*q)+.044*sin(34*q)+.037*cos(66*q)
        const shape=.75*ease(.99,.49,Math.abs(q))+.25*exp(-q*q*18)
        pix[i]=255;pix[i+1]=222-39*u;pix[i+2]=176-66*u
        pix[i+3]=255*shape*grain*(.3+.7*(1-u))*ease(1,.59,u)
      }
      c.putImageData(img,0,0)
    })
  }
  function make(){
    return {amber:flare('255,163,70'),warm:flare('255,223,144'),ice:flare('255,251,239'),
      rose:flare('255,67,26'),shaft:shaft(),fog:vapor()}
  }
  function stamp(tex,x,y,w,h,a){
    if(a<.003||w<.03||h<.03)return
    g.globalAlpha=cap(a)
    g.drawImage(tex,x-w/2,y-h/2,w,h)
  }
  function point(x,y,r,a,color='#fff3ce'){
    if(a<.015)return
    g.globalAlpha=cap(a)
    g.fillStyle=color
    g.beginPath();g.arc(x,y,r,0,TAU);g.fill()
  }
  function line(x,y,X,Y,width,color,a){
    if(a<.01)return
    g.globalAlpha=cap(a);g.lineWidth=width;g.strokeStyle=color
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
  }
  function glint(x,y,width,a,slope=-.12){
    if(a<.008)return
    g.save();g.translate(x,y);g.rotate(slope)
    stamp(art.amber,0,0,width*.9,width*.9,a*.59)
    stamp(art.warm,0,0,width*.38,width*.38,a*.83)
    stamp(art.ice,0,0,width*1.65,width*.043,a)
    stamp(art.ice,0,0,width*.033,width*.81,a)
    stamp(art.ice,0,0,width*.14,width*.14,a)
    g.restore()
  }
  function beam(x,y,tx,ty,width,intensity){
    if(intensity<.003)return
    const len=Math.hypot(ty-y,tx-x)
    g.save();g.translate(x,y);g.rotate(Math.atan2(x-tx,ty-y))
    stamp(art.shaft,0,len*.5,width,len,intensity)
    stamp(art.shaft,0,len*.49,width*.42,len*.98,intensity*.31)
    g.restore()
    stamp(art.warm,x,y,173,158,intensity*1.55)
    stamp(art.ice,x,y,79,7,intensity*1.65)
  }
  function motes(t,power,focus){
    for(let i=0;i<138;i++){
      const [a,b,c,d,e,f,h,l]=field[i],y=mod(467*b-(7+17*d)*t,467)-8
      const x=800*a+sin(t*(.29+c*.56)+e*TAU)*21
      const pulse=(.5+.5*sin(t*(1.3+d*1.4)+f*TAU))**2
      const amount=power*pulse*(focus?focus(x,y):1)
      if(amount<.025)continue
      if(h>.83)stamp(art.warm,x,y,6+9*l,6+9*l,.44*amount)
      if(h>.97&&pulse>.85)glint(x,y,23,.85*amount)
      point(x,y,.24+.75*c,amount,'#ffdf9e')
    }
  }
  function fogbank(x,y,t,w,h,strength,layers=9){
    if(strength<.01)return
    for(let i=0;i<layers;i++){
      const [a,b,c,d,e,f]=field[i+12]
      const phase=mod(t*(.025+.015*c)+a,1),size=.52+phase*.49
      const fade=gate(phase,0,.27,.63,1)
      const xx=x+((i%2?1:-1)*(w*.31)*(b-.5+phase*.86)), yy=y-h*(phase*.31+d*.45-.28)
      g.save();g.translate(xx,yy);g.scale(1,h/w*2.1);g.rotate(e*TAU+phase*(f-.5)*1.82)
      stamp(art.fog,0,0,w*size,w*size,strength*fade*(.6+d*.32))
      g.restore()
    }
  }
  function waiting(t,a){
    const drift=quiet?0:t,open=ease(0,1.8,t)
    for(const sign of [-1,1]){
      const x=400+sign*384,y=4
      beam(x,y,400+sign*(215+78*sin(drift*.81)),416,159,a*.27)
      beam(x,y,400-sign*(94+90*sin(drift*.63)),357,241,a*.12)
      stamp(art.amber,400+sign*272,357,271,21,a*.4)
      stamp(art.rose,400+sign*305,374,224,97,a*.33)
      glint(400+sign*220*open,289,42,a*(1-ease(1.55,2.85,t)))
    }
    stamp(art.warm,400,289,588*open,2.7,.93*a)
    stamp(art.amber,400,289,656*open,19,.62*a)
    stamp(art.amber,400,356,254,34,.35*a)
    if(!quiet){
      motes(t,.75*a,(x,y)=>1-(1-ease(215,319,Math.abs(x-400)))*(1-ease(53,112,Math.abs(y-225))))
      glint(400+223*sin(drift*.74),289.2,73,a*(.58+.21*sin(drift*1.6)))
    }
  }
  function trace(progress){
    const x=710-cap(progress)*627
    let i=1
    while(i<edge.length-1&&edge[i][0]>x)i++
    const [a,b]=edge[i-1],[c,d]=edge[i]
    return [x,b+(x-a)/(c-a)*(d-b)]
  }
  function catchlight(t){
    const strength=gate(t,.76,1.77,5.66,6.24)
    if(strength<.002)return
    const [x,y]=trace(ease(.72,6.32,t))
    const p=gate(t,1.86,2.5,4.2,5.35)
    stamp(art.amber,x,y,195,38,strength*.49)
    stamp(art.warm,x,y,198,2.1,strength*.97)
    stamp(art.ice,x,y,18,18,strength*.94)
    glint(x,y,28+36*p,strength*.8)
    if(quiet)return
    for(let i=0;i<42;i++){
      const [a,b,c,d,e]=field[i]
      const age=mod(a+t*1.6,1),[u,v]=trace(ease(.72,6.32,t-age*.46))
      const xx=u+age*13*(b-.4),yy=v-age*(9+24*c)+age*age*9
      const alpha=strength*gate(age,0,.16,.46,1)*(.4+.6*d)
      if(e<.22)stamp(art.amber,xx,yy,11,11,alpha*.54)
      point(xx,yy,.29+e*.46,alpha*.9,'#ffdc8e')
    }
    /* Small secondary reflections follow a line through the optical axis. */
    for(const [d,r] of [[.26,6],[.71,23],[1.27,9],[1.49,35]]){
      stamp(art.rose,x+(400-x)*d,y+(219-y)*d,r,r,strength*.16*p)
    }
  }
  function headlamps(t){
    const on=gate(t,5.91,6.31,10.74,11.22)
    if(on<.006)return
    const power=on*(.32+.65*gate(t,5.91,6.31,6.32,7.54)+.49*ease(9.69,10.83,t))
    const hit=gate(t,6.17,6.31,6.35,6.75)
    const hx=112.5,hy=237.2
    beam(hx,hy,-112,294,104,.47*power)
    stamp(art.ice,hx,hy,334*power,3,.92*power)
    stamp(art.amber,hx,hy,492,22,.82*power)
    stamp(art.warm,hx,hy,152,112,.68*power)
    stamp(art.ice,hx,hy,65,28,.86*power)
    glint(hx,hy,79*power,.94*power,-.86)
    stamp(art.rose,706,216.3,175,87,power*.72)
    stamp(art.rose,706,216.3,274,3,power*.95)
    stamp(art.ice,706,216.3,18,11,power)
    for(let j=0;j<2;j++){
      const x=j?706:hx,tex=j?art.rose:art.warm
      stamp(tex,x,339,248,10,power*.55)
      stamp(tex,x,355,108,75,power*.52)
      for(let i=0;i<27;i++){
        const [a,b,c,d]=field[i]
        const y=333+65*a,xx=x+(b-.5)*28+3*sin(t*3+d*TAU)
        stamp(tex,xx,y,11+59*c,1.35,power*(1-a)*.6)
      }
    }
    if(hit){
      stamp(art.warm,124,239,616,441,.25*hit)
      for(const [x,width,col] of [[252,24,art.rose],[315,81,art.amber],[441,32,art.amber],[570,119,art.rose]]){
        stamp(col,x,237-.08*(x-hx),width,width,.2*hit)
      }
    }
  }
  function car(t){
    const power=gate(t,.36,1.93,10.49,11.43)
    if(power<.002)return
    const z=1.025+.83*(1-ease(.1,8.35,t))+.105*ease(8.2,11.4,t)
    const tr=quiet?3.9:t,flare=gate(t,5.76,6.44,6.45,7.72)
    const surge=gate(t,3.45,6.35,9.43,10.61)
    g.save()
    g.translate(400,220.5);g.scale(z,z);g.translate(-400,-220.5)
    g.save();g.clip(outline,'evenodd')
    /* The moving pools are behind the silhouette, never on the doors or windows. */
    for(const s of [-1,1]){
      const arm=sin(tr*.83+s*.27)
      beam(400+287*s,-21,400+s*(93+181*arm),353,204,power*(.06+.27*surge+.13*flare))
      beam(400+234*s,4,400+s*(263+108*sin(tr*.91-s*.45)),355,109,power*(.036+.16*surge+.19*flare))
      beam(400+213*s,314,400+s*(246+160*sin(tr*1.26)),0,86,surge*(.14+.12*flare))
      stamp(art.rose,400+s*231,223,369,238,power*(.145+.29*surge))
      fogbank(400+s*146,207,tr+s*2.5,296,126,power*(.13+.18*surge),8)
      fogbank(400+s*289,286,tr+s*3,198,75,power*(.12+.28*surge),6)
    }
    stamp(art.warm,394,0,284,236,.13*power)
    stamp(art.amber,406,329,468,12,gate(t,3.12,6.42,9.85,10.74)*.72)
    stamp(art.amber,406,351,517,76,surge*.27)
    if(!quiet)motes(tr,surge*.88,(x,y)=>1-ease(200,285,y))
    g.restore()
    catchlight(t)
    headlamps(t)
    if(!quiet){
      /* One thin sheet of low haze drifts in front of the tyres. */
      for(let i=0;i<4;i++){
        const age=mod(tr*.095+i*.25,1)
        const x=400+(age-.5)*764
        stamp(art.fog,x,322+3*sin(i+tr),279,49,surge*gate(age,0,.18,.84,1)*.23)
      }
      for(let i=0;i<55;i++){
        const [a,b,c,d,f]=field[i+84],age=mod(a+t*(.11+f*.15),1)
        const x=400+(i%2?-1:1)*(117+(b-.4)*205+age*228),y=328+c*22-age*age*45
        const alpha=gate(age,0,.09,.45,1)*(.75+.25*sin(t*4+17*d))*surge
        point(x,y,.24+d*.62,alpha*.8,'#ffc273')
        if(c>.6)stamp(art.amber,x,y,14,6,alpha*.57)
      }
    }
    g.restore()
  }
  function convergence(t){
    const alpha=gate(t,9.82,10.71,11.24,11.49)
    if(alpha<.002||quiet)return
    const progress=ease(9.86,11.5,t),x=400,y=225
    for(let i=0;i<134;i++){
      const [a,b,c,d,e,f]=field[i]
      const z=mod(a+t*(.34+.24*b)+progress*.51,1)
      const theta=c*TAU+(z-.5)*.09*d
      const len=15+(1-z)**2*(342+190*f)
      const u=cos(theta)*1.09,v=sin(theta)*.74
      const x0=x+len*u,y0=y+len*v
      const trail=(8+61*progress)*(1-z)*(.33+d)
      const power=gate(z,0,.41,.77,1)*alpha
      line(x0,y0,x0+trail*u,y0+trail*v,.33+e*.72,'#ffba5b',power*.59)
      stamp(art.warm,x0,y0,7,7,power*.88)
    }
    stamp(art.amber,x,y,325,139,progress*.52)
    stamp(art.warm,x,y,186,18,progress*.92)
  }
  /* A flash throws pinpricks out of the depth of the set. Distant points
     have shorter trails and stay brighter a little longer. */
  function shock(t){
    if(t<0||t>1.58||quiet)return
    const s=cap(t/1.58)
    const ring=1-exp(-4.18*t)
    g.save();g.translate(400,225)
    for(let i=0;i<124;i++){
      const [a,b,c,d,e]=field[i]
      const dx=cos(a*TAU),dy=sin(a*TAU),r=(61+492*b)*(1-exp(-(1.15+d*2.5)*t))
      const l=(24+d*104)*exp(-4*t)
      const alpha=(1-ease(.27,1,s))*(.49+.51*cos(12*t+c*69)**2)
      line((r-l)*dx,(r-l)*dy,r*dx,r*dy,.24+e*.72,'#ffba63',alpha*.8)
      stamp(art.warm,r*dx,r*dy,11,11,alpha)
      point(r*dx,r*dy,e*.77,alpha)
    }
    g.globalAlpha=.38*decay(t,4)
    g.strokeStyle='#ffdf9a';g.lineWidth=.9
    g.beginPath();g.ellipse(0,0,487*ring,345*ring,0,0,TAU);g.stroke()
    stamp(art.warm,0,0,473,328,decay(t,3.9))
    g.restore()
  }
  function fountain(t,x,sign){
    if(t<0||t>4.5||quiet)return
    const gas=gate(t,0,.16,2.17,3.22)
    const y=346
    stamp(art.amber,x,y,131,41,gas)
    stamp(art.warm,x,y,71,51,gas)
    stamp(art.ice,x,y,65,8,gas)
    stamp(art.amber,x,y+34,63,134,gas*.48)
    fogbank(x,y-28,t,116,74,gas*.23,6)
    for(let i=0;i<109;i++){
      const [a,b,c,d,e,f,h]=field[i+(sign<0?46:0)]
      const life=.62+a*.7,u=mod(t+life*b,life),age=u/life
      const jet=gate(t-u,0,.06,2.04,3.2)
      if(jet<=.008)continue
      const k=1-exp(-u*1.57),vx=(c-.42)*107+13,vy=141+266*d
      const X=x+sign*k*vx
      const Y=y-vy*u+168*u*u
      const fire=jet*(1-age*age)*(.67+.33*cos(t*29+e*7)**2)
      const len=.013+.029*h
      const X0=X-len*sign*vx*(1-k)*1.57,Y0=Y+len*(vy-336*u)
      line(X0,Y0,X,Y,.35+e*.72,f>.4?'#ffc263':'#fff0b4',fire)
      point(X,Y,.47+d*.5,fire)
      stamp(art.amber,X,Y,5+10*e,9+5*e,fire*.71)
      if(h>.97&&age>.41)glint(X,Y,22,fire*.95)
    }
  }
  function shell(t,x,y,r,n,seed,red=false){
    if(t<-.56||t>2.28||quiet)return
    if(t<0){
      const v=-t*1.8,tx=x+v*(400-x)*.11,ty=y+(346-y)*v*v
      for(let i=0;i<7;i++){
        const u=v+.022*i
        const p=1-i/7
        stamp(art.amber,x+u*(400-x)*.11,y+(346-y)*u*u,7*p,11*p,p*.92)
      }
      glint(tx,ty,21,.86)
      return
    }
    const tex=red?art.rose:art.amber
    stamp(tex,x,y,r*2.6,r*2.3,.61*decay(t,2.5))
    stamp(art.warm,x,y,r*.84,r*.84,decay(t,6.2))
    if(t<.38)glint(x,y,r*.74,decay(t,8))
    const glow=decay(t,1.54)
    for(let i=0;i<n;i++){
      const [a,b,c,d,e,f,h]=field[(i+seed)%field.length]
      const life=.88+1.32*a
      if(t>life)continue
      const angle=TAU*(i/n+.005*b)+seed
      const k=1.6+.76*c,u=1-exp(-t*k),v=1-exp(-Math.max(0,t-.043-.065*h)*k)
      const speed=r*(i%4?.82+.24*d:.38+.32*d)
      const dx=speed*cos(angle),dy=speed*sin(angle)
      const drop=(22+13*f)*t*t
      const X=x+u*dx,Y=y+u*dy+drop
      const trailX=x+v*dx,trailY=y+v*dy+drop*(.91+.07*c)
      const power=(1-ease(life*.34,life,t))*(.51+.49*cos(f*17+t*(9+6*d))**2)
      const col=e<.31?'#fff6c3':red?'#ff785d':'#ffc674'
      line(trailX,trailY,X,Y,.34+.73*f,col,power*.77)
      point(X,Y,.4+.7*h,power,col)
      if(i%3||glow>.48)stamp(tex,X,Y,7+9*glow,7+9*glow,power*.93)
      if(i%22===0&&power>.59)glint(X,Y,10+10*h,power*.76)
    }
  }
  const volleys=[
    [.64,688,117,110,83,32],[1.18,125,83,89,88,7,true],[1.62,458,89,109,91,73],
    [2.49,291,55,81,75,81],[2.79,763,187,88,79,43,true],[3.8,534,117,138,106,126],
    [4.21,122,92,107,112,172],[4.76,701,165,95,88,3],[6.24,402,78,101,107,174],
    [6.58,675,66,90,86,108,true],[6.89,62,128,89,74,91],
    [11.45,369,89,86,82,113],[11.91,114,63,66,71,167,true],[12.4,710,79,81,86,41],
    [29.02,136,60,87,88,31],[29.5,447,88,101,102,54,true],[29.9,691,96,92,92,7]
  ]
  function platform(t,strength){
    const rise=ease(.14,1.25,t),x=560,y=375
    g.save();g.translate(x,y)
    g.scale(.58+.42*rise,.74+.26*rise)
    stamp(art.amber,0,1,416,53,strength*.75)
    stamp(art.warm,0,-8,279,20,strength*.65)
    const edge=g.createLinearGradient(-176,0,176,0)
    for(const [p,color] of [[0,'#ffc46900'],[.06,'#ffd28488'],[.26,'#fff7b1'],[.45,'#f7be6a55'],[.75,'#ffcf7999'],[.96,'#fffaaa'],[1,'#f5a84427']]){
      edge.addColorStop(p,color)
    }
    g.strokeStyle=edge
    for(const [r,height,alpha] of [[184,16,.91],[179,14,.47],[158,10,.92],[204,20,.26]]){
      g.beginPath();g.ellipse(0,0,r,height,0,0,TAU)
      g.lineWidth=.84;g.globalAlpha=strength*alpha;g.stroke()
    }
    for(let i=0;i<3;i++){
      const a=t*(1.38+i*.2)+i*2.3
      const u=178*cos(a),v=14*sin(a)
      glint(u,v,34,strength*(.37+.63*Math.max(0,sin(a))),-.32)
    }
    stamp(art.amber,0,16,271,97,.36*strength)
    g.restore()
  }
  function gift(t){
    const fade=ease(0,.73,t)
    const wave=quiet?0:gate(t,.21,1.46,5.1,9.3)+.51*gate(t,10.72,11.84,12.7,14.5)+.48*gate(t,28,29.34,30.1,31.7)
    const glamour=.24+.51*wave
    const drift=quiet?1:t
    const x=560
    for(const sign of [-1,1]){
      const arc=.5+.5*sin(drift*(.5+.35*wave)+sign*.41)
      beam(x+sign*119,359,x+sign*(73+209*arc),-137,147,fade*glamour*.78)
      beam(x+sign*130,358,x+sign*(108+168*(1-arc)),-92,94,fade*glamour*.58)
      beam(400+sign*382,-4,400+sign*(61+152*arc),389,190,fade*glamour*.44)
    }
    stamp(art.rose,567,248,424,385,.25*fade)
    stamp(art.amber,558,303,445,159,.36*fade)
    shock(t)
    if(!quiet){
      for(const [at,...data] of volleys)shell(t-at,...data)
      fountain(t-.19,32,1)
      fountain(t-.19,768,-1)
      motes(t,.45+.52*wave,(x,y)=>x<402?ease(0,107,Math.abs(y-222)):.9)
      const polish=mod(t-7,8.9)
      if(t>=7&&polish<2.45){
        const shine=gate(polish,0,.76,1.75,2.45)
        glint(473+181*ease(0,2.45,polish),78.7,46,.91*shine)
      }
    }
    platform(drift,(.76+.23*wave)*fade)
  }
  function reveal(){
    if(!host||burstAt!==null)return
    burstAt=clock()
    const stage=host.querySelector('.cs-stage'),floor=host.querySelector('.cs-floor')
    if(stage)stage.insertBefore(plate,floor)
  }
  function tick(){
    if(!host)return
    const t=clock(),phase=phaseOf()
    if(lastPhase===phase&&t>=lastTime&&t-lastTime<(phase===0||phase===3&&t-burstAt>9?1/40:1/96)){
      frame=requestAnimationFrame(tick)
      return
    }
    lastTime=t;lastPhase=phase
    if(phase>=1&&startAt===null)startAt=t
    if(phase>=2&&burstAt===null)reveal()
    g.setTransform(scale,0,0,scale,0,0)
    g.clearRect(0,0,800,450)
    g.globalCompositeOperation='lighter'
    if(phase<1)waiting(t,1)
    else if(phase===1){
      const ct=Math.max(0,t-startAt)
      if(ct<1.12)waiting(t,1-ease(0,1.12,ct))
      car(ct)
      convergence(ct)
    }else gift(Math.max(0,t-burstAt))
    frame=requestAnimationFrame(tick)
  }
  function stop(){
    if(frame)cancelAnimationFrame(frame)
    observer?.disconnect()
    frame=0
    if(host){
      host.removeEventListener('giftburst',reveal)
      host.classList.remove('zt-lit')
    }
    plate?.remove()
    host=plate=art=g=clock=phaseOf=observer=null
  }
  function start(el,getSeconds,getPhase){
    stop()
    if(!el)return
    host=el;clock=getSeconds;phaseOf=getPhase
    startAt=burstAt=lastPhase=null
    quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
    scale=Math.min(2,Math.max(1,Math.round((host.clientWidth||1280)*(window.devicePixelRatio||1)/16)/50))
    plate=document.createElement('canvas')
    plate.width=800*scale;plate.height=450*scale
    plate.className='zt-optics'
    plate.setAttribute('aria-hidden','true')
    g=plate.getContext('2d')
    if(!g){stop();return}
    g.lineCap='round';art=make()
    host.classList.add('zt-lit')
    host.insertBefore(plate,host.querySelector('.cs-intro'))
    host.addEventListener('giftburst',reveal)
    observer=new MutationObserver(()=>{
      if(host?.dataset.carState==='running'&&startAt===null)startAt=clock()
    })
    observer.observe(host,{attributes:true,attributeFilter:['data-car-state']})
    tick()
  }
  return Object.freeze({start,stop})
})()
