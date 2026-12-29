// Continuous 30 s intermission film for a projector. A 16-bar loop at 128 bpm.
// Run from the project root: node work/festival/welcome.cjs [--proof]. Requires Google Chrome and FFmpeg.
'use strict'
const fs=require('fs'),path=require('path'),sharp=require('sharp'),{chromium}=require('playwright'),{spawn}=require('child_process'),{once}=require('events')
const D=__dirname,src=f=>path.resolve(D,f),proof=process.argv.includes('--proof')
const fps=Number(process.env.ZERDE_FPS||30),W=proof?1280:1920,H=W*9/16
const name=src('welcome.mp4'),files=['ZRailNight','ZLens']
function install(){
 const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d',{alpha:false})
 const {sin,cos,PI,min,max,abs}=Math,TAU=PI*2
 const room=document.querySelector('#room'),station=document.querySelector('#station')
 const make=()=>Object.assign(document.createElement('canvas'),{width:1600,height:900})
 const rail=make(),shutter=make(),inner=make(),v=inner.getContext('2d')
 window.ZRailNight?.mount(rail);window.ZLens?.mount(shutter)
 const clamp=x=>min(1,max(0,x))
 function ease(a,b,t){let x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
 function weight(t,a,b,d=.5){return ease(a,a+d,t)*(1-ease(b-d,b,t))}
 function set(c,opacity,draw){if(opacity<.001)return;c.save();c.globalAlpha*=opacity;draw();c.restore()}
 function vignette(c,x,y,r,col,power=1){
   let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+col+','+power+')');g.addColorStop(.37,'rgba('+col+','+power*.33+')');g.addColorStop(1,'rgba('+col+',0)')
   c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 let seed=2027
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 let snow=Array.from({length:490},()=>[random()*1660,random()*960,1+Math.floor(random()*4),random()*TAU,random()**2])
 const flakes=(c,t)=>{
  c.fillStyle='#fffffc'
  for(let [x0,y0,pace,p,z] of snow){
    const y=(y0+t*pace*32)%960-30,x=x0-30+(19+11*z)*sin(p+t*TAU/6)+y*.035
    const a=.8+z*1.9
    c.globalAlpha=(x<615?.37:.73)*(.64+.2*cos(3*TAU*t/30+p))*(1-z*.38)
    c.beginPath();c.ellipse(x,y,a*.7,a,.35*sin(p+t*TAU/6),0,TAU);c.fill()
  }c.globalAlpha=1
 }
 function text(c,str,x,y,size,maxW,style,align='left',color='#fff2d8'){
  c.font=style==='tag'?'600 '+size+'px "Segoe UI",sans-serif':(style==='i'?'italic ':'')+size+'px Georgia,serif'
  c.letterSpacing=style==='tag'?size*.15+'px':-size*.043+'px'
  c.textAlign=align;c.textBaseline='alphabetic';c.fillStyle=color;c.fillText(str,x,y,maxW)
 }
 function star(c,x,y,r,a=1){
   c.save();c.translate(x,y);c.globalAlpha*=a;c.fillStyle='#ffecb3';c.beginPath()
   c.moveTo(0,-r);for(let i=0;i<4;i++){c.quadraticCurveTo(r*.1,-r*.09,r,0);c.rotate(.5*PI)}c.fill();c.restore()
 }
 function lines(c,x,y,w){
  const g=c.createLinearGradient(x-w,y,x+w,y)
  for(const [o,col] of [[0,'#fddca500'],[.45,'#fddca5'],[.55,'#fddca5'],[1,'#fddca500']])g.addColorStop(o,col)
  c.fillStyle=g;c.fillRect(x-w,y,w-21,1.7);c.fillRect(x+21,y,w-21,1.7);star(c,x,y,14)
 }
 function welcome(c,t){
   c.save();c.drawImage(station,0,0,1600,900)
   const light=.15+.07*cos(64*TAU*t/30)
   c.globalCompositeOperation='screen'
   vignette(c,962,616,131,'255,171,68',light);vignette(c,1187,139,83,'255,202,102',light)
   star(c,1188,137,19+9*cos(8*TAU*t/30),.73)
   c.globalCompositeOperation='source-over';flakes(c,t)
   const angle=t>15?t-30:t, front=1-ease(1.58,2.27,abs(angle)),back=ease(2.31,3.27,abs(angle))
   set(c,front,()=>{
    c.fillStyle='rgba(1,13,31,.41)';c.fillRect(0,0,1600,900)
    c.shadowColor='#0c0d16';c.shadowBlur=23
    text(c,'НОВОГОДНИЙ ВЕЧЕР',800,302,33,900,'tag','center','#ffd782')
    text(c,'Зерде',795,526,220,1100,'','center','#fff2d8')
    lines(c,800,600,291)
   })
   set(c,back,()=>{
    c.translate(0,26*(1-back));c.shadowColor='#030d25';c.shadowBlur=25
    text(c,'АСТАНА     •     АЛМАТЫ',109,265,22,530,'tag','left','#ffdf9d')
    text(c,t<15?'Қош':'Добро',102,419,121,600,'','left')
    text(c,t<15?'келдіңіздер!':'пожаловать!',101,552,109,604,'i','left','#ffdf9d')
    lines(c,285,625,181)
   })
   c.restore()
 }
 function journey(c,t){
   const u=t-7.5
   if(window.ZRailNight){window.ZRailNight.draw(max(0,u*1.16));c.drawImage(rail,0,0,1600,900)}
   else{c.drawImage(station,0,0,1600,900);flakes(c,t)}
   const g=c.createLinearGradient(0,0,815,0)
   g.addColorStop(0,'#020e22b8');g.addColorStop(.7,'#020e2262');g.addColorStop(1,'#020e2200');c.fillStyle=g;c.fillRect(0,0,815,900)
   const card=(a,b,tag,first,second,sub)=>{
    const e=weight(u,a,b,.6)
    set(c,e,()=>{
     c.translate(0,35*(1-e));c.shadowColor='#060d23';c.shadowBlur=16
     text(c,tag,103,176,20,555,'tag','left','#ffde98')
     text(c,first,98,301,104,575,'','left')
     text(c,second,99,411,102,591,'i','left','#ffe099')
     if(sub)set(c,ease(a+2.6,a+3.15,u),()=>text(c,sub,103,511,45,620,'','left'))
    })
   }
   card(.96,6.95,'БЛИЖАЙШАЯ ОСТАНОВКА','Новый','год','')
   card(7.07,14.46,'ПЕРЕД ВЫХОДОМ ИЗ ВАГОНА','Заберите','личные вещи','Работу можно оставить.')
 }
 const frameShape=new Path2D('M193 66 Q380 43 588 65 Q618 69 624 106 C634 166 634 300 622 354 Q616 377 589 380 Q382 402 196 380 Q170 378 166 350 C156 246 164 148 170 105 Q174 73 193 66Z')
 function frame(t){
  const zoom=ease(1.19,3.81,min(t,30-t)),inTrain=t>=7.5&&t<22.5
  if(inTrain)journey(v,t);else welcome(v,t)
  if(window.ZLens){
    const st=t-(t<15?7.5:22.5)+.91
    if(st>=0&&st<=2.2){window.ZLens.draw(st);v.drawImage(shutter,0,0)}
  }
  const c=ctx;c.save();c.setTransform(canvas.width/900,0,0,canvas.width/900,0,0)
  if(zoom>=1)c.drawImage(inner,0,0,900,506.25)
  else{
   c.translate(450*zoom+396*(1-zoom),253.125*zoom+221*(1-zoom));const s=900/(432+468*(1-zoom))
   c.scale(s,s);c.translate(-396,-221);c.drawImage(room,0,0,900,506.25)
   for(let [x,y,a] of [[73,128,1.6],[115,10,1],[88,278,1],[23,181,2.5],[134,358,.4],[858,345,1.5]])vignette(c,x,y,22,'255,166,57',.3+.24*sin(a+t*TAU/3.75))
   c.clip(frameShape)
   c.fillStyle='#071329';c.fillRect(150,42,502,368)
   const videoWidth=(645+255*ease(0,.8,zoom))/s
   const centerX=396+(450-396)*(1-zoom)*zoom/s,centerY=221+32.125*(1-zoom)*ease(.32,.78,zoom)/s
   c.drawImage(inner,centerX-videoWidth/2,centerY-videoWidth*9/32,videoWidth,videoWidth*9/16)
   const dim=1-zoom
   set(c,dim,()=>{
    c.globalAlpha=.19*dim;c.globalCompositeOperation='screen';c.drawImage(room,0,0,900,506.25)
    c.globalCompositeOperation='source-over';c.globalAlpha=.18*dim;c.fillStyle='#001322'
    for(let y=48;y<398;y+=2)c.fillRect(157,y,479,.56)
    c.globalAlpha=dim
    const glass=c.createRadialGradient(390,224,101,390,224,257)
    glass.addColorStop(0,'#07081200');glass.addColorStop(1,'#02030cbb');c.fillStyle=glass;c.fillRect(151,49,507,346)
   })
  }
  c.restore()
 }
 window.wFrame=frame
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run','--enable-unsafe-swiftshader','--mute-audio']})
 try{
  const p=await browser.newPage({offline:true,viewport:{width:900,height:506}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
  const data=f=>'data:image/'+(f.endsWith('jpg')?'jpeg':'png')+';base64,'+fs.readFileSync(src(f)).toString('base64')
  await p.setContent('<canvas width="'+W+'" height="'+H+'"></canvas><img id="room" src="'+data('../tv-room.png')+'"><img id="station" src="'+data('Station.jpg')+'">')
  await p.evaluate(()=>Promise.all(Array.from(document.images,x=>x.decode())))
  for(let n of files){
   let file=src('approved/'+n+'.js')
   if(fs.existsSync(file))await p.addScriptTag({content:fs.readFileSync(file,'utf8')})
   else if(!proof)throw Error('Missing reviewed source '+n)
  }
  await p.evaluate(install)
  const render=t=>p.evaluate(t=>{window.wFrame(t);return document.querySelector('canvas').toDataURL('image/jpeg',.954).split(',')[1]},t).then(str=>Buffer.from(str,'base64'))
  if(proof){
   let shots=[]
   for(let [i,t] of [0,2.4,4.25,7.2,7.5,10.1,13.2,15.7,18.37,22.68,25.9,29.9667].entries()){
    const input=await sharp(await render(t)).resize(400).jpeg({quality:90}).toBuffer()
    shots.push({input,left:i%3*400,top:Math.floor(i/3)*225})
   }
   await sharp({create:{width:1200,height:900,channels:3,background:'#081220'}}).composite(shots).jpeg({quality:94}).toFile(src('welcome-proof.jpg'))
  }else{
   const out=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-i',src('score/bells.mp3'),'-map','0:v','-map','1:a','-t','30','-sws_flags','lanczos','-c:v','libx264','-threads','3','-preset','fast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-b:a','224k','-movflags','+faststart',name],{stdio:['pipe','ignore','inherit'],windowsHide:true})
   const end=once(out,'exit')
   try{
    for(let f=0;f<fps*30;f++){
     const buf=await render(f/fps)
     if(!out.stdin.write(buf))await once(out.stdin,'drain')
     if(f%(fps*5)===0)console.log(f/fps,'s / 30 s')
     if(errors.length)throw Error(errors[0])
    }
   }finally{out.stdin.end()}
   if((await end)[0]!==0)throw Error('FFmpeg')
  }
  if(errors.length)throw Error(errors.join(' / '))
  console.log('OK',proof?'welcome-proof.jpg':'welcome.mp4')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(String(e.stack).slice(-520));process.exitCode=1})

