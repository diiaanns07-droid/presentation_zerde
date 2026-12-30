'use strict'
const fs=require('fs'),assert=require('assert'),canvas=require('@napi-rs/canvas')
const file=fs.readFileSync('outputs/Zerde_2026.html','utf8')
const text=file.split('id="data">')[1].split('</script>')[0],json=JSON.parse(text)
const script=file.split('<script>')[1].split('</script>')[0]
const list=json.scenes,errors=[],starts=[],durations=[],images=Object.keys(json.images)
assert.equal(list.length,64);assert.equal(images.filter(k=>/^W\d\d$/.test(k)).length,31)
for(let k of images){assert(Buffer.from(json.images[k],'base64').equals(fs.readFileSync('work/img/'+k+'.jpg')),k)}
for(let k in json.sound)assert(Buffer.from(json.sound[k],'base64').equals(fs.readFileSync('work/snd/'+k+'.mp3')))
assert(Buffer.from(json.fire,'base64').equals(fs.readFileSync('work/fire.mp4')))
assert(!images.some(k=>['family2','family','group','team','building'].includes(k)))
assert(list.every(s=>s.b.every((b,j)=>b.at<s.len&&(!j||s.b[j-1].at<b.at)&&b.pic.split(' ').every(k=>!k||images.includes(k)))))
console.log('byte validation',images.length,'images',Object.keys(json.sound).length,'audio and fire OK')
let now=10000,loop,ev={},pending=[],after=[]
let objects={projection:canvas.createCanvas(640,360),data:{textContent:text}}
const stub=()=>({hidden:true,style:{},load(){},play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},addEventListener(){},readyState:0})
const doc={getElementById:k=>objects[k]??=stub(),addEventListener:(k,l)=>ev[k]=l,createElement:()=>canvas.createCanvas(1,1)}
function IMG(){
 let im=new canvas.Image()
 Object.defineProperty(im,'decoding',{set(){}})
 return im
}
class AudioAPI{
 get currentTime(){return now/1000}
 resume(){this.state='running'} suspend(){this.state='suspended'}
 decodeAudioData(ab){return Promise.resolve({duration:123,bytes:ab.byteLength})}
 createGain(){return {connect(){},gain:{value:0,linearRampToValueAtTime(){},setValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}}}}
 createBufferSource(){return {connect(){},start(start){starts.push([now/1e3,start,this.buffer.bytes]);},stop(){}}}
}
const clock={now:()=>now}
const compiled=new Function('document','Image','AudioContext','performance','requestAnimationFrame','addEventListener','setTimeout','clearTimeout','console',script)
compiled(doc,IMG,AudioAPI,clock,f=>loop=f,(k,fn)=>ev[k]=fn,f=>{after.push(f)},()=>{},{error:e=>errors.push(String(e)),warn:e=>errors.push(String(e))})
async function step(seconds){
 now+=seconds*1000;loop()
 for(let i=0;i<5;i++)await new Promise(setImmediate)
 while(after.length)after.shift()()
}
const key=k=>ev.keydown({code:k,preventDefault(){}})
async function waitPage(n){
 let count=0
 while(!objects.position.textContent?.startsWith(n+' / ')){
  await new Promise(r=>setTimeout(r,5));await step(0);count++
  if(count>1400||errors.length)throw Error('missing '+n+' '+objects.position.textContent+' '+JSON.stringify(errors))
 }
}
const snap=k=>fs.writeFileSync('work/test_'+k+'.jpg',objects.projection.toBuffer('image/jpeg',90))
;(async()=>{
 await step(.6);key('Home');await waitPage(1);await step(.6)
 for(let i=0;i<list.length;i++){
  let s=list[i];await waitPage(i+1)
  if(s.id==='r4'){await step(240);assert.equal(starts.length,0);assert(objects.position.textContent.startsWith('4 /'))}
  if(s.id==='ad'||s.id==='burn'){await step(1);key('Space');await step(.1);assert(objects.position.textContent.startsWith((i+1)+' /'))}
  await step(.5)
  for(let b of s.b){await step(.8)}
  await step(s.len+.12)
  let prevFrame=Buffer.from(objects.projection.data());await step(.75);if(['title','last','new','wait','almaty'].includes(s.id))assert(!prevFrame.equals(objects.projection.data()),'frozen hold '+s.id)
  if(['kl','ad','last','help','welcome','bayan','keys','photo','passport','school'].includes(s.id))snap(s.id)
  if(i<list.length-1){key('PageDown');key('PageDown');await step(0)}
 }
 await step(1);key('ArrowLeft');await step(.01);await waitPage(63)
 key('KeyP');await step(15);assert(!objects.pause.hidden);key('KeyP');await step(1)
 key('Home');await step(.03);await waitPage(1)
 key('KeyA')
 for(let i=0;i<list.length;i++){await waitPage(i+1);await step(1);await step(list[i].len-.98);await step(.01)}
 await step(1);key('Digit8');await step(0);await waitPage(59);await step(14.5);snap('advert');key('End');await step(0);await waitPage(64);await step(7.2);snap('postcard')
 assert(!errors.length,JSON.stringify(errors))
 console.log('manual + auto',list.length,'time controls OK. virtual audio starts',starts.length,'errors',errors)
})().catch(e=>{console.error(e);process.exitCode=1})
