'use strict'
const fs = require('node:fs'),path=require('node:path')
const item = (file,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(__dirname,file)).toString('base64')
exports.assets = async (media,tracks,variant) => {
 if (variant==='cat') media.mandarinStudio=item('Studio.jpg','image/jpeg')
 media.mandarinRide=item('Ride.jpg','image/jpeg')
 tracks.disco=item('holiday.mp3','audio/mpeg')
}
// Only locally reviewed, visually tested animations are placed on this list.
exports.scripts = (variant) => ['ZRailNight','ZLens','ZMidnight',...(variant==='cat'?[]:['ZLetter'])]
 .filter(n=>fs.existsSync(path.join(__dirname,'approved',n+'.js')))
 .map(n=>fs.readFileSync(path.join(__dirname,'approved',n+'.js'),'utf8')).join('\n;\n')

