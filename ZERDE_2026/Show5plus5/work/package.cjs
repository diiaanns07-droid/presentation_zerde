'use strict'
const fs=require('fs');fs.mkdirSync('outputs',{recursive:true})
const read=f=>fs.readFileSync('work/'+f,'utf8').replace(/^\ufeff/,'')
const enc=f=>fs.readFileSync('work/'+f).toString('base64')
let images={},sound={}
const scenes=require('./story.cjs'),audio=JSON.parse(read('sound.json')),dims=JSON.parse(read('dims.json'))
for(let k in dims)images[k]=enc('img/'+k+'.jpg')
for(let k of new Set(audio.events.concat(audio.tracks).map(e=>e.k)))if(k)sound[k]=enc('snd/'+k+'.mp3')
const data=JSON.stringify({scenes,audio,images,sound,fire:enc('fire.mp4')})
let front='<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0,user-scalable=no"><title>Зерде · Годовой отчёт 2026</title><style>'+read('style.css')+'</style></head><body>'+read('view.html')+'<script type="application/json" id="data">'
let tail='</script><script>\n'+read('direct.js')+'\n;\n'+read('player.js')+'\n</script></body></html>'
new Function(read('direct.js')+'\n;\n'+read('player.js'))
fs.writeFileSync('work/check.html',front+data+tail)
fs.renameSync('work/check.html','outputs/Zerde_5plus5.html')
console.log('Program',scenes.length,'pages',Object.keys(images).length,'images',Object.keys(sound),Math.round(data.length/10485.76)/100,'MiB')

