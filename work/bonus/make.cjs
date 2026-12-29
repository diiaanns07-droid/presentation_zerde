'use strict'
// node work/bonus/make.cjs from project root. This one-file game needs no server.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp')
const p=name=>path.join(__dirname,name), read=n=>fs.readFileSync(p(n),'utf8').replace(/^\uFEFF/,'')
const image=(s,m='jpeg')=>'data:image/'+m+';base64,'+s.toString('base64')
const root=fs.existsSync('PROJECT/assets/photos')?'PROJECT/assets/photos':'work/public-repo/PROJECT/assets/photos'
;(async()=>{
 const sources=fs.readdirSync(root), rounds=[
  ['P12','В ресторане','Пингвин','официант',22,.465,.845,.205,[193,0,259,428],-.45,.98],
  ['P02','Манхэттен','Красный','биплан',25,.544,.16,.195,[635,35,607,343],-2,.89],
  ['P08','Весна в Японии','Суши','на ветке',29,.158,.395,.151,[25,479,575,289],10,.92],
  ['P29','Вечер у ёлки','Зеркальный','шар',34,.274,.349,.053,[750,411,371,403],1,.89],
  ['P32','Офис «Зерде»','Жёлтая','уточка',40,.884,.877,.029,[123,819,387,418],1,1]
 ]
 let at=14
 const list=[]
 for(let [n,place,title,sub,len,x,y,r,crop,angle,alpha] of rounds){
  const buf=fs.readFileSync(path.join(root,sources.find(s=>s.startsWith(n+'-'))))
  const {width,height}=await sharp(buf).metadata()
  list.push({n,place,title,sub,len,x,y,r,crop,angle,alpha,at,width,height,src:image(buf)})
  at+=len
 }
 const options={list,fx:image(await sharp(p('treasures.png')).webp({quality:96,alphaQuality:100}).toBuffer(),'webp'),cover:image(await sharp(p('detective.png')).jpeg({quality:94}).toBuffer()),music:'data:audio/mpeg;base64,'+fs.readFileSync(p('nightshift.mp3')).toString('base64'),voice:JSON.parse(read('voice/voice.json'))}
 if(at!==164||!options.voice.length||options.voice.some(v=>v.at+v.dur>180))throw Error('Check timeline')
 const out=read('page.html').replace('/* ART */',()=>read('screen.css')).replace('/* ACTION */',()=>['const story='+JSON.stringify(options),read('anim.js'),read('app.js')].join('\n;\n').replace(/<\/script/gi,'<\\/script'))
 fs.writeFileSync(p('../detective.html'),out)
 console.log('Отдел находок',options.voice.length,'lines,',list.length,'photos, 180 seconds,',out.length,'bytes')
})().catch(err=>{console.error(err);process.exitCode=1})
