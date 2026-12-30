'use strict'
const fs=require('fs'),assert=require('assert'),canvas=require('@napi-rs/canvas')
const file=fs.readFileSync('outputs/Zerde_5plus5.html','utf8')
const text=file.split('id="data">')[1].split('</script>')[0],json=JSON.parse(text)
const script=file.split('<script>')[1].split('</script>')[0]
const list=json.scenes,errors=[],starts=[],durations=[],images=Object.keys(json.images)
assert.equal(list.length,133);assert.equal(images.filter(k=>/^W\d\d$/.test(k)).length,31)
for(let k of images){assert(Buffer.from(json.images[k],'base64').equals(fs.readFileSync('work/img/'+k+'.jpg')),k)}
for(let k in json.sound)assert(Buffer.from(json.sound[k],'base64').equals(fs.readFileSync('work/snd/'+k+'.mp3')))
assert(Buffer.from(json.fire,'base64').equals(fs.readFileSync('work/fire.mp4')))
assert(new Set(list.slice(33).map(s=>s.b[0].pic)).size===100)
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
 const loc=()=>Number(objects.position.textContent.split(' / ')[0])
 await step(400);assert.equal(loc(),1);assert.equal(starts.length,0)
 key('PageDown');key('PageDown');await step(.5);assert.equal(loc(),2)
 key('ArrowRight');await step(.5);assert.equal(loc(),3)
 key('PageDown');await step(.5);assert.equal(loc(),4);assert.equal(starts.length,0)
 key('PageDown');await waitPage(5);await step(1.2);key('PageDown');await step(.1);assert.equal(loc(),5)
 await step(6.2);key('PageDown');await waitPage(6);assert(starts.length>0)
 key('Digit8');await waitPage(32);await step(4);key('PageDown');await step(.3);assert.equal(loc(),32)
 key('Digit9');await waitPage(34);await step(.5);let before=starts.length
 key('PageDown');await waitPage(35);await step(.6);key('PageUp');await waitPage(34);await step(.5)
 await step(2.48);assert.equal(loc(),34);await step(.04);await waitPage(35)
 assert.equal(starts.length,before)
 key('KeyP');let cur=loc();await step(30);assert.equal(loc(),cur);key('KeyP')
 key('Home');await waitPage(1);await step(.6);key('KeyA')
 const zero=now;let ticks=0
 for(let i=0;i<list.length;i++){
  let s=list[i];await waitPage(i+1)
  assert(Math.abs((now-zero)*.001-s.start)<.3,JSON.stringify([s.id,now,zero,s.start]))
  await step(.24);await step(.56)
  if(i===4)assert(!objects.flame.paused)
  if(i===33)assert(Math.abs((now-zero)/1000-300.8)<.1)
  if(i>=33)assert(s.len===3&&s.b[0].style==='album')
  if(i===5||i===33||i===97||i===132)snap('sample'+i)
  if(i===6||i===32||i===93){let a=Buffer.from(objects.projection.data());await step(.38);assert(!a.equals(objects.projection.data()),'motion '+s.id)}
  await step(s.start+s.len+.008-(now-zero)/1000)
  ticks++
 }
 assert.equal(loc(),133);assert(Math.abs(now-zero-600000)<30)
 await step(15);assert.equal(loc(),133)
 key('PageUp');await waitPage(132);await step(.5);key('PageDown');await waitPage(133)
 console.log('Clicker, fire, audio, repeat guard, pause and 3s album verified',ticks,'total',600, 'sources', starts.length, 'problems',errors)
 assert(!errors.length)
})().catch(e=>{console.error(e);process.exit(1)})
