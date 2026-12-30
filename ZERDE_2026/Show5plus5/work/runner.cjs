'use strict'
const fs=require('fs'),{spawn}=require('child_process'),{once}=require('events'),{createCanvas,loadImage}=require('@napi-rs/canvas'),theatre=require('./direct.js'),L=require('./story.cjs')
const dir='work/segments/',fps=30,now=Date.now()
fs.mkdirSync(dir,{recursive:true})
const secs=(v=now)=>(Date.now()-v)*.001
const file=s=>dir+String(s.i).padStart(2,'0')+'_'+s.id+'.mp4',dims=require('./dims.json')
async function episode(s,prev){
 let start=Date.now(),cv=createCanvas(1600,900),a={}
 const need=new Set([s,prev].filter(Boolean).flatMap(v=>v.b.flatMap(b=>b.pic.split(' '))).concat(['W03','W29','wheel','lights','P15']))
 for(let k of need)if(k)a[k]=await loadImage('work/img/'+k+'.jpg')
 let renderer=theatre(cv,a,createCanvas)
 let dest=file(s),tmp=dest+'.temp.mp4'
 const ff=spawn('ffmpeg',('-v error -y -f rawvideo -pix_fmt rgba -s 1600x900 -r '+fps+' -i pipe:0 -an -c:v h264_nvenc -preset p4 -tune hq -rc vbr -cq 19 -maxrate 14M -bufsize 28M -b:v 0 -g 60 -bf 0 -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -vf scale=out_color_matrix=bt709 '+tmp).split(' '),{stdio:['pipe','ignore','inherit']})
 let exit=once(ff,'exit'),cache,old=NaN
 let col=0
 for(let i=0;i<s.len*fps;i++){
  let t=i/fps
  let time=s.i<4?0:t
  if(s.id==='burn'&&t<6)a.fire=await loadImage('work/film/'+(i+1)+'.jpg')
  if(old!==time){renderer.draw(s,time,prev);cache=Buffer.from(cv.data());old=time}
  if(!ff.stdin.write(cache))await once(ff.stdin,'drain')
  if(global.gc&&i%90===89)global.gc()
 }
 ff.stdin.end();let [ok]=await exit;if(ok!==0)throw Error('ffmpeg '+s.id+' '+ok)
 fs.renameSync(tmp,dest)
 fs.appendFileSync('work/render.log',new Date().toISOString()+' '+s.id+' '+(s.len*fps/secs(start)).toFixed(1)+' fps '+Math.round(process.memoryUsage().rss/1048576)+' MB\n')
}
;(async()=>{
 let keys=process.argv.slice(2);const shard=process.env.SHARD
 for(let [i,s] of L.entries()){
 if(shard!==undefined&&i%3!==+shard)continue;if(keys.length&&!keys.includes(s.id))continue
 if(!keys.length&&fs.existsSync(file(s)))continue
 await episode(s,L[i-1]);if(global.gc)global.gc()
 }
 console.log('done',secs(),keys.length)
})().catch(e=>{console.error(e);process.exit(1)})
