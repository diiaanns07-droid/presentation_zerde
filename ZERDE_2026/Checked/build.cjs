'use strict'
// Сборка: node build.cjs [--light]. Читает ../Show и ../Photos, ничего в них не меняет.
// --light пережимает фотографии (нужен модуль sharp), файл становится меньше.
const fs=require('fs'),path=require('path'),assert=require('assert')
const root=path.join(__dirname,'..'),work=path.join(root,'Show','work'),change=require('./changes.cjs')
const read=f=>fs.readFileSync(path.join(work,f),'utf8').replace(/^\ufeff/,'')
exports.load=()=>{
 const scenes=change.scenes(JSON.parse(read('scenes.json')))
 let t=0;scenes.forEach((s,i)=>{s.i=i;s.start=+t.toFixed(3);t+=s.len})
 const audio=JSON.parse(read('sound.json'))
 for(const c of audio.tracks)c.start=scenes.find(s=>s.id===c.page).start+c.delay
 audio.events=change.events(audio.events)
 const files={}
 for(const k in JSON.parse(read('dims.json')))if(!change.drop.includes(k))files[k]=path.join(work,'img',k+'.jpg')
 for(const k in change.images)files[k]=path.join(root,change.images[k])
 let engine=read('direct.js')
 for(const [from,to] of change.engine){assert.equal(engine.split(from).length,2,'Не найдено в движке: '+from);engine=engine.replace(from,()=>to)}
 for(const s of scenes)s.b.forEach((b,j)=>{
  assert(b.at<s.len&&(!j||s.b[j-1].at<b.at),s.id);for(const k of b.pic.split(' '))assert(!k||files[k],s.id+' '+k)})
 return {scenes,audio,files,engine,total:t}
}
async function build(light,out){
 const {scenes,audio,files,engine,total}=exports.load(),images={},sound={}
 const sharp=light||Object.values(files).some(f=>/png$/.test(f))?require('sharp'):null
 await Promise.all(Object.entries(files).map(async([k,f])=>{
  let data=fs.readFileSync(f)
  if(light||/png$/.test(f)){const small=await sharp(data).jpeg({quality:87,mozjpeg:true,chromaSubsampling:'4:4:4'}).toBuffer();if(/png$/.test(f)||small.length<data.length*.9)data=small}
  images[k]=data.toString('base64')
 }))
 for(const k of new Set(audio.events.concat(audio.tracks).map(e=>e.k)))if(k)sound[k]=fs.readFileSync(path.join(work,'snd',k+'.mp3')).toString('base64')
 const data=JSON.stringify({scenes,audio,images,sound,fire:fs.readFileSync(path.join(work,'fire.mp4')).toString('base64')})
 const code=engine+'\n;\n'+read('player.js');new Function(code)
 const html='<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0,user-scalable=no"><title>Зерде · Годовой отчёт 2026</title><style>'+read('style.css')+'</style></head><body>'+read('view.html')+'<script type="application/json" id="data">'+data+'</script><script>\n'+code+'\n</script></body></html>'
 fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html)
 console.log('Сцен',scenes.length,'· фото',Object.keys(images).length,'· длительность',Math.floor(total/60)+':'+String(Math.round(total%60)).padStart(2,'0'),'·',Math.round(html.length/1048576),'МБ ·',out)
}
if(require.main===module)build(process.argv.includes('--light'),path.join(__dirname,'outputs','Zerde_2026_checked.html')).catch(e=>{console.error(e);process.exitCode=1})
