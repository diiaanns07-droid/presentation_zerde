// J. Pierpont, Jingle, Bells, arr. Henry S. Sawyer (1911).
// Public domain songbook Songs of Service (New York, 1918), no. 139 p. 226
// https://hymnary.org/hymn/SoS1918/139
// Instrumental performance of both endings of that refrain. Multitrack procedural instruments.
// Run node work/festival/score/bells.cjs. No recorded music, samples or external instruments.
'use strict'
const fs=require('fs'),{spawnSync}=require('child_process'),path=require('path')
process.chdir(__dirname)
const sr=48000,bpm=128,B=60/bpm,bar=4*B,seconds=16*bar,N=Math.round(seconds*sr)
const stereo=()=>[new Float32Array(N),new Float32Array(N)]
const mix=stereo(),dry=stereo(),send=stereo(),verb=stereo()
const TAU=2*Math.PI,phi=m=>TAU*440*2**((m-69)/12),sin=Math.sin,exp=Math.exp
let seed=1918139
function unit(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const rand=()=>unit()*2-1
function play(pos,len,pan,volume,fx,synth,isDry=false){
 let [l,r]=isDry?dry:mix
 let st=Math.round(pos*B*sr)+N
 const vl=volume*Math.sqrt(.5-pan*.5),vr=volume*Math.sqrt(.5+pan*.5)
 let count=Math.floor(len*sr)
 for(let i=0;i<count;i++){
   let t=i/sr,u=(st+i)%N
   const x=synth(t,i)*Math.min(1,(count-i)/260)
   l[u]+=x*vl;r[u]+=x*vr
   if(fx>0){send[0][u]+=x*vl*fx;send[1][u]+=x*vr*fx}
 }
}
function sparkle(p,n,vel,pan){
 const w=phi(n),v=rand()*.17
 play(p,1.4,pan,.064*vel,.42,t=>{
   let s=sin(w*t+v)+.42*sin(w*2.008*t+.1)*exp(-6*t)+.28*sin(w*4.021*t)*exp(-9*t)+.39*sin(w*2.703*t)*exp(-13*t)+.08*sin(w*5.41*t)
   return s*Math.min(1,t*900)*exp(-4.3*t)
 })
}
function lead(p,n,length,vel){
 const w=phi(n),d=length*B*.84
 play(p,d+.38,0,.149*vel,.19,t=>{
   let tone=sin(w*t+(.21+1.12*exp(-13*t))*sin(2*w*t))+.33*sin(2.006*w*t)+.13*sin(3*w*t)+.18*sin(.998*w*t)
   return tone*Math.min(1,t*230)*(.44+.56*exp(-7*t))*exp(-19*Math.max(0,t-d))
 })
 sparkle(p+.009,n+12,vel*(p<32?.81:1),p%2===0?-.21:.32)
 if(p>=32){
  const dur=d*.88
  for(const k of [-1,1])play(p+.023,dur+.105,k*.44,.042*vel,.23,t=>{
    let a=w*1.004**k*t+.09*sin(29*t),s=0
    for(let j=1;j<=6;j++)s+=sin(j*a)/j**1.17
    return s*Math.min(1,t*67)*exp(-20*Math.max(0,t-dur))
  })
 }
}
// Notated eighths are performed as one pulse here; the written sixteenths take a half pulse.
const common=[[71,1],[71,1],[71,2],[71,1],[71,1],[71,2],[71,1],[74,1],[67,1.5],[69,.5],[71,4],
 [72,1],[72,1],[72,1.5],[72,.5],[72,1],[71,1],[71,1]]
const ends=[[[71,.5],[71,.5],[71,1],[69,1],[69,1],[67,1],[69,1],[74,3]],
            [[71,.5],[71,.5],[74,1],[74,1],[72,1],[69,1],[67,4]]]
for(const [take,end] of ends.entries()){
 let beat=take*32
 for(const [note,len] of [...common,...end]){lead(beat,note,len,len<1?.77:beat%4===0?1:.92);beat+=len}
 if(beat!==(take+1)*32)throw Error('Phrase duration')
}
const chords={
 G:[43,50,55,59,62,67],C:[36,43,52,55,60,64],D:[38,45,50,54,60,66],
 D7:[38,45,54,57,60,66],A:[33,40,52,55,61,64],Em:[40,47,52,55,59,64]
}
const bars=['G','G','G','G','C','G','A','D','G','G','G','G','C','G','D7','G']
function bass(p,n,len,v){
 const w=phi(n),a=len*B
 play(p,a+.12,0,.167*v,.002,t=>{
  const y=w*t+.22*(1-exp(-95*t))
  return Math.tanh((sin(y)+.31*sin(y*2)+exp(-9*t)*(.33*sin(y*3)+.2*sin(y*5)))*1.26)*Math.min(1,240*t)*exp(-2.2*t-44*Math.max(t-a,0))
 })
}
function harmony(p,notes,mixpan,loop){
 for(let [i,n] of notes.slice(2).entries()){
   let w=phi(n)
   const pan=(i%2?1:-1)*(.20+i*.13)
   play(p+rand()*.004,bar+.46,pan,.027,.24,t=>{
    const attack=Math.min(1,t*11),release=exp(-6.8*Math.max(0,t-bar+.12)),a=w*t+.035*sin(29*t)
    return (sin(a)+.42*sin(2*a)+.39*sin(1.006*a)+.11*sin(3*a)+.18*sin(.997*a))*attack*release
   })
   for(let j of (loop?[.5,1.5,2.5,3.5]:[.5,1.5,3.5])){
     play(p+j+i*.007,.34,-pan,.035*mixpan,.1,t=>(sin(w*t+.7*sin(2*w*t))+.33*sin(w*2.011*t))*Math.min(1,t*470)*exp(-14*t))
   }
 }
}
function kick(p,v){
 play(p,.363,0,v*.42,.002,(t,i)=>Math.tanh(1.31*(sin(TAU*(48*t+4.45*(1-exp(-46*t))))+.14*rand()*exp(-361*t)))*exp(-11.8*t)*Math.min(1,1500*t),true)
}
function claps(p,v){
 let last=0, low=0
 play(p+.011,.305,.024,v*.226,.18,t=>{
   let no=rand(),h=no-last;last=no;low+=.48*(h-low)
   let e=exp(-21*t)+.54*exp(-135*((t+.001)%.011))*exp(-42*t)
   return (low*e+.62*sin(TAU*184*t+.6)*exp(-30*t))*(1-exp(-1700*t))
 },true)
 for(let k of [-1,1]){
  let last=0
  play(p+.022+k*.016,.235,k*.67,.068*v,.15,t=>{
   let x=rand(),h=x-.86*last;last=x
   return h*(exp(-48*t)+.83*exp(-89*((t+.004)%.014))*exp(-24*t))
  },true)
 }
}
function tinsel(p,v,o){
 let last=0,filt=0
 play(p+.003,o?.24:.097,p%1?.36:-.36,(o?.044:.021)*v,.075,t=>{
   let n=rand(),y=n-last;last=n;filt+=.6*(y-filt)
   return (y-filt)*exp(-(o?25:58)*t)
 },true)
}
function sleigh(p,v){
 for(let j=0;j<5;j++){
  let w=TAU*(4160+j*702+rand()*155),a=rand()
  play(p+(j-1)*.011+rand()*.007,.18,j%2?.56:-.56,.011*v,.13,t=>{
   return (.41*rand()+sin(w*t+a)+.32*sin(w*1.791*t))*exp(-28*t)*(1-exp(-1550*t))
  },true)
 }
}
for(let i=0;i<16;i++){
 let p=i*4,ch=chords[bars[i]]
 harmony(p,ch,i<8?.95:1.18,i>=8)
 const pattern=i%4===3?[[0,0,.68,1],[.75,12,.19,.56],[1.5,0,.31,.92],[2,7,.7,.85],[3,0,.4,.8],[3.5,12,.28,.7]]:
  [[0,0,.52,1],[.75,12,.21,.68],[1.5,0,.32,.92],[2,0,.5,.92],[2.75,7,.23,.81],[3.5,12,.36,.7]]
 for(let [b,n,l,v] of pattern)bass(p+b,ch[0]-((ch[0]>=43)?12:0)+n,l,v)
 for(let j=0;j<4;j++){
  let beat=p+j
  if(beat!==31&&beat!==63)kick(beat,j===0?1:.89)
  if(j%2)claps(beat,1)
  tinsel(beat,.69,false);tinsel(beat+.51,1,true)
  if(i>=4)tinsel(beat+.768,.5,false)
  sleigh(beat+.012,j%2?1.05:.78)
  sleigh(beat+.512,.62)
 }
 if([3,7,11,15].includes(i)){claps(p+3.48,.57);if(i!==3)claps(p+3.74,.67)}
 if(i===0||i===8){
  let low=0
  play(p,1.9,.15,.035,.25,t=>{let n=rand();low+=.45*(n-low);return (n-low)*exp(-3.31*t)},true)
 }
}
// Tap room for the chimes and claps, folded around the loop boundary.
for(let j=0;j<33;j++){
 let d=Math.round((.027+.0023*j+.00083*j*j+.003*unit())*sr),s=j%2,g=.073*exp(-d/sr*3.8)*(unit()<.48?-1:1)
 for(let i=0;i<N;i++){let ix=(i+d)%N;verb[0][ix]+=g*send[s][i];verb[1][ix]+=g*send[1-s][i]}
}
const pcm=Buffer.alloc(N*4)
for(let i=0;i<N;i++){
 let duck=1-.34*exp(-15*(i/sr%B))
 for(let c=0;c<2;c++){
 let y=(mix[c][i]*duck+dry[c][i]+verb[c][i]*1.45)
 pcm.writeInt16LE(Math.round(Math.tanh(y*1.47)*32700),4*i+2*c)
 }
}
const run=spawnSync('ffmpeg',['-y','-v','error','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-af','loudnorm=I=-15.5:LRA=9:TP=-1.6','-ar','48000','-b:a','192k','-map_metadata','-1','bells.mp3'],{input:pcm,windowsHide:true})
if(run.status)throw Error(String(run.stderr).slice(-360))
console.log('Jingle, Bells · '+seconds+' s · '+bpm+' bpm, '+fs.statSync('bells.mp3').size+' bytes')

