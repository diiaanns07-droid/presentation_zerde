'use strict';
// node work/capture.cjs --test both   (two 46-second pilots)
// node work/capture.cjs --full both   (air, then cat)
// All input is confined to a single private headless page at a time.
const fs=require('node:fs'), path=require('node:path'),{pathToFileURL}=require('node:url');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
function packageFor(name){
  try{return require(name)}catch{
    const file=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/selected-framework');
    const root=fs.readFileSync(file,'utf8').trim();
    return require(path.join(root,'dependencies/node/node_modules',name));
  }
}
const {chromium}=packageFor('playwright');
const dir=__dirname, sr=48000, fps=30, width=1280, height=720;
const [mode,which,duration]=process.argv.slice(2);
const test=mode==='--test',pilot=duration===undefined?46:Number(duration);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function timed(task,ms,label){
  let timer;
  try{return await Promise.race([task,new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error(label)),ms)})])}
  finally{clearTimeout(timer)}
}
const median=v=>v.length?[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)]:0;
const short=n=>Number(n.toFixed(3));
const title=(v,part)=>path.join(dir,'capture.'+v+(test?'.test':'')+'.'+part);
const log=(...a)=>console.log(new Date().toISOString(),...a);
const sampleCode=`
class PageOnlyOutput extends AudioWorkletProcessor {
  constructor(){
    super();
    this.chunk=new Int16Array(8192*2);
    this.fill=0;
  }
  process(inputs){
    const tracks=inputs[0], l=tracks[0],r=tracks[1]||l;
    if(!this.fill)this.start=currentFrame;
    for(let j=0;j<128;j++){
      this.chunk[this.fill++]=l?Math.round(32767*Math.min(1,Math.max(-1,l[j]))):0;
      this.chunk[this.fill++]=r?Math.round(32767*Math.min(1,Math.max(-1,r[j]))):0;
    }
    if(this.fill===this.chunk.length){
      const block=this.chunk.buffer;
      this.port.postMessage({first:this.start,block},[block]);
      this.chunk=new Int16Array(8192*2);this.fill=0;
    }
    // The node's output buffer stays zero. No programme audio goes to a speaker.
    return true;
  }
}
registerProcessor('page-only-pcm',PageOnlyOutput);`;

async function arm({sampleCode,sr}){
  if(started||!document.querySelector('#lobby .launch'))throw Error('Expected the programme lobby');
  // On Windows the 10 ms AudioWorklet period can miss the system's 15.6 ms
  // scheduler tick with a silent sink. Give the renderer some headroom.
  const c=new AudioContext({sampleRate:sr,latencyHint:.050,sinkId:{type:'none'}});
  if(c.sampleRate!==sr)throw Error('Unexpected audio sample rate');
  audioCtx=c;
  buffer=c.createBuffer(1,Math.round(sr*1.5),sr);
  const noise=buffer.getChannelData(0);
  for(let j=0;j<noise.length;j++)noise[j]=Math.random()*2-1;
  let limiter;
  const factory=c.createDynamicsCompressor.bind(c);
  c.createDynamicsCompressor=()=>{limiter=factory();return limiter};
  try{NightSound.setup()}finally{delete c.createDynamicsCompressor}
  if(!limiter||!showMaster||!audioLinked)throw Error('Programme limiter missing');
  limiter.disconnect();
  await c.audioWorklet.addModule('data:text/javascript;charset=utf8;base64,'+btoa(sampleCode));
  const tap=new AudioWorkletNode(c,'page-only-pcm',{channelCount:2,channelCountMode:'explicit',numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]});
  window.captureTap=tap;
  tap.port.onmessage=e=>{
    const u=new Uint8Array(e.data.block);
    let text='';
    for(let j=0;j<u.length;j+=8192)text+=String.fromCharCode(...u.subarray(j,j+8192));
    window.saveShowPcm(e.data.first,btoa(text));
  };
  limiter.connect(tap);tap.connect(c.destination);
  await c.resume(); await document.fonts.ready;
  const style=document.createElement('style');
  style.textContent='#lobby{visibility:hidden!important} body,#stage,#stage *{cursor:none!important}';
  document.head.append(style);
  // Build the page's actual 3D scene and compile the shaders while the
  // curtain is closed. Hold the animation at frame zero until ZGlobe.start.
  const el=document.querySelector('.globe3d');
  let globe=window.ZGlobe;
  if(globe&&el&&!globe.prepare){
    let tick,began=0,origin=0;
    const tag='/* Winter at Zerde.',end='window.ZGlobe={start,stop,pulse};';
    const script=[...document.scripts].find(e=>e.textContent.includes(tag))?.textContent||'';
    const i=script.indexOf(tag),j=script.indexOf('})();',script.indexOf(end,i));
    if(i<0||j<i)throw Error('Globe source not found');
    const schedule=f=>{
      if(!origin){tick=f;began=TVClock.now();return 0}
      return TVClock.frame(t=>f(began+Math.max(0,t-origin)));
    };
    // The page wraps this module in a closure with its own animation timer.
    // Reuse it intact, passing a timer that can be held at the very first frame.
    new Function('performance','requestAnimationFrame','cancelAnimationFrame',script.slice(i,j+5))(TVClock,schedule,TVClock.stop);
    globe=window.ZGlobe;
    const start=globe.start;
    start(el);
    if(!tick)throw Error('Cannot prepare globe');
    globe.start=target=>{
      globe.start=start;
      if(target!==el||!el.querySelector('canvas'))return start(target);
      origin=TVClock.now();tick(began);
    };
  }
  window.captureState=(adjustMs=0)=>{
    // Track cumulative drift only if it exceeds a whole audio render period.
    // Corrections stay below one video frame and never change the audio rate.
    if(started&&!autoDone&&adjustMs)markTime+=Math.min(20,Math.max(-20,adjustMs));
    return {
    at:performance.now(),clock:c.currentTime,scene:info().orig,absolute:info().sec+pos(),autoDone,
    started,paused,mode:c.state,volume:showMaster.gain.value,muted,
    width:stage.clientWidth,height:stage.clientHeight
  }};
  return {total,variant,source:location.protocol,live:started,sampleRate:c.sampleRate};
}

function launchShow(){
  const control=document.querySelector('#lobby .launch');
  if(!control||started)throw Error('Unexpected initial state');
  control.click();
  const s=captureState();
  if(!started||!autoRun||s.scene!==0||muted||paused||s.mode!=='running'||!foyer.hidden)
    throw Error('Launch failed '+JSON.stringify(s));
  return {origin:performance.timeOrigin,wall:wallStart,audio:s.clock-(s.at-wallStart)/1000,first:s};
}
function makeWriter(dst){
  const proc=spawn('ffmpeg',['-hide_banner','-nostdin','-y','-loglevel','error',
    '-thread_queue_size','96','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
    '-thread_queue_size','128','-f','s16le','-ar',String(sr),'-ac','2','-i','pipe:3',
    '-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','veryfast','-threads','4',
    '-pix_fmt','yuv420p','-crf','16','-maxrate','4600k','-bufsize','9200k','-g',String(2*fps),
    '-af','loudnorm=I=-15.5:TP=-1.7:LRA=10,aresample=48000','-c:a','aac','-b:a','192k',
    '-ar',String(sr),'-movflags','+faststart','-map_metadata','-1',dst],
    {windowsHide:true,stdio:['pipe','ignore','pipe','pipe']});
  const audio=proc.stdio[3],video=proc.stdin;
  let error='',done=false;
  proc.stderr.on('data',data=>{error=(error+data).slice(-2200)});
  for(const pipe of [audio,video])pipe.on('error',e=>{error+=String(e)});
  const result=once(proc,'close').then(([code])=>{done=true;return code});
  return {audio,video,check(){
    if(done||error)throw Error('Video encoder stopped '+error);
    if(audio.writableLength>8000000||video.writableLength>180000000)throw Error('Video encoder is behind real time');
  },async close(){audio.end();video.end();const status=await result;if(status||error)throw Error('Encoding failed '+status+' '+error)}};
}

async function capture(v){
  const src=path.join(dir,v+'.html'),url=pathToFileURL(src).href,dst=title(v,'mp4');
  const partial=title(v,'recording.mp4'),report=title(v,'json');
  if(!test&&(fs.existsSync(dst)||fs.existsSync(partial)))throw Error('Recording already exists for '+v);
  const notes={variant:v,mode,width,height,fps,sr,sourceBytes:fs.statSync(src).size,scenes:[],periods:[],offline:true,stalls:[],corrections:0};
  let browser,writer,client,page,active=true,armed=false,base=null,errors=[],bad=false;
  let videoN=0,audioN=0,targetV=0,targetA=0,firstAudio=0,frames=[],last=null,raw=0,kept=0;
  let pollN=0,lastKept=-1,maxGap=0,lastVideoTs=0,maxSlip=0,packet=-1,firstVisual=0,adjustMs=0;
  const anchors=[],pendingAudio=[],gaps=[],shiftHistory=[],sceneHistory=[],sceneWindow=[];
  const receive=(start,b64)=>{
    if(!active)return;
    if(!base){pendingAudio.push([start,b64]);return}
    if(audioN>=targetA)return;
    const buf=Buffer.from(b64,'base64');
    // A change of Windows audio device can repeat one 128-frame Web Audio quantum.
    // Drop only the overlap and retain its sample numbers in the recording report.
    if(packet!==-1&&packet!==start){
      const duplicates=packet-start;
      if(duplicates>0&&duplicates<=256){
        (notes.repeatedSamples??=[]).push({start,duplicates});
        log(v,'overlapping audio samples omitted',start,duplicates);
      }else errors.push('Audio discontinuity at '+start+' (expected '+packet+')');
    }
    packet=start+buf.length/4;
    if(packet<=firstAudio)return;
    const offset=Math.max(0,firstAudio+audioN-start);
    if(start+offset!==firstAudio+audioN){errors.push('Unexpected sample start at '+start);return}
    const size=Math.min(targetA-audioN,buf.length/4-offset);
    writer.audio.write(buf.subarray(offset*4,(offset+size)*4));
    audioN+=size;
  };
  // A screencast frame carries Chrome's own compositor timestamp. Use audio
  // sample positions as the master clock. Hold a frame only until its successor.
  const renderUntil=(seconds,offset)=>{
    const goal=Math.min(targetV,Math.max(0,Math.floor(seconds*fps)));
    while(videoN<goal){
      const t=(videoN+.5)/fps-offset;
      while(frames.length&&frames[0].t<=t){last=frames.shift()}
      if(!last&&frames.length)last=frames.shift();
      if(!last)break;
      if(lastKept!==last.t){lastKept=last.t;kept++}
      writer.video.write(last.data);videoN++;
    }
  };
  try{
    browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
      args:['--no-first-run','--mute-audio','--disable-sync','--disable-background-networking','--disable-background-mode',
        '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
        '--autoplay-policy=no-user-gesture-required','--enable-unsafe-swiftshader']});
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,permissions:[],serviceWorkers:'block',offline:true});
    await context.route('**/*',route=>{const u=route.request().url();return (u===url||u.startsWith('blob:null/')||u.startsWith('data:'))?route.continue():route.abort()});
    page=await context.newPage();
    page.on('pageerror',e=>{if(active)errors.push(String(e))});
    page.on('crash',()=>errors.push('Page crashed'));
    await page.exposeBinding('saveShowPcm',(_,frame,b64)=>receive(frame,b64));
    await page.goto(url,{waitUntil:'load',timeout:70000});
    const s=await page.evaluate(arm,{sampleCode,sr});
    if(s.source!=='file:'||s.variant!==v||s.live||!s.total)throw Error('Bad input programme '+JSON.stringify(s));
    const seconds=test?pilot:s.total;
    targetV=Math.round(seconds*fps);targetA=Math.round(targetV*sr/fps);
    notes.seconds=seconds;notes.fullLength=s.total;
    writer=makeWriter(partial);
    client=await context.newCDPSession(page);
    client.on('Page.screencastFrame',({data,metadata,sessionId})=>{
      client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
      if(!active)return;
      if(!armed||!base){last={t:0,data:Buffer.from(data,'base64')};return}
      const t=metadata.timestamp-base.start;
      if(!Number.isFinite(t)||Math.abs(t)>s.total+90){errors.push('Invalid compositor timestamp '+t);return}
      if(t<0||t<lastVideoTs)return;
      if(!raw)firstVisual=t;
      const gap=t-lastVideoTs;
      maxGap=Math.max(maxGap,gap);if(gap>0)gaps.push(gap);
      raw++;lastVideoTs=t;
      frames.push({t,data:Buffer.from(data,'base64')});
    });
    await client.send('Page.startScreencast',{format:'jpeg',quality:93,maxWidth:width,maxHeight:height,everyNthFrame:1});
    await sleep(750);
    if(!last){const initial=await client.send('Page.captureScreenshot',{format:'jpeg',quality:93});last={t:0,data:Buffer.from(initial.data,'base64')}}
    if(pendingAudio.length<2)throw Error('The page did not deliver PCM preroll');
    base=await page.evaluate(launchShow);
    base.start=(base.origin+base.wall)/1000; firstAudio=Math.round(base.audio*sr);
    armed=true;
    for(const a of pendingAudio)receive(...a);pendingAudio.length=0;
    notes.start=base;
    log(v,'start',seconds,'s',s.sampleRate,'Hz',base.first.mode);
    let period=0,oldRaw=0,oldKeep=0,seen=-1,lastWall=0;
    const launched=Date.now();
    while(true){
      await sleep(182);
      const curr=await timed(page.evaluate(delta=>captureState(delta),adjustMs),10000,'No response from headless page for 10 seconds');
      if(adjustMs)notes.corrections++;
      if(!curr.started||curr.paused||curr.muted||curr.mode!=='running'||curr.width!==width||curr.height!==height)
        throw Error('Playback interrupted '+JSON.stringify(curr));
      const wall=(curr.at-base.wall)/1000,a=curr.clock-firstAudio/sr,slip=a-wall;
      if(wall-lastWall>.65){
        const stall={orig:curr.scene,wall:short(wall),delay:short(wall-lastWall)};
        notes.stalls.push(stall);log(v,'delayed page response',stall);
      }
      lastWall=wall;
      anchors.push(slip);if(anchors.length>9)anchors.shift();
      const offset=median(anchors);
      maxSlip=Math.max(maxSlip,Math.abs(slip));shiftHistory.push(slip);
      const phase=curr.absolute-a;
      sceneWindow.push(phase);if(sceneWindow.length>5)sceneWindow.shift();
      sceneHistory.push(phase);
      const trend=median(sceneWindow);
      adjustMs=Math.abs(trend)>.055&&Math.abs(phase)>.025&&Math.sign(trend)===Math.sign(phase)?1000*trend:0;
      if(Math.abs(trend)>1)throw Error('Excessive drift between the page and audio: '+short(trend)+'s');
      if(curr.scene!==seen){
        seen=curr.scene;notes.scenes.push({orig:seen,wall:short(wall),audio:short(a),position:short(curr.absolute)});
      }
      renderUntil(a-.24,offset);
      if(wall-period>=5){
        const span=wall-period;
        const row=[short(wall),short((raw-oldRaw)/span),short((kept-oldKeep)/span),short(1000*offset)];
        notes.periods.push(row);oldRaw=raw;oldKeep=kept;period=wall;
        if(test||pollN%6===0)log(v,'s, compositor FPS, retained FPS, skew ms',row);
        pollN++;
      }
      writer.check();
      if(errors.length)throw Error(errors.slice(0,4).join(' | '));
      if(!raw&&wall>9)throw Error('No composited frames');
      if(!audioN&&wall>2.5)throw Error('No page sound');
      if((Date.now()-launched)/1000>seconds+30)throw Error('Clock stalled');
      if(a>=targetA/sr+.32&&audioN===targetA){
        if(!test&&!curr.autoDone&&curr.absolute<s.total-.03)throw Error('Programme ended early');
        renderUntil(targetV/fps+.05,offset);break;
      }
    }
    active=false;
    await client.send('Page.stopScreencast');
    await page.evaluate(async()=>{captureTap.port.onmessage=null;await audioCtx.close()});
    await page.close();await context.close();
    await writer.close();writer=null;
    if(videoN!==targetV||audioN!==targetA)throw Error('Incomplete media');
    const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,duration,start_time,nb_frames,r_frame_rate,sample_rate,channels','-of','json',partial],{windowsHide:true,encoding:'utf8'});
    if(probe.status!==0)throw Error(probe.stderr);
    const streams=JSON.parse(probe.stdout).streams,[vid,aud]=streams;
    if(vid.codec_name!=='h264'||aud.codec_name!=='aac'||vid.width!==width||vid.height!==height||+vid.nb_frames!==videoN||Math.abs(+vid.duration-(+aud.duration))>.03)throw Error('Media mismatch '+probe.stdout);
    Object.assign(notes,{streams,videoN,audioN,raw,kept,firstVisual:short(firstVisual),maxGap:short(maxGap),
      maxClockSlipMs:short(1000*maxSlip),clockSlipMs:short(1000*median(shiftHistory)),medianGapMs:short(1000*median(gaps)),
      maxSceneSlipMs:short(1000*Math.max(...sceneHistory.map(Math.abs))),sceneSlipMs:short(1000*median(sceneHistory)),
      typicalCompositorFps:short(1/median(gaps)),retainedFps:short(kept/seconds),bytes:fs.statSync(partial).size});
    fs.writeFileSync(report,JSON.stringify(notes,null,2));
    fs.renameSync(partial,dst);
    log(v,'complete',dst,'clock slip',notes.clockSlipMs,'ms, first frame',notes.firstVisual,'s, retained FPS',notes.retainedFps);
  }finally{
    active=false;
    if(page&&!page.isClosed())await timed(page.close(),4000,'Page close timeout').catch(()=>{});
    if(writer)await timed(writer.close(),12000,'Encoder close timeout').catch(()=>{});
    if(browser)await Promise.race([browser.close().catch(()=>{}),sleep(9000)]);
  }
}
async function main(){
  if(!['--test','--full'].includes(mode)||!['both','air','cat'].includes(which)||(!test&&duration!==undefined)||
    (test&&(!Number.isInteger(pilot)||pilot<35||pilot>60)))throw Error('Usage: node work/capture.cjs --test both [35..60] or --full both');
  for(const v of which==='both'?['air','cat']:[which])await capture(v);
}
main().then(()=>process.exit(0),err=>{console.error(String(err.stack||err).slice(0,1500));process.exit(1)});
