'use strict';
// Run from the project root. --picture and --mix may also run separately.
const fs=require('node:fs'), path=require('node:path'),{pathToFileURL}=require('node:url');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const fps=24, beat=60/122, dir=__dirname, out=path.join(dir,'spotlight.frames');
fs.mkdirSync(out,{recursive:true});
const file=s=>path.join(dir,'spotlight.'+s), temp=s=>path.join(out,s);
const take=(n,id,offset,speed=1,reveal=-1)=>({n,id,offset,speed,reveal});
// Positions in the music are in quarter notes. Offsets and actions are in seconds.
const cuts=[
  take(0,0,5.19),take(6,4,4.85,1.04,2.09),
  take(16,6,1.08),take(24,24,.32,1,1.48),take(32,25,.57,1,1.77),
  take(40,80,2.04,1,2.88),take(50,83,41.2,.45/beat),
  take(58,40,1.3,1,1.09),take(62,43,.73,1,.72),take(66,64,.12),
  take(74,69,3.42,1.29),take(84,71,7.26,1.74),take(88,74,23.78)
];
const end=98, frameAt=n=>Math.round(n*beat*fps), seconds=frameAt(end)/fps;
cuts.forEach((c,i)=>{
  c.frames=frameAt(cuts[i+1]?.n??end)-frameAt(c.n);
  c.name='b'+String(c.n).padStart(2,'0')+'-'+c.id+(c.id===74?'-end':'');
});
const run=(args,opts={})=>{
  const result=spawnSync('ffmpeg',['-hide_banner','-nostdin','-y',...args],
    {windowsHide:true,encoding:'utf8',maxBuffer:12000000,...opts});
  if(result.status!==0)throw Error(String(result.error||result.stderr).slice(-1750));
  return result;
};
const source=path.join(dir,'air.html');
async function picture(){
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--no-first-run','--mute-audio','--disable-sync','--disable-background-mode','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'],headless:true});
  try {
    const p=await browser.newPage({viewport:{width:1280,height:720}}), errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,400))});
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url())});
    await p.addInitScript(()=>{
      let seed=162016, seq=0;
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      window.rTime=200;window.queueR=new Map();
      performance.now=()=>rTime;
      window.requestAnimationFrame=cb=>{queueR.set(++seq,cb);return seq};
      window.cancelAnimationFrame=id=>queueR.delete(id);
    });
    await p.goto(pathToFileURL(source).href,{timeout:75000});
    const client=await p.context().newCDPSession(p);
    await p.evaluate(()=>{
      const style=document.createElement('style');
      style.textContent='section,#stage *{transition:none!important}#tune,.spoken-line,.levelmeter,#showtoast,.track,.clock{display:none!important}#stage *{animation-play-state:paused!important}';
      document.head.append(style);
      const times=new WeakMap();
      NightSound.enter=NightSound.update=()=>{};muted=true;start(true);
      window.tickR=dt=>{
        rTime+=dt;
        for(const [i,fn] of [...queueR])if(queueR.delete(i))fn(rTime);
        for(const a of document.getAnimations()){
          if(!times.has(a)){times.set(a,rTime);a.pause()}
          a.currentTime=rTime-times.get(a);
        }
      };
      window.seekR=({id,offset})=>{
        const index=slides.findIndex(s=>s.orig===id);
        if(index<0)throw Error('Missing original '+id);
        go(index,0,true);
        if(id===69){driveCar();markTime-=7000;}
        if(id===71)setSteps(1);
        if(id===74){
          const line=elNow().querySelector('.lastLine');
          Object.assign(line.style,{left:'5%',width:'70%',textAlign:'left'});
        }
        tickR(0);
        const step=id===71||id===74||id===83?360:id===6?90:60;
        for(let t=0;t<offset*1000;t+=step)tickR(Math.min(step,offset*1000-t));
        if(id===6)ZGlobe.pulse();
        if(id===74)burst(132);
        window.did=false;
      };
      window.advanceR=({id,dt,t,reveal})=>{
        if(reveal>=0&&t>=reveal&&!did){
          if(id===80)markTime=TVClock.now()-13000;
          else setSteps(1);
          window.did=true;
        }
        tickR(dt);
        if(did&&(id===24||id===25)){
          const u=Math.min(1,Math.max(0,(t-reveal-.12)/1.22));
          const z=parseFloat(elNow().style.getPropertyValue('--zoom'));
          for(const e of elNow().querySelectorAll('.scope'))e.style.transform='scale('+(1+(z-1)*u*u*(3-2*u))+')';
        }
        if(id===69&&(phase>=2||auto.dataset.carState==='gift'))throw Error('Shot exceeds the car reveal');
      };
    });
    for(const shot of cuts){
      const dst=temp(shot.name+'.mp4');
      if(fs.existsSync(dst)&&!process.argv.includes('--fresh'))continue;
      console.log('Capturing',shot.name,shot.frames,'frames',new Date().toISOString());
      const interim=temp('part-'+shot.name+'.mp4');
      await p.evaluate(shot=>seekR(shot),shot);
      const enc=spawn('ffmpeg',['-hide_banner','-nostdin','-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),
          '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-crf','15','-preset','veryfast','-threads','3','-pix_fmt','yuv420p','-video_track_timescale','24000',interim],
          {stdio:['pipe','ignore','inherit'],windowsHide:true});
      const done=once(enc,'close');
      try{
        for(let i=0;i<shot.frames;i++){
          await p.evaluate(args=>advanceR(args),{id:shot.id,dt:1000*shot.speed/fps,t:i/fps,reveal:shot.reveal});
          const img=await client.send('Page.captureScreenshot',{format:'jpeg',quality:95,fromSurface:true,optimizeForSpeed:true});
          const buf=Buffer.from(img.data,'base64');
          if([3,Math.round(shot.frames*.5),shot.frames-4].includes(i))fs.writeFileSync(temp(shot.name+'-'+String(i).padStart(3,'0')+'.jpg'),buf);
          if(!enc.stdin.write(buf))await once(enc.stdin,'drain');
        }
      }finally{enc.stdin.end();}
      if((await done)[0]!==0||errors.length)throw Error('Capture failed '+JSON.stringify(errors));
      fs.renameSync(interim,dst);
    }
    await p.close();
    fs.writeFileSync(temp('concat.txt'),cuts.map(c=>"file '"+c.name+".mp4'").join('\n'));
    run(['-v','error','-f','concat','-safe','0','-i',temp('concat.txt'),'-c','copy','-movflags','+faststart',file('picture.mp4')]);
    console.log('Picture complete',seconds);
  }finally{await browser.close()}
}

// Master from the supplied show. No browser audio or live inputs are recorded.
function mix(){
  const sr=48000,N=Math.round(seconds*sr),bus=new Float32Array(2*N),duck=new Float32Array(N);
  const input=['-f','f32le','-ar',String(sr),'-ac','2','-i','pipe:0'];
  const cache=new Map();
  const pcm=(name,filter='anull')=>{
    if(cache.has(name))return cache.get(name);
    const res=run(['-v','error','-i',name,'-af',filter,'-ac','2','-ar',String(sr),'-f','f32le','pipe:1'],
      {encoding:null,maxBuffer:76000000});
    const d=new Float32Array(res.stdout.buffer,res.stdout.byteOffset,res.stdout.length/4);
    cache.set(name,d);
    return d;
  };
  const limit=x=>Math.max(0,Math.min(1,x));
  const env=x=>.5-.5*Math.cos(Math.PI*limit(x));
  function add(a,pos,{from=0,dur=1e3,fade=.024,attack=.004,level=.15,maxPeak=.8,under=false,disco=false}={}){
    let f=Math.round(from*sr), start=Math.round(pos*sr), len=Math.min(Math.round(dur*sr),Math.floor(a.length/2)-f,N-start);
    if(len<=0)throw Error('Invalid source duration');
    let power=0,peak=0;
    for(let j=2*f;j<2*(f+len);j++){power+=a[j]**2;peak=Math.max(peak,Math.abs(a[j]))}
    const rms=Math.sqrt(power/(len*2));
    const gain=Math.min(level/rms,maxPeak/peak);
    if(under){
      for(let j=Math.max(0,start-Math.ceil(.135*sr));j<Math.min(N,start+len+Math.ceil(.27*sr));j++){
        const q=Math.min((j-start)/(.135*sr)+1,1+(start+len-j)/(.27*sr));
        duck[j]=Math.max(duck[j],env(q));
      }
    }
    for(let i=0;i<len;i++){
      const k=start+i;
      if(k<0)continue;
      let g=gain*env(i/(attack*sr))*env((len-i)/(fade*sr));
      if(disco){
        g*=1-.61*duck[k];
        const t=k/sr;
        g*=(.22+.78*env((t-4.5)/1.43))*(1-.32*env((t-36.4)/.33)*(1-env((t-40.82)/.43)));
      }
      bus[k*2]+=a[(f+i)*2]*g;
      bus[k*2+1]+=a[(f+i)*2+1]*g;
    }
    return len/sr;
  }
  const plan={},narr={};
  for(const v of ['air','cat']){
    plan[v]=JSON.parse(fs.readFileSync(path.join(dir,v+'-script.json'),'utf8'));
    narr[v]=JSON.parse(fs.readFileSync(path.join(dir,v+'-audio.json'),'utf8'));
  }
  const lines=[
    [0,.15,'cat',0,0],[6,.015,'cat',4,5],[6,2.93,'cat',4,14],
    [16,.02,'air',6,4],[24,.065,'air',24,11],[24,2.26,'cat',24,11],
    [32,.03,'cat',25,0],[32,2.23,'air',25,20],
    [40,.04,'cat',80,3],[40,2.83,'cat',80,14],
    [50,.035,'air',83,33.5],[50,2.54,'cat',83,18],
    [58,.23,'air',40,5],[62,.04,'air',43,0],
    [66,.24,'air',64,0],[74,.29,'cat',69,0],
    [84,.02,'air',70,26],[88,.045,'air',74,27],[88,2.97,'cat',74,28]
  ];
  let last=0;
  const map=[];
  for(const [n,delay,v,id,at] of lines){
    const x=narr[v][plan[v].findIndex(s=>s.id===id)].find(c=>c.at===at);
    const src=temp([v,id,at].join('-')+'.mp3');
    fs.writeFileSync(src,Buffer.from(x.src.split(',')[1],'base64'));
    const p=n*beat+delay;
    if(p<last-.035)throw Error('Dialogue overlap '+x.text+' '+(last-p));
    const length=add(pcm(src,'highpass=f=78,acompressor=threshold=0.16:ratio=2.1:attack=9:release=85'),p,
      {level:.161,maxPeak:.94,under:true,fade:.013,attack:.002});
    last=p+length;
    map.push([p.toFixed(3),last.toFixed(3),v,x.text].join(' '));
  }
  fs.writeFileSync(temp('dialogue.txt'),map.join('\n'));
  if(!fs.existsSync(file('disco.mp3')))fs.copyFileSync(path.join(dir,'festival/disco.mp3'),file('disco.mp3'));
  add(pcm(file('disco.mp3')),0,{level:.132,maxPeak:.79,attack:.2,fade:1.41,disco:true});
  const fx=(k,t,len,level,from=0,fade=.21)=>add(pcm(path.join(dir,'mix-'+k+'.mp3')),t,{from,dur:len,level,maxPeak:.39,fade});
  fx('ding',.71,.53,.029,0,.12);
  fx('sparkle',15.24*beat,2.55,.031,.18,.75);
  fx('ding',27.66*beat,.67,.037);
  fx('ding',36.11*beat,.64,.029);
  fx('ding',46*beat,.7,.033);
  fx('duel',66*beat,3.81,.045,0,.46);
  fx('car',74*beat,4.9,.056,4,.6);
  fx('sparkle',87.54*beat,2.82,.044,.16,.79);

  // Short handclaps, wooden taps, a paper fire and camera shutter. Position
  // these at the visual contact frames, using seeded noise for repeatability.
  let seed=441;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1;
  function effect(mode,duration){
    const a=new Float32Array(2*Math.ceil(duration*sr));
    let low=0,sm=0,fire=0;
    for(let j=0;j<a.length/2;j++){
      const t=j/sr,z=rand();low+=.065*(z-low);sm+=.46*(z-sm);
      const hit=(dt,decay)=>t>=dt?Math.exp(-(t-dt)*decay):0;
      let v;
      if(mode==='clap')v=(sm-low)*(hit(0,257)+hit(.008,280)+hit(.016,67)+.42*hit(.023,24));
      if(mode==='wood')v=(Math.sin(2*Math.PI*151*t)+.7*Math.sin(2*Math.PI*337*t))*hit(0,28)+sm*hit(0,94);
      if(mode==='fire'){
        if(rand()>.9991)fire=Math.abs(rand())*.55;
        v=(low+(sm-low)*fire)*(1-.52*t/duration);
        fire*=.988;
      }
      if(mode==='click')v=sm*(hit(.002,55)+hit(.081,37))+low*hit(.035,17);
      a[j*2]=v; a[j*2+1]=v*(.91+.13*rand());
    }
    return a;
  }
  const clap=(t,level)=>add(effect('clap',.16),t,{level,maxPeak:.53,attack:.0005});
  const tap=(t,level)=>add(effect('wood',.2),t,{level,maxPeak:.52,attack:.001});
  clap(6*beat+1.79,.06);clap(6*beat+2.055,.07);
  add(effect('fire',2.43),6*beat+2.05,{level:.047,attack:.22,fade:.56,maxPeak:.42});
  for(const n of [24,32,46,58,62,87.18])add(effect('click',.2),n*beat,{level:.045,maxPeak:.41});
  [1,1,2,2,1,2,1,3].forEach((id,i)=>{
    const t=(50+i)*beat;
    if(id&1)clap(t,.06);
    if(id&2)tap(t,.058);
  });
  const raw=Buffer.from(bus.buffer);
  const meter=(src,bytes)=>{
    const pass=run([...src,'-af','loudnorm=I=-15:TP=-1.7:LRA=9:print_format=json','-f','null','-'],{input:bytes});
    const s=pass.stderr;
    return JSON.parse(s.slice(s.lastIndexOf('{'),s.lastIndexOf('}')+1));
  };
  const m=meter(input,raw);
  const norm='loudnorm=I=-15:TP=-1.7:LRA=9:measured_I='+m.input_i+':measured_TP='+m.input_tp+':measured_LRA='+m.input_lra+
     ':measured_thresh='+m.input_thresh+':offset='+m.target_offset+':linear=true,aresample=48000';
  run(['-v','error',...input,'-af',norm,'-ar','48000','-c:a','pcm_s24le',temp('master.wav')],{input:raw});
  run(['-v','error','-i',file('picture.mp4'),'-i',temp('master.wav'),'-map','0:v:0','-map','1:a:0',
    '-t',String(seconds),'-c:v','copy','-c:a','aac','-b:a','224k','-ar','48000','-movflags','+faststart','-map_metadata','-1',file('mp4')]);
  const measured=meter(['-i',file('mp4'),'-vn']);
  console.log('Master',measured);
  fs.writeFileSync(temp('loudness.json'),JSON.stringify(measured,null,2));
}
async function main(){
  if(!process.argv.includes('--mix'))await picture();
  if(!process.argv.includes('--picture'))mix();
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)});
