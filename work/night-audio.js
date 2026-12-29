// All source files and speech cues live inside the standalone document.
let musicBus, showMaster, voiceBus, sfxBus, audioLinked=false
const NightSound=(()=>{
 const cache=new Map(),decoded=new Map()
 let scene=-1,attempt=0,voiceNow=null,which=-1,clipNow=null,checking=false,hasText=false,changed=false
 const cap=document.createElement('div');cap.className='spoken-line';cap.setAttribute('aria-live','off');stage.appendChild(cap)
 const meter=document.createElement('div');meter.className='levelmeter';stage.appendChild(meter)
 let hideVol=0
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 function setup(){
  if(audioLinked||!audioCtx)return
  const c=audioCtx
  const limiter=c.createDynamicsCompressor()
  limiter.threshold.value=-4;limiter.knee.value=5;limiter.ratio.value=10
  limiter.attack.value=.003;limiter.release.value=.18
  showMaster=c.createGain();voiceBus=c.createGain();musicBus=c.createGain();sfxBus=c.createGain()
  showMaster.gain.value=muted?0:stageVol
  voiceBus.gain.value=1.06
  voiceBus.connect(showMaster);musicBus.connect(showMaster);sfxBus.connect(showMaster)
  showMaster.connect(limiter);limiter.connect(c.destination)
  for(const [name,a] of Object.entries(players)){
    try{c.createMediaElementSource(a).connect(name==='ding'?sfxBus:musicBus)}catch{}
  }
  audioLinked=true
 }
 function vol(delta=0,show=true){
  stageVol=clamp(stageVol+delta,.05,1)
  if(delta&&muted)soundtoggle()
  if(audioLinked)showMaster.gain.setTargetAtTime(muted?0:stageVol,audioCtx.currentTime,.025)
  if(show){meter.textContent=muted?'Звук выключен':'Звук  '+Math.round(stageVol*100)+' %';meter.classList.add('pop');clearTimeout(hideVol);hideVol=setTimeout(()=>meter.classList.remove('pop'),1150)}
 }
 function duck(flag){
  if(!musicBus)return
  musicBus.gain.setTargetAtTime(flag?.23:1,audioCtx.currentTime,flag?.038:.24)
 }
 function decode(clip){
  if(!clip||!audioCtx)return
  if(cache.has(clip))return cache.get(clip)
  const b=atob(clip.src.split(',').pop()),u=new Uint8Array(b.length)
  for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i)
  const p=audioCtx.decodeAudioData(u.buffer).then(pcm=>{if(cache.has(clip))decoded.set(clip,pcm);return pcm}).catch(()=>null);cache.set(clip,p)
  while(cache.size>24){const oldest=cache.keys().next().value;cache.delete(oldest);decoded.delete(oldest)}
  return p
 }
 function stop(){
  attempt++;if(voiceNow){voiceNow.onended=null;try{voiceNow.stop()}catch{};voiceNow.disconnect();voiceNow=null}
  duck(false);clipNow=null;checking=false;cap.classList.remove('up')
 }
 function caption(){
   if(!clipNow||!hasText||checking){cap.classList.remove('up');return}
   cap.textContent=clipNow.text;cap.classList.add('up')
 }
 async function voice(clip,isCheck=false){
  stop();if(!clip||!audioCtx)return
  const id=attempt;checking=isCheck;clipNow=clip;caption();duck(true)
  // Start a warmed line on the audio thread before synchronous drawing of the incoming scene.
  const pcm=decoded.get(clip)||await decode(clip)
  if(id!==attempt)return
  if(!pcm){duck(false);hasText=true;caption();return}
  const b=audioCtx.createBufferSource();b.buffer=pcm;b.connect(voiceBus)
  voiceNow=b;b.onended=()=>{if(attempt===id)stop()}
  const offset=isCheck?0:Math.max(0,pos()-clip.at)
  if(offset>=pcm.duration){stop();return}
  b.start(0,offset<.095?0:offset)
 }
 function update(){
  if(!started||paused||!narration.length)return
  if(scene!==now){scene=now;which=-1}
  const items=narration[scene]||[],at=pos()
  let ix=-1
  for(let i=0;i<items.length;i++)if(items[i].at<=at+.015)ix=i
  const item=items[ix]
  if(which!==ix){
    which=ix
    if(item&&at<item.at+item.dur)voice(item);else stop()
    decode(items[ix+1]||narration[scene+1]?.[0])
  }else if(clipNow&&item&&at>item.at+item.dur+.17)stop()
 }
 function enter(){
  if(!started||!audioCtx)return
  stop();scene=-1;which=-1;update()
  if(narration.length){for(const c of (narration[now]||[]).slice(0,3))decode(c);decode(narration[now+1]?.[0])}
 }
 function leave(){scene=-1;which=-1;stop()}
 function check(){
  audioStart()
  if(muted)soundtoggle()
  if(checking){stop();return}
  play('ding',.67,false)
  if(preflight.src)voice(preflight,true)
 }
 function cc(){if(!narration.length)return;hasText=!hasText;changed=true;caption();const toggle=document.getElementById('subkey');if(toggle){toggle.setAttribute('aria-pressed',String(hasText));toggle.firstChild.textContent=hasText?'✓':'K'}say(hasText?'Субтитры включены':'Субтитры выключены')}
 return {update,enter,leave,setup,vol,check,cc}
})()
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||/SELECT|INPUT|TEXTAREA/.test(e.target?.tagName||''))return
 if(e.code==='KeyK'&&!e.repeat)NightSound.cc()
 if(['Equal','NumpadAdd','Minus','NumpadSubtract'].includes(e.code)){e.preventDefault();NightSound.vol(/Equal|Add/.test(e.code)?.05:-.05)}
})
