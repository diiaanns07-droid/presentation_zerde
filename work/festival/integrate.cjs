'use strict'
const fs = require('node:fs'),path=require('node:path')
const assetDir = path.basename(__dirname)==='next'?path.dirname(__dirname):__dirname
const item = (file,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(assetDir,file)).toString('base64')
exports.assets = async (media,tracks,variant) => {
 if (variant==='cat') media.mandarinStudio=item('Studio.jpg','image/jpeg')
 media.mandarinRide=item('Ride.jpg','image/jpeg')
 for (const image of ['Olivier','Crumbs','Harbor','Florist','Staff']) media['mandarin'+image]=item(image+'.jpg','image/jpeg')
 tracks.disco=item('holiday.mp3','audio/mpeg')
 tracks.bells=item('score/bells.mp3','audio/mpeg')
}
// Only locally reviewed, visually tested animations are placed on this list.
exports.scripts = (variant) => ['ZRailNight','ZLens','ZMidnight','ZParcel','ZPie','ZGuard','ZCurtain',...(variant==='cat'?[]:['ZLetter'])]
 .filter(n=>fs.existsSync(path.join(__dirname,'approved',n+'.js')))
 .map(n=>{
   let body=fs.readFileSync(path.join(__dirname,'approved',n+'.js'),'utf8')
   if(n==='ZLetter')body=body.replace("cv.getContext('webgl2', { antialias:","cv.getContext('webgl2', { failIfMajorPerformanceCaveat: true, antialias:")
   return 'window.ZFestival.register('+JSON.stringify(n)+',function(window,document){\n'+body+'\n})'
 }).join('\n;\n')

