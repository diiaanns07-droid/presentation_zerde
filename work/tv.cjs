const variant=process.argv[2]||'host'
const {slides,jumps,chapters,total,extra,voice}=require('./night-act.cjs')(variant),sharp=require('sharp'),fs=require('node:fs')
const dir='work/',read=f=>fs.readFileSync(dir+f,'utf8').replace(/^\uFEFF/,''),ref=fs.existsSync('PROJECT/assets')?'PROJECT/assets/':dir+'pack-review/PROJECT/assets/'
const inputs={},tracks={},media={},allFiles=fs.readdirSync(ref+'photos'),art=JSON.parse(read('winter-art.json'))
const tmp=fs.existsSync('ATTACHMENTS')?'ATTACHMENTS/':'work/public-repo/ATTACHMENTS/'
for(const k of [...new Set([...slides.flatMap(s=>s.images||[]),...('P01 P02 P03 P05 P07 P08 P09 P10 P11 P12 P13 P15 P27 P28 P29 P30 P31 P32 W01 W02 W04 W05 W10 W18 W19 W20 W21 W22 W23 W27 W28 W29 W30 T1 T2 T3 T4 T5 T6 T7 T8 T9').split(' ')])]){
inputs[k]=k[0]==='P'?ref+'photos/'+allFiles.find(n=>n.startsWith(k+'-')):k[0]==='W'?ref+'word/'+k+'.jpeg':tmp+k.slice(1).padStart(2,'0')+'.jpg'
}
const gen=JSON.parse(read('showpics.json'))
for(const k of Object.keys(gen))if(k!=='group'&&k!=='changed')inputs[k]=gen[k].file
art.paths.forEach((p,i)=>inputs[i]=p)
for(const k of ['room','studio','desk','tree','kitchen'])inputs[k]=dir+'tv-'+k+'.png'
for(const name of ['king','sheet','ref'])inputs[name]=dir+'night-'+name+'.png'
for(const key of ['prize-L50','prize-Z40'])inputs[key]=dir+key+'.png'
async function build(){
let q=Object.entries(inputs)
async function fetchPicture(){
while(q.length){
 const [k,f]=q.shift(),alpha=['tree','king','sheet','ref'].includes(k),cache='work/art-'+k+'.'+(alpha?'webp':'jpg')
 if(!fs.existsSync(cache)){
 if(!fs.existsSync(f))throw Error('missing '+k+' '+f)
 const p=sharp(f).rotate().resize({width:k==='tree'?850:k==='props'?780:1840,height:1710,fit:'inside',withoutEnlargement:true})
 if(alpha)await p.webp({quality:94,alphaQuality:96}).toFile(cache)
 else await p.jpeg({quality:94}).toFile(cache)
 }
 media[k]='data:image/'+(alpha?'webp':'jpeg')+';base64,'+fs.readFileSync(cache).toString('base64')
}}
await Promise.all(Array.from({length:5},fetchPicture))
for(const k of ['open','car','duel','win','sparkle','round','ding','aurora'])tracks[k]='data:audio/mpeg;base64,'+fs.readFileSync('work/mix-'+k+'.mp3').toString('base64')
media.clip='data:video/mp4;base64,'+fs.readFileSync('work/almaty-silent.mp4').toString('base64')
const festival=fs.existsSync('work/festival/integrate.cjs')&&fs.existsSync('work/festival/special.js')&&fs.existsSync('work/festival/special.css')&&process.env.NO_FESTIVAL!=='1'
if(festival)await require('./festival/integrate.cjs').assets(media,tracks,variant)
const css=['winter','show-burn','show-duel','show-finale','show-extra','tv-look','tv-game','travel','race','office','mosaic','tv-finish','tv-lobby','pilot','pulse','forkgame','thunder','night-game','night','duet','theatre',...(festival?['festival/special']:[])].map(f=>read(f+'.css')).join('\n')
const narration=variant==='host'?[]:JSON.parse(read(variant+'-audio.json'))
if(variant!=='host') {
 if(narration.length!==slides.length)throw Error('audio scene count')
 for(let i=0;i<slides.length;i++)for(const clip of narration[i]){
  if(clip.at+clip.dur>slides[i].len+.16)throw Error('overlap '+i+' '+clip.text)
 }
}
const preflight={src:'data:audio/mpeg;base64,'+fs.readFileSync(dir+'check-'+(variant==='cat'?'cat':'air')+'.mp3').toString('base64')}
const script=read('three.min.js')+'\n;'+read('tv-clock.js')+'\nconst voice='+JSON.stringify(voice)+';\n'+['show-burn','show-duel','show-finale','globe','shuffle','travel','race','office','mosaic'].map(f=>'(function(performance,requestAnimationFrame,cancelAnimationFrame,setTimeout,clearTimeout){\n'+read(f+'.js')+'\n})(TVClock,TVClock.frame,TVClock.stop,TVClock.delay,TVClock.stop);').join('\n;\n')+'\n'+['pilot','pulse','forkgame','thunder','night-game','duet','theatre',...(fs.existsSync(dir+'leica.js')?['leica']:[]),...(fs.existsSync(dir+'medal.js')?['medal']:[]),'booth','ink',...(fs.existsSync(dir+'streamers.js')?['streamers']:[]),'tv-art','tv-runtime','night-audio','tv-live','tv-host','tv-lobby',...(festival?['festival/special']:[])].map(f=>{const body=read(f+'.js')
 if(f==='medal'||f==='leica')return 'if(typeof OffscreenCanvas==="function"){try{\n'+body+'\n}catch(err){console.warn("Skipping optional ornament",err)}}'
 return body
}).join('\n;\n')+(festival?'\n;'+require('./festival/integrate.cjs').scripts(variant):'')
const list=JSON.stringify({slides,jumps,chapters,total,extra,media,tracks,variant,narration,preflight})
const prompts=[...art.prompts,...Object.entries(gen).filter(([k])=>inputs[k]).map(([k,o])=>o.prompt),...['tv-desk','tv-room','tv-kitchen','tv-studio','tv-tree','night-king','night-sheet','night-ref','prize-L50','prize-Z40'].map(n=>read(n+'.txt'))].join('\n\n')
const out='<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Годовой отчёт · Зерде</title><style>'+css+'</style><body><main id="stage" aria-label="Зерде TV"></main><script>const {slides,jumps,chapters,total,extra,media,tracks,variant,narration,preflight}='+list+';\n'+script.replace(/<\/script/gi,'<\\/script')+'\n</script><!--\n'+read('LICENSE')+'\nOriginal image prompts\n'+prompts.replace(/-->/g,'')+'\n--></body></html>'
fs.writeFileSync('work/'+(variant==='host'?'ready':variant)+'.html',out)
console.log('TV',slides.length,'scenes,',total,'sec +',extra,'s',Object.keys(media).length,'items', (out.length/1e6).toFixed(2),'MB')
}
build().catch(e=>{console.error(e);process.exitCode=1})
